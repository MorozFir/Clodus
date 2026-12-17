// EN: The only Orca launch builder: the two-step launch `terminal create` + `orchestration worker-start --terminal`,
// EN: with the readiness wait `terminal wait --for tui-idle` between the two steps, and the runner of these steps.
// RU: Единственный построитель запуска Orca: двухшаговый запуск `terminal create` + `orchestration worker-start --terminal`
// RU: с ожиданием готовности `terminal wait --for tui-idle` между двумя шагами, и исполнитель этих шагов.
import { unlink } from "node:fs/promises";
import {
  RECONCILIATION_INSTRUCTION,
  reconciliationTitle,
  reserveReconciliation,
} from "./launch-reconciliation.js";
import { MODEL_ID_PATTERN } from "../models/config/check.js";
import { ExecTimeoutError, formatError } from "../shared/errors.js";
import type { ExecResult } from "../shared/exec.js";
import {
  WAIT_COMMAND_TIMEOUT_MS,
  WAIT_TIMEOUT_MS,
  waitTimeoutMessage,
} from "./launch-wait.js";
import { RunConfigError, RunRefusedError, type RunExec } from "./types.js";

// EN: Placeholder of the terminal handle printed by `prepare`.
// RU: Заполнитель дескриптора терминала, который печатает `prepare`.
export const TERMINAL_PLACEHOLDER = "{terminal}";

export interface OrcaLaunchInput {
  readonly binary: string;
  readonly bolt: string;
  readonly root: string;
  readonly worktree: string;
  readonly brief: string;
  readonly profile: string;
  readonly model: string;
  readonly effort: string | null;
}

export interface OrcaLaunch {
  readonly reconciliationPath?: string;
  readonly reconciliationRoot?: string;
  readonly prepare: string[];
  // EN: Readiness wait run after `prepare` and before `argv`: returns once the agent of the terminal is idle.
  // RU: Ожидание готовности после `prepare` и до `argv`: завершается, когда агент терминала простаивает.
  readonly wait: string[];
  readonly argv: string[];
}

/**
 * EN: Fails with exit 5 when the value is not a safe process argument: it must match the model id pattern (letters,
 * EN: digits, `._:/@-`) and must not start with a dash, so it is one word of the worker command without quoting.
 * RU: Завершается с кодом 5, если значение не годится как безопасный аргумент процесса: оно должно соответствовать
 * RU: шаблону идентификатора модели (буквы, цифры, `._:/@-`) и не начинаться с дефиса, чтобы быть одним словом команды
 * RU: рабочего без кавычек.
 */
export function checkLaunchValue(name: string, value: string): void {
  if (!MODEL_ID_PATTERN.test(value) || value.startsWith("-")) {
    throw new RunConfigError(
      `invalid ${name} ${JSON.stringify(value)} for the Orca launch; expected ${MODEL_ID_PATTERN.source} without a leading dash`,
    );
  }
}

// EN: A word quoted for a POSIX shell: single quotes, an inner quote written as `'\''`.
// RU: Слово в кавычках для оболочки POSIX: одинарные кавычки, внутренняя кавычка записывается как `'\''`.
const shellQuote = (value: string): string =>
  `'${value.replaceAll("'", "'\\''")}'`;

/**
 * EN: Environment assignments of an Orca bolt worker, in order, as words of the worker command: the single table of
 * EN: the worker marker variables (`AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT`); values that are paths are
 * EN: single-quoted.
 * RU: Присваивания окружения рабочего болта Orca по порядку как слова команды рабочего: единственная таблица
 * RU: переменных маркера рабочего (`AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT`); значения-пути в одинарных
 * RU: кавычках.
 */
export function workerEnvironment(
  bolt: string,
  root: string,
): readonly string[] {
  return [
    "AIDLC_ROLE=worker",
    "AIDLC_BACKEND=orca",
    `AIDLC_BOLT=${bolt}`,
    `AIDLC_COORDINATOR_ROOT=${shellQuote(root)}`,
  ];
}

/**
 * EN: The launch arrays of an Orca bolt worker, run in the order `prepare`, `wait`, `argv`. `prepare` creates the
 * EN: worker terminal in the bolt worktree with the worker command `env AIDLC_ROLE=worker AIDLC_BACKEND=orca
 * EN: AIDLC_BOLT=<bolt> AIDLC_COORDINATOR_ROOT=<root> claude --model <model> [--effort <effort>] --permission-mode
 * EN: dontAsk --settings <profile>` (paths single-quoted); `wait` (`terminal wait --terminal {terminal} --for tui-idle
 * EN: --timeout-ms <n>`) returns once the agent of the terminal printed by `prepare` is idle; `argv` hands that terminal
 * EN: (placeholder `{terminal}`) the brief with `orchestration worker-start`. Every value is one array element; the
 * EN: worktree is always `path:<absolute path>`.
 * RU: Массивы запуска рабочего болта Orca, выполняемые в порядке `prepare`, `wait`, `argv`. `prepare` создает терминал
 * RU: рабочего в worktree болта с командой рабочего `env AIDLC_ROLE=worker AIDLC_BACKEND=orca AIDLC_BOLT=<bolt>
 * RU: AIDLC_COORDINATOR_ROOT=<root> claude --model <model> [--effort <effort>] --permission-mode dontAsk --settings
 * RU: <profile>` (пути в одинарных кавычках); `wait` (`terminal wait --terminal {terminal} --for tui-idle --timeout-ms
 * RU: <n>`) завершается, когда агент терминала, напечатанного `prepare`, простаивает; `argv` передает этому терминалу
 * RU: (заполнитель `{terminal}`) задание через `orchestration worker-start`. Каждое значение - один элемент массива;
 * RU: worktree всегда `path:<абсолютный путь>`.
 */
export function buildOrcaLaunch(input: OrcaLaunchInput): OrcaLaunch {
  checkLaunchValue("bolt", input.bolt);
  checkLaunchValue("model", input.model);
  if (input.effort !== null) {
    checkLaunchValue("effort", input.effort);
  }
  const worktree = `path:${input.worktree}`;
  const command = [
    "env",
    ...workerEnvironment(input.bolt, input.root),
    "claude",
    "--model",
    input.model,
    ...(input.effort === null ? [] : ["--effort", input.effort]),
    "--permission-mode",
    "dontAsk",
    "--settings",
    shellQuote(input.profile),
  ].join(" ");
  return {
    prepare: [
      input.binary,
      "terminal",
      "create",
      "--worktree",
      worktree,
      "--title",
      input.bolt,
      "--command",
      command,
      "--json",
    ],
    wait: [
      input.binary,
      "terminal",
      "wait",
      "--terminal",
      TERMINAL_PLACEHOLDER,
      "--for",
      "tui-idle",
      "--timeout-ms",
      String(WAIT_TIMEOUT_MS),
      "--json",
    ],
    argv: [
      input.binary,
      "orchestration",
      "worker-start",
      "--terminal",
      TERMINAL_PLACEHOLDER,
      "--worktree",
      worktree,
      "--spec",
      input.brief,
    ],
  };
}

// EN: Fields of the `terminal create --json` output the runner reads.
// RU: Поля вывода `terminal create --json`, которые читает исполнитель.
interface TerminalCreated {
  readonly result?: { readonly terminal?: { readonly handle?: unknown } };
}

// EN: Fields of the `terminal wait --json` output the runner reads.
// RU: Поля вывода `terminal wait --json`, которые читает исполнитель.
interface TerminalWaited {
  readonly result?: { readonly wait?: { readonly satisfied?: unknown } };
  readonly error?: { readonly code?: unknown };
}

// EN: Parsed JSON of a process output, `undefined` when the output is not JSON.
// RU: Разобранный JSON вывода процесса, `undefined`, если вывод не JSON.
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // EN: Not a JSON document. RU: Не документ JSON.
    return undefined;
  }
}

// EN: How a step ended, for a message: `exited <n>`, or `was stopped by a signal` when it has no exit code.
// RU: Как завершился шаг, для сообщения: `exited <n>` или `was stopped by a signal`, если кода выхода нет.
function exitText(result: ExecResult): string {
  return result.status === null
    ? "was stopped by a signal"
    : `exited ${String(result.status)}`;
}

// EN: The launch array with every `{terminal}` replaced by the handle.
// RU: Массив запуска, в котором каждый `{terminal}` заменен дескриптором.
const withTerminal = (argv: readonly string[], handle: string): string[] =>
  argv.map((word) => word.replaceAll(TERMINAL_PLACEHOLDER, handle));

// EN: Runs `prepare` and returns the terminal handle it printed (`result.terminal.handle` of `terminal create --json`);
// EN: a non-zero exit, or a handle that is missing, empty or starts with a dash, is a refusal naming the step.
// RU: Выполняет `prepare` и возвращает напечатанный им дескриптор терминала (`result.terminal.handle` из
// RU: `terminal create --json`); ненулевой код или отсутствующий, пустой или начинающийся с дефиса дескриптор - отказ
// RU: с именем шага.
async function createTerminal(
  launch: OrcaLaunch,
  exec: RunExec,
): Promise<string> {
  const path = launch.reconciliationPath;
  const instruction = RECONCILIATION_INSTRUCTION;
  const record =
    path === undefined
      ? undefined
      : await reserveReconciliation(
          launch.reconciliationRoot ?? "",
          path,
          launch.prepare,
        );
  try {
    await record?.writeFile(
      JSON.stringify({
        schema: "terminal-reconciliation/v1",
        command: launch.prepare,
        state: "creation pending",
      }),
    );
    const created = await exec(launch.prepare);
    const output = parseJson(created.stdout) as TerminalCreated | undefined;
    const handle = output?.result?.terminal?.handle;
    if (
      created.status !== 0 ||
      typeof handle !== "string" ||
      handle.trim() === "" ||
      handle.startsWith("-")
    ) {
      const title = reconciliationTitle(
        (output?.result?.terminal as { title?: unknown } | undefined)?.title,
      );
      const metadata = {
        schema: "terminal-reconciliation/v1",
        command: launch.prepare,
        state: "creation ambiguous",
        ...(title === undefined ? {} : { title }),
      };
      if (record !== undefined) {
        await record.truncate(0);
        await record.write(JSON.stringify(metadata), 0, "utf8");
      }
      const evidence = `terminal create worktree ${JSON.stringify(launch.prepare[launch.prepare.indexOf("--worktree") + 1] ?? "unknown")}${title === undefined ? "" : `; title ${JSON.stringify(title)}`}`;
      throw new RunRefusedError(
        `Orca launch step prepare (terminal create) ${exitText(created)} without a terminal handle at result.terminal.handle; reconciliation record ${path ?? "unavailable"}: ${evidence}; ${instruction}`,
      );
    }
    if (path !== undefined) await unlink(path);
    return handle;
  } finally {
    await record?.close();
  }
}

// EN: Readiness command errors retain diagnostics; explicit process or service timeouts use timeout guidance.
// RU: Ошибки команды готовности сохраняют диагностику; явные тайм-ауты процесса или сервиса дают указания о тайм-ауте.
async function waitReady(
  launch: OrcaLaunch,
  exec: RunExec,
  handle: string,
): Promise<void> {
  const waited = await exec(withTerminal(launch.wait, handle), {
    timeoutMs: WAIT_COMMAND_TIMEOUT_MS,
  }).catch((error: unknown) => {
    throw new RunRefusedError(
      error instanceof ExecTimeoutError
        ? `${waitTimeoutMessage(handle)} (the wait process did not complete: ${formatError(error)})`
        : `Orca terminal wait for ${handle} raised a command error: ${formatError(error)}; the task was not sent`,
      { cause: error },
    );
  });
  const output = (parseJson(waited.stdout) ?? parseJson(waited.stderr)) as
    TerminalWaited | undefined;
  if (
    waited.status !== 0 &&
    (waited.stdout.trim() !== "" || waited.stderr.trim() !== "") &&
    output?.error?.code !== "timeout" &&
    !(
      output?.result?.wait?.satisfied === false &&
      output.error === undefined &&
      waited.stderr.trim() === ""
    )
  ) {
    throw new RunRefusedError(
      `Orca terminal wait for ${handle} ${exitText(waited)}: ${waited.stdout.trim()} ${waited.stderr.trim()}; the task was not sent`,
    );
  }
  if (waited.status !== 0 || output?.result?.wait?.satisfied !== true) {
    throw new RunRefusedError(
      `${waitTimeoutMessage(handle)} (terminal wait ${exitText(waited)} without a satisfied tui-idle condition)`,
    );
  }
}

/**
 * EN: Runs creation, readiness and dispatch in order; no task is sent after a creation or readiness refusal.
 * EN: A persistent creation record blocks blind retries after an ambiguous result until terminal reconciliation.
 * EN: Resolves with the terminal handle and the optional dispatch identifier after successful dispatch.
 * RU: Выполняет создание, ожидание готовности и отправку по порядку; после отказа создания или готовности задача не отправляется.
 * RU: Постоянная запись создания блокирует слепые повторы после неоднозначного результата до сверки терминала.
 * RU: После успешной отправки возвращает дескриптор терминала и необязательный идентификатор отправки.
 */
export async function runOrcaLaunch(
  launch: OrcaLaunch,
  exec: RunExec,
): Promise<{ readonly terminal: string; readonly dispatch?: string }> {
  const handle = await createTerminal(launch, exec);
  await waitReady(launch, exec, handle);
  const started = await exec(withTerminal(launch.argv, handle));
  if (started.status !== 0) {
    throw new RunRefusedError(
      `Orca launch step argv (orchestration worker-start) for terminal ${handle} ${exitText(started)}`,
    );
  }
  const output = parseJson(started.stdout) as
    { readonly result?: { readonly dispatchId?: unknown } } | undefined;
  const dispatch = output?.result?.dispatchId;
  return {
    terminal: handle,
    ...(typeof dispatch === "string" &&
    dispatch !== "" &&
    !dispatch.startsWith("-")
      ? { dispatch }
      : {}),
  };
}

export interface AgentLaunchInput {
  readonly binary: string;
  // EN: Orca agent of the client (`orca_agent` of the catalogue client).
  // RU: Агент Orca клиента (`orca_agent` клиента каталога).
  readonly agent: string;
  readonly worktree: string;
  readonly brief: string;
  readonly model: string;
  readonly effort: string | null;
}

export interface AgentLaunch {
  readonly argv: string[];
}

/**
 * EN: The single-step launch of an Orca bolt worker of a client other than the subagent client:
 * EN: `<binary> orchestration worker-start --agent <agent> --model <model> [--effort <effort>] --worktree
 * EN: path:<worktree> --spec <brief>`. Orca starts the agent of the client itself, so neither the permission profile
 * EN: nor the worker marker is applied.
 * RU: Одношаговый запуск рабочего болта Orca для клиента, отличного от клиента субагентов:
 * RU: `<binary> orchestration worker-start --agent <agent> --model <model> [--effort <effort>] --worktree
 * RU: path:<worktree> --spec <brief>`. Orca сам запускает агента клиента, поэтому ни профиль разрешений, ни маркер
 * RU: рабочего не применяются.
 */
export function buildAgentLaunch(input: AgentLaunchInput): AgentLaunch {
  checkLaunchValue("agent", input.agent);
  checkLaunchValue("model", input.model);
  if (input.effort !== null) {
    checkLaunchValue("effort", input.effort);
  }
  return {
    argv: [
      input.binary,
      "orchestration",
      "worker-start",
      "--agent",
      input.agent,
      "--model",
      input.model,
      ...(input.effort === null ? [] : ["--effort", input.effort]),
      "--worktree",
      `path:${input.worktree}`,
      "--spec",
      input.brief,
    ],
  };
}
