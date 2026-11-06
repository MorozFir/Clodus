// EN: The only Orca launch builder: the two-step launch `terminal create` + `orchestration worker-start --terminal`,
// EN: with the readiness wait `terminal wait --for tui-idle` between the two steps, and the runner of these steps.
// RU: Единственный построитель запуска Orca: двухшаговый запуск `terminal create` + `orchestration worker-start --terminal`
// RU: с ожиданием готовности `terminal wait --for tui-idle` между двумя шагами, и исполнитель этих шагов.
import { MODEL_ID_PATTERN } from "../models/config/check.js";
import { ExecTimeoutError, formatError } from "../shared/errors.js";
import type { ExecOptions, ExecResult } from "../shared/exec.js";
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

// EN: Value at `path` inside parsed JSON, `undefined` when a step of the path is missing or not an object.
// RU: Значение по пути `path` внутри разобранного JSON, `undefined`, если шаг пути отсутствует или не объект.
function jsonField(value: unknown, path: readonly string[]): unknown {
  let current = value;
  for (const key of path) {
    if (typeof current !== "object" || current === null) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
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

// EN: What Orca said about a failed step: the `error.message` of its JSON (stderr, then stdout), else the first
// EN: non-empty line of stderr; empty when there is nothing.
// RU: Что Orca сообщил о сбойном шаге: `error.message` его JSON (stderr, затем stdout), иначе первая непустая строка
// RU: stderr; пусто, если сообщить нечего.
function orcaDetail(result: ExecResult): string {
  for (const text of [result.stderr, result.stdout]) {
    const message = jsonField(parseJson(text), ["error", "message"]);
    if (typeof message === "string" && message !== "") {
      return message;
    }
  }
  return (
    result.stderr
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line !== "") ?? ""
  );
}

// EN: How a step ended for a message: `exited <n>` or `was stopped by <signal>`, with what Orca said.
// RU: Как завершился шаг, для сообщения: `exited <n>` или `was stopped by <signal>`, со словами Orca.
function exitText(result: ExecResult): string {
  const exit =
    result.status === null
      ? `was stopped by ${result.signal ?? "a signal"}`
      : `exited ${String(result.status)}`;
  const detail = orcaDetail(result);
  return detail === "" ? exit : `${exit}: ${detail}`;
}

// EN: Runs one launch step; a process that cannot run is a `RunRefusedError` naming the step.
// RU: Выполняет один шаг запуска; процесс, который не удалось выполнить, - `RunRefusedError` с именем шага.
async function runLaunchStep(
  exec: RunExec,
  step: string,
  argv: readonly string[],
  options?: ExecOptions,
): Promise<ExecResult> {
  try {
    return await exec(argv, options);
  } catch (error) {
    throw new RunRefusedError(
      `Orca launch step ${step} did not complete: ${formatError(error)}`,
      { cause: error },
    );
  }
}

// EN: The launch array with every `{terminal}` replaced by the handle.
// RU: Массив запуска, в котором каждый `{terminal}` заменен дескриптором.
const withTerminal = (argv: readonly string[], handle: string): string[] =>
  argv.map((word) => word.replaceAll(TERMINAL_PLACEHOLDER, handle));

// EN: Runs `prepare` and returns the terminal handle it printed (`result.terminal.handle` of `terminal create --json`).
// RU: Выполняет `prepare` и возвращает напечатанный им дескриптор терминала (`result.terminal.handle` из
// RU: `terminal create --json`).
async function createTerminal(
  launch: OrcaLaunch,
  exec: RunExec,
): Promise<string> {
  const created = await runLaunchStep(exec, "prepare", launch.prepare);
  if (created.status !== 0) {
    throw new RunRefusedError(
      `Orca launch step prepare (terminal create) ${exitText(created)}; no worker terminal was created`,
    );
  }
  const handle = jsonField(parseJson(created.stdout), [
    "result",
    "terminal",
    "handle",
  ]);
  if (
    typeof handle !== "string" ||
    handle === "" ||
    handle.startsWith("-")
  ) {
    throw new RunRefusedError(
      "Orca launch step prepare (terminal create) printed no terminal handle at result.terminal.handle; the task was not sent",
    );
  }
  return handle;
}

// EN: Runs the readiness wait for `handle`; any outcome other than a satisfied wait is a refusal with the timeout message
// EN: of the terminal.
// RU: Выполняет ожидание готовности для `handle`; любой исход, кроме выполненного ожидания, - отказ с сообщением о
// RU: тайм-ауте терминала.
async function waitReady(
  launch: OrcaLaunch,
  exec: RunExec,
  handle: string,
): Promise<void> {
  let waited: ExecResult;
  try {
    waited = await exec(withTerminal(launch.wait, handle), {
      timeoutMs: WAIT_COMMAND_TIMEOUT_MS,
    });
  } catch (error) {
    const how =
      error instanceof ExecTimeoutError
        ? `the wait process was stopped after ${String(error.timeoutMs)} ms`
        : `the wait process did not complete: ${formatError(error)}`;
    throw new RunRefusedError(`${waitTimeoutMessage(handle)} (${how})`, {
      cause: error,
    });
  }
  if (waited.status !== 0) {
    throw new RunRefusedError(
      `${waitTimeoutMessage(handle)} (terminal wait ${exitText(waited)})`,
    );
  }
  const satisfied = jsonField(parseJson(waited.stdout), [
    "result",
    "wait",
    "satisfied",
  ]);
  if (satisfied !== true) {
    throw new RunRefusedError(
      `${waitTimeoutMessage(handle)} (terminal wait reported the condition as not satisfied)`,
    );
  }
}

/**
 * EN: Runs an Orca launch through `exec` in the order `prepare`, `wait`, `argv`. The handle `prepare` prints
 * EN: (`result.terminal.handle` of `terminal create --json`) replaces `{terminal}` in `wait` and `argv`. The wait runs
 * EN: with a process timeout of `WAIT_COMMAND_TIMEOUT_MS`, above the `WAIT_TIMEOUT_MS` Orca waits, so the process is
 * EN: never killed before Orca answers. A wait that exits non-zero, reports `result.wait.satisfied` other than `true`,
 * EN: or is stopped by the process runner is a `RunRefusedError` (exit 3) whose message contains
 * EN: `waitTimeoutMessage(<handle>)`; `argv` is not run then. A failed `prepare` or `argv` step is a `RunRefusedError`
 * EN: naming the step. Resolves with the handle after `argv` exited 0.
 * RU: Выполняет запуск Orca через `exec` в порядке `prepare`, `wait`, `argv`. Дескриптор, напечатанный `prepare`
 * RU: (`result.terminal.handle` из `terminal create --json`), заменяет `{terminal}` в `wait` и `argv`. Ожидание
 * RU: выполняется с тайм-аутом процесса `WAIT_COMMAND_TIMEOUT_MS`, большим `WAIT_TIMEOUT_MS`, который ждет Orca,
 * RU: поэтому процесс никогда не прерывается раньше ответа Orca. Ожидание, завершившееся ненулевым кодом, сообщившее
 * RU: `result.wait.satisfied`, отличное от `true`, или остановленное запуском процессов, - `RunRefusedError` (код 3),
 * RU: сообщение которого содержит `waitTimeoutMessage(<handle>)`; `argv` тогда не выполняется. Сбойный шаг `prepare`
 * RU: или `argv` - `RunRefusedError` с именем шага. Разрешается дескриптором после того, как `argv` завершился с кодом 0.
 */
export async function runOrcaLaunch(
  launch: OrcaLaunch,
  exec: RunExec,
): Promise<{ readonly terminal: string }> {
  const handle = await createTerminal(launch, exec);
  await waitReady(launch, exec, handle);
  const started = await runLaunchStep(
    exec,
    "argv",
    withTerminal(launch.argv, handle),
  );
  if (started.status !== 0) {
    throw new RunRefusedError(
      `Orca launch step argv (orchestration worker-start) for terminal ${handle} ${exitText(started)}`,
    );
  }
  return { terminal: handle };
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
