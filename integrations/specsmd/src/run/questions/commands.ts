// EN: Handlers of `aidlc-run ask`, `aidlc-run inbox` and `aidlc-run answer`; `argv[0]` names the command. Options are
// EN: parsed strictly; errors map to exit codes 1 (internal or transport), 2 (usage), 3 (refused), 5 (configuration).
// RU: Обработчики `aidlc-run ask`, `aidlc-run inbox` и `aidlc-run answer`; `argv[0]` называет команду. Опции
// RU: разбираются строго; ошибки отображаются в коды 1 (внутренняя ошибка или транспорт), 2 (использование), 3 (отказ),
// RU: 5 (конфигурация).
import { parseArgs } from "node:util";
import { RefusedError } from "../../autonomy/errors.js";
import { assertIntentId } from "../../autonomy/level.js";
import { DECISION_KINDS, isDecisionKind } from "../../autonomy/rules.js";
import { AidlcError, formatError, UsageError } from "../../shared/errors.js";
import { EXIT_ERROR } from "../../shared/exit-codes.js";
import { runAnswer, type AnswerRequest } from "./answer.js";
import { runAsk, runResume } from "./ask.js";
import {
  DEFAULT_ASK_TIMEOUT_MS,
  MAX_TIMEOUT_MS,
  ORCA_CALL_TIMEOUT_MS,
  type AskOutcome,
} from "./bridge-orca.js";
import { importSubagentResult } from "./bridge-subagent.js";
import {
  escapeControl,
  formatTime,
  isWorkerRole,
  type RunContext,
} from "./context.js";
import { DEFAULT_WAIT_MS, listInbox, listUndelivered } from "./inbox.js";
import { readNotifySettings } from "./notify.js";
import { resolveCoordinatorRoot } from "./worktrees.js";

// EN: Commands this module answers, in help order.
// RU: Команды, на которые отвечает этот модуль, в порядке справки.
export const QUESTION_COMMANDS = ["ask", "inbox", "answer"] as const;

export interface QuestionsContext {
  // EN: Work tree the command runs in (coordinator or bolt work tree).
  // RU: Рабочее дерево, в котором выполняется команда (координатора или болта).
  readonly root: string;
  // EN: Current time; the clock when absent.
  // RU: Текущее время; системные часы, если не задано.
  readonly now?: () => Date;
  // EN: Process environment; `process.env` when absent.
  // RU: Окружение процесса; `process.env`, если не задано.
  readonly env?: Readonly<Record<string, string | undefined>>;
  // EN: Current directory; `root` when absent.
  // RU: Текущий каталог; `root`, если не задан.
  readonly cwd?: string;
}

export interface QuestionsResult {
  // EN: 0 ok, 1 internal or transport, 2 usage, 3 refused or pending, 5 configuration.
  // RU: 0 успех, 1 внутренняя ошибка или транспорт, 2 использование, 3 отказ или ожидание, 5 конфигурация.
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

type OptionSpec = Readonly<
  Record<
    string,
    { readonly type: "string" | "boolean"; readonly multiple?: boolean }
  >
>;

interface Parsed {
  readonly values: Readonly<
    Record<string, string | boolean | string[] | undefined>
  >;
  readonly positionals: readonly string[];
}

function parse(
  args: readonly string[],
  options: OptionSpec,
  positionals = 0,
): Parsed {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: [...args],
      options,
      strict: true,
      allowPositionals: positionals > 0,
    });
  } catch (error) {
    throw new UsageError(
      (error as Error).message.split(". ")[0] ?? "invalid arguments",
      { cause: error },
    );
  }
  if (parsed.positionals.length > positionals) {
    throw new UsageError(
      `unexpected argument ${JSON.stringify(parsed.positionals[positionals])}`,
    );
  }
  return {
    values: parsed.values as Parsed["values"],
    positionals: parsed.positionals,
  };
}

const text = (parsed: Parsed, name: string): string | null => {
  const value = parsed.values[name];
  return typeof value === "string" ? value : null;
};

const flag = (parsed: Parsed, name: string): boolean =>
  parsed.values[name] === true;

function intentOf(parsed: Parsed): string {
  const intent = text(parsed, "intent");
  if (intent === null) {
    throw new UsageError("--intent <id> is required");
  }
  assertIntentId(intent);
  return intent;
}

// EN: `--timeout-ms` as a whole number of milliseconds from 1 to `MAX_TIMEOUT_MS`; a value beyond the timer range is
// EN: refused (exit 2 naming the bound) before any Orca call, so no timer overflows.
// RU: `--timeout-ms` как целое число миллисекунд от 1 до `MAX_TIMEOUT_MS`; значение за пределами диапазона таймера
// RU: отклоняется (код 2 с названием границы) до любого вызова Orca, поэтому ни один таймер не переполняется.
function timeoutOf(parsed: Parsed, fallback: number): number {
  const value = text(parsed, "timeout-ms");
  if (value === null) {
    return fallback;
  }
  if (!/^[1-9][0-9]{0,9}$/.test(value)) {
    throw new UsageError(
      "--timeout-ms must be a positive whole number of milliseconds",
    );
  }
  const timeoutMs = Number(value);
  if (timeoutMs > MAX_TIMEOUT_MS) {
    throw new UsageError(
      `--timeout-ms must be at most ${String(MAX_TIMEOUT_MS)} ms (the timer range minus the ${String(ORCA_CALL_TIMEOUT_MS)} ms margin of an Orca call), got ${value}`,
    );
  }
  return timeoutMs;
}

function refuseWorker(run: RunContext, command: string): void {
  if (isWorkerRole(run.env)) {
    throw new RefusedError(
      `aidlc-run ${command} belongs to the coordinator session; a worker asks with aidlc-run ask`,
    );
  }
}

async function ask(
  args: readonly string[],
  run: RunContext,
): Promise<AskOutcome> {
  const parsed = parse(args, {
    intent: { type: "string" },
    bolt: { type: "string" },
    stage: { type: "string" },
    kind: { type: "string" },
    question: { type: "string" },
    option: { type: "string", multiple: true },
    recommendation: { type: "string" },
    details: { type: "string" },
    "timeout-ms": { type: "string" },
    resume: { type: "string" },
    json: { type: "boolean" },
  });
  const timeoutMs = timeoutOf(parsed, DEFAULT_ASK_TIMEOUT_MS);
  const resume = text(parsed, "resume");
  if (resume !== null) {
    return runResume(run, resume, timeoutMs);
  }
  const kind = text(parsed, "kind");
  if (kind === null || !isDecisionKind(kind)) {
    throw new UsageError(
      `--kind must be one of ${DECISION_KINDS.join("|")} (lowercase)${kind === null ? "" : `, got ${JSON.stringify(kind)}`}`,
    );
  }
  const question = text(parsed, "question");
  if (question === null) {
    throw new UsageError("--question <text> is required");
  }
  const details = text(parsed, "details");
  const options = parsed.values["option"];
  return runAsk(run, {
    draft: {
      intent: intentOf(parsed),
      kind,
      bolt: text(parsed, "bolt"),
      stage: text(parsed, "stage"),
      question,
      ...(details === null ? {} : { details }),
      options: Array.isArray(options) ? options : [],
      recommendation: text(parsed, "recommendation"),
    },
    isJson: flag(parsed, "json"),
    timeoutMs,
  });
}

async function inbox(
  args: readonly string[],
  run: RunContext,
): Promise<string> {
  const parsed = parse(args, {
    intent: { type: "string" },
    json: { type: "boolean" },
    wait: { type: "boolean" },
    "timeout-ms": { type: "string" },
    undelivered: { type: "boolean" },
    "import-result": { type: "string" },
    "agent-id": { type: "string" },
  });
  refuseWorker(run, "inbox");
  const intent = intentOf(parsed);
  const waitMs = flag(parsed, "wait")
    ? timeoutOf(parsed, DEFAULT_WAIT_MS)
    : null;
  const root = await resolveCoordinatorRoot(run.root, intent);
  // EN: The `notify:` block is validated at load in every mode (exit 5 naming the key), not only where it is used.
  // RU: Блок `notify:` проверяется при загрузке в каждом режиме (код 5 с именем ключа), а не только там, где он нужен.
  await readNotifySettings(root);
  const isJson = flag(parsed, "json");
  const result = text(parsed, "import-result");
  if (result !== null) {
    const agentId = text(parsed, "agent-id");
    if (agentId === null) {
      throw new UsageError(
        "--import-result needs --agent-id <id> of the subagent",
      );
    }
    return importSubagentResult(run, root, intent, result, agentId);
  }
  if (flag(parsed, "undelivered")) {
    if (flag(parsed, "wait")) {
      throw new UsageError("--undelivered and --wait cannot be combined");
    }
    return listUndelivered(run, root, { intent, isJson });
  }
  return listInbox(run, root, { intent, isJson, waitMs });
}

function answerRequest(parsed: Parsed): AnswerRequest {
  const id = parsed.positionals[0];
  if (id === undefined) {
    throw new UsageError(
      "the question id is required: aidlc-run answer <q-id> ...",
    );
  }
  const decidedBy = text(parsed, "decided-by") ?? "human";
  if (decidedBy !== "human" && decidedBy !== "coordinator") {
    throw new UsageError("--decided-by must be human or coordinator");
  }
  const method = text(parsed, "method");
  if (method !== null && method !== "resume" && method !== "handoff") {
    throw new UsageError("--method must be resume or handoff");
  }
  const isRedeliver = flag(parsed, "redeliver");
  const isConfirm = flag(parsed, "confirm-delivery");
  if (isRedeliver && isConfirm) {
    throw new UsageError(
      "--redeliver and --confirm-delivery cannot be combined",
    );
  }
  if (method !== null && !isRedeliver) {
    throw new UsageError("--method applies to --redeliver only");
  }
  return {
    id,
    intent: intentOf(parsed),
    option: text(parsed, "option"),
    text: text(parsed, "text"),
    approvedBy: text(parsed, "approved-by"),
    decidedBy,
    mode: isRedeliver ? "redeliver" : isConfirm ? "confirm" : "answer",
    method,
  };
}

async function answer(
  args: readonly string[],
  run: RunContext,
): Promise<AskOutcome> {
  const parsed = parse(
    args,
    {
      intent: { type: "string" },
      option: { type: "string" },
      text: { type: "string" },
      "approved-by": { type: "string" },
      "decided-by": { type: "string" },
      redeliver: { type: "boolean" },
      method: { type: "string" },
      "confirm-delivery": { type: "boolean" },
      json: { type: "boolean" },
    },
    1,
  );
  refuseWorker(run, "answer");
  const request = answerRequest(parsed);
  const root = await resolveCoordinatorRoot(run.root, request.intent);
  // EN: The `notify:` block is validated at load in every mode (exit 5 naming the key), before the log is touched.
  // RU: Блок `notify:` проверяется при загрузке в каждом режиме (код 5 с именем ключа) до обращения к журналу.
  await readNotifySettings(root);
  return runAnswer(run, root, request);
}

async function dispatch(
  argv: readonly string[],
  run: RunContext,
): Promise<AskOutcome> {
  const [command, ...args] = argv;
  if (command === "ask") {
    return ask(args, run);
  }
  if (command === "inbox") {
    return { exitCode: 0, stdout: await inbox(args, run) };
  }
  if (command === "answer") {
    return answer(args, run);
  }
  throw new UsageError(
    command === undefined
      ? "a command is required: ask, inbox, answer"
      : `unknown command ${JSON.stringify(command)}: expected ask, inbox or answer`,
  );
}

/**
 * EN: Runs one of `ask`, `inbox`, `answer` and returns its exit code and output; the only try/catch of the handlers.
 * RU: Выполняет одну из команд `ask`, `inbox`, `answer` и возвращает код завершения и вывод; единственный try/catch
 * RU: обработчиков.
 */
export async function runQuestionsCommand(
  argv: readonly string[],
  ctx: QuestionsContext,
): Promise<QuestionsResult> {
  const stderr: string[] = [];
  const clock = ctx.now ?? (() => new Date());
  const run: RunContext = {
    root: ctx.root,
    cwd: ctx.cwd ?? ctx.root,
    env: ctx.env ?? process.env,
    stamp: () => formatTime(clock()),
    warn: (line) => {
      stderr.push(`warning: ${escapeControl(line)}\n`);
    },
    stderr: (chunk) => {
      stderr.push(chunk);
    },
  };
  try {
    const outcome = await dispatch(argv, run);
    return { ...outcome, stderr: stderr.join("") };
  } catch (error) {
    const message =
      error instanceof AidlcError
        ? `error: ${escapeControl(error.message)}\n`
        : `internal error: ${escapeControl(formatError(error))}\n`;
    return {
      exitCode: error instanceof AidlcError ? error.exitCode : EXIT_ERROR,
      stdout: "",
      stderr: `${stderr.join("")}${message}`,
    };
  }
}
