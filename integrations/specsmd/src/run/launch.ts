// EN: The only Orca launch builder: the two-step launch `terminal create` + `orchestration worker-start --terminal`,
// EN: with the readiness wait `terminal wait --for tui-idle` between the two steps.
// RU: Единственный построитель запуска Orca: двухшаговый запуск `terminal create` + `orchestration worker-start --terminal`
// RU: с ожиданием готовности `terminal wait --for tui-idle` между двумя шагами.
import { MODEL_ID_PATTERN } from "../models/config/check.js";
import { WAIT_TIMEOUT_MS } from "./launch-wait.js";
import { RunConfigError } from "./types.js";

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
