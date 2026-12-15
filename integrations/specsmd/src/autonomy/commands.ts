// EN: Handlers of `aidlc-run autonomy` and `aidlc-run decide-allowed`; the runner writes the result and exits. On an
// EN: exit code other than 0 stdout is empty and stderr names the problem (file and key for exit 5).
// RU: Обработчики `aidlc-run autonomy` и `aidlc-run decide-allowed`; исполнитель выводит результат и завершается. При
// RU: коде завершения, отличном от 0, stdout пуст, а stderr называет проблему (файл и ключ для кода 5).
import { existsSync } from "node:fs";
import { relative } from "node:path";
import { parseArgs } from "node:util";
import { boltPaths } from "../gate/loop/paths.js";
import { readLoopState } from "../gate/loop/state.js";
import { isWorkerRole, workerRoleText } from "../gate/loop/worker-role.js";
import { readRunState, runStatePath } from "../run/run-state.js";
import { AidlcError, formatError, UsageError } from "../shared/errors.js";
import { EXIT_ERROR, EXIT_OK } from "../shared/exit-codes.js";
import { readBudgetSnapshot } from "./budget.js";
import { classifyCommandLine } from "./command-kind.js";
import { EXIT_REFUSED, RefusedError } from "./errors.js";
import { assertIntentId, resolveLevel, resolveProjectLevel } from "./level.js";
import {
  applyBudgetException,
  AUTONOMY_LEVELS,
  decide,
  DECISION_KINDS,
  isAutonomyLevel,
  isDecisionKind,
  mayDeclareProcedural,
  rulesFor,
  type AutonomyLevel,
  type DecisionCommand,
  type DecisionKind,
  type RuleDecision,
} from "./rules.js";
import {
  setIntentLevel,
  setProjectLevel,
  type LevelChange,
} from "./set-level.js";
import {
  decidePublish,
  publishLineProblemOf,
  type PublishInvocation,
} from "./publish-policy.js";
import { listWorktrees, resolveTrustedLevel } from "./trusted-root.js";

export interface AutonomyIo {
  // EN: Repository work tree root (coordinator worktree).
  // RU: Корень рабочего дерева репозитория (рабочее дерево координатора).
  readonly root: string;
  // EN: Seconds-precision ISO time; the current time when absent.
  // RU: Время ISO с точностью до секунд; текущее время, если не задано.
  readonly now?: () => string;
  // EN: Environment of the process (`AIDLC_ROLE`); the process environment when absent.
  // RU: Окружение процесса (`AIDLC_ROLE`); окружение процесса, если не задано.
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export interface CommandResult {
  // EN: 0 ok, 1 internal, 2 usage, 3 refused, 5 config.
  // RU: 0 успех, 1 внутренняя ошибка, 2 использование, 3 отказ, 5 конфигурация.
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

type OptionTypes = Record<
  string,
  { readonly type: "string" | "boolean"; readonly multiple?: false }
>;

type Values = Readonly<Record<string, string | boolean | undefined>>;

const defaultNow = (): string =>
  new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * EN: Strict option parsing: unknown options, missing values and positional arguments are usage errors (exit 2).
 * RU: Строгий разбор опций: неизвестные опции, пропущенные значения и позиционные аргументы - ошибки использования (код 2).
 */
function parseOptions(args: readonly string[], options: OptionTypes): Values {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: [...args],
      options,
      strict: true,
      allowPositionals: false,
    });
  } catch (error) {
    throw new UsageError(
      (error as Error).message.split(". ")[0] ?? "invalid arguments",
      { cause: error },
    );
  }
  return parsed.values as Values;
}

const stringOf = (values: Values, name: string): string | undefined => {
  const value = values[name];
  return typeof value === "string" ? value : undefined;
};

const flagOf = (values: Values, name: string): boolean => values[name] === true;

const json = (value: unknown): string => `${JSON.stringify(value)}\n`;

// EN: Runs a handler body and maps its errors to exit codes; the only try/catch of the handlers.
// RU: Выполняет тело обработчика и отображает его ошибки в коды завершения; единственный try/catch обработчиков.
async function boundary(body: () => Promise<string>): Promise<CommandResult> {
  try {
    return { exitCode: EXIT_OK, stdout: await body(), stderr: "" };
  } catch (error) {
    if (error instanceof AidlcError) {
      return {
        exitCode: error.exitCode,
        stdout: "",
        stderr: `error: ${error.message}\n`,
      };
    }
    return {
      exitCode: EXIT_ERROR,
      stdout: "",
      stderr: `internal error: ${formatError(error)}\n`,
    };
  }
}

// EN: `--intent <id>` or `--project`, exactly one of them.
// RU: `--intent <id>` или `--project`, ровно одно из них.
function scopeOf(values: Values): { intent: string } | { project: true } {
  const intent = stringOf(values, "intent");
  const project = flagOf(values, "project");
  if ((intent === undefined) === !project) {
    throw new UsageError(
      "exactly one of --intent <id> and --project is required",
    );
  }
  if (intent === undefined) {
    return { project: true };
  }
  assertIntentId(intent);
  return { intent };
}

function levelOption(values: Values): AutonomyLevel {
  const level = stringOf(values, "level");
  if (level === undefined) {
    throw new UsageError(`--level <${AUTONOMY_LEVELS.join("|")}> is required`);
  }
  if (!isAutonomyLevel(level)) {
    throw new UsageError(
      `unknown level ${JSON.stringify(level)}: expected ${AUTONOMY_LEVELS.join("|")} (lowercase)`,
    );
  }
  return level;
}

async function runGet(
  args: readonly string[],
  io: AutonomyIo,
): Promise<string> {
  const values = parseOptions(args, {
    intent: { type: "string" },
    project: { type: "boolean" },
    json: { type: "boolean" },
  });
  const scope = scopeOf(values);
  const asJson = flagOf(values, "json");
  if ("intent" in scope) {
    const { level, source } = await resolveLevel(io.root, scope.intent);
    return asJson
      ? json({ intent: scope.intent, level, source, rules: rulesFor(level) })
      : `${scope.intent}: ${level} (${source})\n`;
  }
  const { level, source } = await resolveProjectLevel(io.root);
  return asJson
    ? json({ level, source, recommended: true, rules: rulesFor(level) })
    : `project: ${level} (${source})\n`;
}

async function runSet(
  args: readonly string[],
  io: AutonomyIo,
): Promise<string> {
  const values = parseOptions(args, {
    intent: { type: "string" },
    project: { type: "boolean" },
    level: { type: "string" },
    "set-by": { type: "string" },
    reason: { type: "string" },
    json: { type: "boolean" },
  });
  const scope = scopeOf(values);
  const to = levelOption(values);
  const setBy = stringOf(values, "set-by");
  if (setBy === undefined || setBy.trim() === "") {
    throw new UsageError("--set-by <name> is required: who sets the level");
  }
  const request = {
    to,
    setBy,
    reason: stringOf(values, "reason") ?? null,
    at: (io.now ?? defaultNow)(),
  };
  const change: LevelChange =
    "intent" in scope
      ? await setIntentLevel(io.root, scope.intent, request)
      : await setProjectLevel(io.root, request);
  if (flagOf(values, "json")) {
    return json({
      scope: change.scope,
      ...(change.intent === null ? {} : { intent: change.intent }),
      from: change.from,
      to: change.to,
      changed: change.changed,
    });
  }
  return change.changed
    ? `${change.intent ?? "project"}: ${change.from} -> ${change.to}\n`
    : "unchanged\n";
}

// EN: `aidlc-run` commands that record a human decision; a process under the worker role is refused them (exit 3).
// RU: Команды `aidlc-run`, фиксирующие решение человека; процессу под ролью рабочего в них отказано (код 3).
export const WORKER_REFUSED_RUN_COMMANDS: readonly string[] = [
  "autonomy set",
  "answer",
  "inbox",
];

/**
 * EN: Refusal (exit 3, empty stdout) of an `aidlc-run` command of `WORKER_REFUSED_RUN_COMMANDS` under the worker role
 * EN: (`AIDLC_ROLE` non-empty and not exactly `coordinator`), else `null`. `command` is the command path
 * EN: (`autonomy set`, `answer`, `inbox`); it is checked before any argument is read.
 * RU: Отказ (код 3, пустой stdout) для команды `aidlc-run` из `WORKER_REFUSED_RUN_COMMANDS` под ролью рабочего
 * RU: (`AIDLC_ROLE` непуст и не равен в точности `coordinator`), иначе `null`. `command` - путь команды
 * RU: (`autonomy set`, `answer`, `inbox`); проверяется до чтения аргументов.
 */
export function refuseWorkerCommand(
  command: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): CommandResult | null {
  if (!WORKER_REFUSED_RUN_COMMANDS.includes(command) || !isWorkerRole(env)) {
    return null;
  }
  return {
    exitCode: EXIT_REFUSED,
    stdout: "",
    stderr: `error: aidlc-run ${command} records a human decision and is refused under the worker role (${workerRoleText(env)}); escalate through the coordinator session (aidlc-run ask)\n`,
  };
}

/**
 * EN: `aidlc-run autonomy get|set ...`; `argv` is what follows `autonomy`.
 * RU: `aidlc-run autonomy get|set ...`; `argv` - аргументы после `autonomy`.
 */
export function runAutonomyCommand(
  argv: readonly string[],
  io: AutonomyIo,
): Promise<CommandResult> {
  const refused =
    argv[0] === "set"
      ? refuseWorkerCommand("autonomy set", io.env ?? process.env)
      : null;
  if (refused !== null) {
    return Promise.resolve(refused);
  }
  return boundary(async () => {
    const [sub, ...args] = argv;
    if (sub === "get") {
      return await runGet(args, io);
    }
    if (sub === "set") {
      return await runSet(args, io);
    }
    throw new UsageError(
      sub === undefined
        ? "a sub-command is required: get, set"
        : `unknown sub-command ${JSON.stringify(sub)}: expected get or set`,
    );
  });
}

// EN: Rule of a coordinator decision whose bolt state cannot be read or validated (runner-plan PC-8).
// RU: Правило решения координатора, состояние болта которого нельзя прочитать или проверить (runner-plan PC-8).
export const BOLT_STATE_UNREADABLE_RULE = "always-human.bolt-state-unreadable";

// EN: Rule id of a budget raise whose bolt has no verification state. RU: Идентификатор правила повышения бюджета болта без состояния проверки.
export const BOLT_STATE_MISSING_RULE = "always-human.bolt-state-missing";
// EN: Rule of a decision whose level cannot be read from a trusted source (runner-plan PC-5).
// RU: Правило решения, уровень которого нельзя прочитать из доверенного источника (runner-plan PC-5).
export const LEVEL_UNTRUSTED_RULE = "always-human.level-untrusted";

// EN: The decision command of `--command`, checked against the declared `--kind`; a procedural declaration is checked
// EN: against the level later (`mayDeclareProcedural`).
// RU: Команда решения из `--command`, сверенная с объявленным `--kind`; объявление процедурного вида проверяется по
// RU: уровню позже (`mayDeclareProcedural`).
function commandOption(
  text: string,
  declared: DecisionKind | undefined,
): {
  command: DecisionCommand;
  kind: DecisionKind;
  invocation: PublishInvocation | null;
} {
  const result = classifyCommandLine(text);
  if (result.status === "none") {
    throw new UsageError(
      `--command is not a human-decision command: ${JSON.stringify(text)}`,
    );
  }
  if (result.status === "multiple") {
    throw new UsageError(
      `--command holds ${String(result.commands.length)} human-decision commands (${result.commands.join(", ")}); ask one decision per call`,
    );
  }
  if (result.status === "invalid" || result.status === "unreadable") {
    throw new UsageError(`--command: ${result.reason}`);
  }
  const command = result.value;
  const invocation = result.invocation ?? null;
  if (declared === undefined || declared === command.kind) {
    return { command, kind: command.kind, invocation };
  }
  if (declared === "procedural") {
    if (!command.isProceduralAllowed) {
      throw new RefusedError(
        `a ${command.kind} decision cannot be declared procedural (${command.command}); only resume and conflict resolve --as test-wrong|implementation-wrong may be`,
      );
    }
    return { command, kind: "procedural", invocation };
  }
  throw new UsageError(
    `--kind ${declared} does not match the kind ${command.kind} of the command (${command.command})`,
  );
}

// EN: Where the loop state of a bolt was looked up and what was found there.
// RU: Где искалось состояние цикла болта и что там найдено.
type BoltState =
  | { readonly status: "missing" }
  | { readonly status: "read"; readonly root: string }
  | { readonly status: "unreadable"; readonly reason: string };

const unique = (items: readonly (string | null | undefined)[]): string[] => [
  ...new Set(items.filter((item): item is string => typeof item === "string")),
];

const shown = (root: string, path: string): string => {
  const rel = relative(root, path);
  return rel === "" || rel.startsWith("..") ? path : rel;
};

/**
 * EN: Looks up `verification/state.json` of `bolt`: in the bolt worktree recorded in `run-state.json` of the intent,
 * EN: then in the worktree of branch `bolt/<bolt>` (`git worktree list`), then under `root`; the first existing file
 * EN: is validated. No file anywhere is `missing` (the rule table applies); an unreadable run state or state file is
 * EN: `unreadable` with a reason naming the file (runner-plan PC-8).
 * RU: Ищет `verification/state.json` болта `bolt`: в рабочем дереве болта, записанном в `run-state.json` намерения,
 * RU: затем в рабочем дереве ветки `bolt/<bolt>` (`git worktree list`), затем в `root`; первый найденный файл
 * RU: проверяется. Отсутствие файла везде - `missing` (действует таблица правил); нечитаемое состояние запусков или
 * RU: файл состояния - `unreadable` с причиной, называющей файл (runner-plan PC-8).
 */
async function locateBoltState(
  root: string,
  runRoot: string,
  intent: string,
  bolt: string,
): Promise<BoltState> {
  let recorded: string | null;
  try {
    const state = await readRunState(runRoot, intent);
    const runs = state.runs.filter((run) => run.bolt === bolt);
    recorded =
      (runs.find((run) => run.ended === null) ?? runs.at(-1))?.worktree ?? null;
  } catch (error) {
    if (!(error instanceof AidlcError)) {
      throw error;
    }
    return {
      status: "unreadable",
      reason: `${shown(root, runStatePath(runRoot, intent))} cannot be read (${error.message}), so the state.json of bolt ${bolt} cannot be located`,
    };
  }
  const listed = (await listWorktrees(root)).find(
    (entry) => entry.branch === `refs/heads/bolt/${bolt}`,
  )?.path;
  for (const candidate of unique([recorded, listed, root])) {
    const path = boltPaths(candidate, bolt).statePath;
    if (!existsSync(path)) {
      continue;
    }
    try {
      await readLoopState(path);
      return { status: "read", root: candidate };
    } catch (error) {
      return {
        status: "unreadable",
        reason: `the loop state ${shown(root, path)} (state.json) of bolt ${bolt} cannot be read or validated: ${formatError(error)}`,
      };
    }
  }
  return { status: "missing" };
}

/**
 * EN: `aidlc-run decide-allowed ...`; `argv` is what follows `decide-allowed`. The level is the trusted level of the
 * EN: work tree (topic level in a bolt worktree, runner-plan PC-5); a budget raise cannot be declared procedural below
 * EN: `autonomous` (exit 3, PC-7); with a bolt, a coordinator decision whose loop state cannot be read becomes human
 * EN: (PC-8). A fail-closed decision carries `reason`.
 * RU: `aidlc-run decide-allowed ...`; `argv` - аргументы после `decide-allowed`. Уровень - доверенный уровень рабочего
 * RU: дерева (уровень темы в рабочем дереве болта, runner-plan PC-5); увеличение бюджета нельзя объявить процедурным
 * RU: ниже `autonomous` (код 3, PC-7); при заданном болте решение координатора, состояние цикла которого нельзя
 * RU: прочитать, становится решением человека (PC-8). Решение с отказом в безопасную сторону содержит `reason`.
 */
export function runDecideAllowedCommand(
  argv: readonly string[],
  io: AutonomyIo,
): Promise<CommandResult> {
  return boundary(async () => {
    const values = parseOptions(argv, {
      intent: { type: "string" },
      kind: { type: "string" },
      command: { type: "string" },
      bolt: { type: "string" },
      json: { type: "boolean" },
    });
    const intent = stringOf(values, "intent");
    if (intent === undefined) {
      throw new UsageError("--intent <id> is required");
    }
    assertIntentId(intent);
    const kindText = stringOf(values, "kind");
    const commandText = stringOf(values, "command");
    if (kindText === undefined && commandText === undefined) {
      throw new UsageError(
        "one of --kind <kind> and --command <argv> is required",
      );
    }
    if (kindText !== undefined && !isDecisionKind(kindText)) {
      throw new UsageError(
        `unknown kind ${JSON.stringify(kindText)}: expected ${DECISION_KINDS.join("|")} (lowercase)`,
      );
    }
    const derived =
      commandText === undefined ? null : commandOption(commandText, kindText);
    const kind = derived?.kind ?? kindText;
    if (kind === undefined) {
      throw new UsageError("--kind <kind> is required");
    }
    const boltOption = stringOf(values, "bolt");
    const commandBolt = derived?.command.bolt ?? null;
    if (
      boltOption !== undefined &&
      commandBolt !== null &&
      boltOption !== commandBolt
    ) {
      throw new UsageError(
        `--bolt ${boltOption} differs from --bolt ${commandBolt} of the command`,
      );
    }
    const bolt = boltOption ?? commandBolt;
    if (bolt !== null) {
      boltPaths(io.root, bolt);
    }
    const trusted = await resolveTrustedLevel(io.root, intent);
    const level = trusted.status === "trusted" ? trusted.level : null;
    if (
      derived !== null &&
      kind === "procedural" &&
      derived.command.kind !== "procedural" &&
      !mayDeclareProcedural(derived.command, level)
    ) {
      throw new RefusedError(
        `a budget raise (${derived.command.command}) cannot be declared procedural at level ${level ?? "unknown"}; below autonomous it is a human decision`,
      );
    }
    let decision: RuleDecision | null =
      level === null ? null : decide(level, kind);
    let reason = trusted.status === "fail-closed" ? trusted.reason : null;
    // EN: A push-mr command given by `--command` is answered by the push-mr predicate shared with the hook; the kind
    // EN: alone stays with the human.
    // RU: Команда push-mr, заданная через `--command`, решается предикатом push-mr, общим с хуком; один вид остается за
    // RU: человеком.
    if (
      decision !== null &&
      kind === "push-mr" &&
      commandText !== undefined &&
      derived !== null &&
      derived.invocation !== null
    ) {
      const published = await decidePublish({
        root: io.root,
        caller: isWorkerRole(io.env ?? process.env) ? "worker" : "main",
        invocation: derived.invocation,
        intent,
      });
      // EN: The line condition of the hook applies as well: a change of the working directory or assignments in front
      // EN: of the command keep it with the human.
      // RU: Условие строки хука тоже действует: смена рабочего каталога или присваивания перед командой оставляют ее
      // RU: за человеком.
      const problem = published.allowed
        ? publishLineProblemOf(commandText, io.root)
        : null;
      if (problem !== null) {
        reason = problem;
      } else if (published.allowed) {
        decision = {
          ...decision,
          decision: "coordinator",
          rule: published.rule,
        };
      } else {
        reason = published.reason;
      }
    }
    if (decision !== null && bolt !== null) {
      const located = await locateBoltState(
        io.root,
        trusted.status === "trusted"
          ? (trusted.coordinatorRoot ?? io.root)
          : io.root,
        intent,
        bolt,
      );
      if (located.status === "unreadable") {
        if (decision.decision === "coordinator") {
          decision = {
            ...decision,
            decision: "human",
            rule: BOLT_STATE_UNREADABLE_RULE,
          };
          reason = located.reason;
        }
      } else if (
        located.status === "missing" &&
        derived?.command.isBudgetRaise === true &&
        decision.decision === "coordinator"
      ) {
        // EN: Without a verification state the budget exception cannot be checked, so a budget raise is answered by the
        // EN: strict table (a human decision), not by the plain table.
        // RU: Без состояния проверки исключение для бюджета проверить нельзя, поэтому повышение бюджета решается по
        // RU: строгой таблице (решение человека), а не по обычной.
        decision = {
          ...decision,
          decision: "human",
          rule: BOLT_STATE_MISSING_RULE,
        };
        reason = "the verification state of the bolt was not found";
      } else if (
        located.status === "read" &&
        derived?.command.isBudgetRaise === true
      ) {
        const budget = await readBudgetSnapshot(located.root, bolt);
        if (budget !== null) {
          decision = applyBudgetException(decision, budget);
        }
      }
    }
    const output = {
      kind,
      level: decision?.level ?? "unknown",
      decision: decision?.decision ?? "human",
      rule: decision?.rule ?? LEVEL_UNTRUSTED_RULE,
      ...(reason === null ? {} : { reason }),
      ...(derived === null
        ? {}
        : {
            derived_from: "command",
            ...(derived.kind === derived.command.kind
              ? {}
              : { derived_kind: derived.command.kind }),
          }),
    };
    return flagOf(values, "json")
      ? json(output)
      : `${output.decision} ${output.rule}${reason === null ? "" : ` (${reason})`}\n`;
  });
}
