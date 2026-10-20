// EN: Handlers of `aidlc-run autonomy` and `aidlc-run decide-allowed`; the runner writes the result and exits. On an
// EN: exit code other than 0 stdout is empty and stderr names the problem (file and key for exit 5).
// RU: Обработчики `aidlc-run autonomy` и `aidlc-run decide-allowed`; исполнитель выводит результат и завершается. При
// RU: коде завершения, отличном от 0, stdout пуст, а stderr называет проблему (файл и ключ для кода 5).
import { parseArgs } from "node:util";
import { boltPaths } from "../gate/loop/paths.js";
import { AidlcError, formatError, UsageError } from "../shared/errors.js";
import { EXIT_ERROR, EXIT_OK } from "../shared/exit-codes.js";
import { readBudgetSnapshot } from "./budget.js";
import { classifyCommandLine } from "./command-kind.js";
import { RefusedError } from "./errors.js";
import { assertIntentId, resolveLevel, resolveProjectLevel } from "./level.js";
import {
  applyBudgetException,
  AUTONOMY_LEVELS,
  decide,
  DECISION_KINDS,
  isAutonomyLevel,
  isDecisionKind,
  rulesFor,
  type AutonomyLevel,
  type DecisionCommand,
  type DecisionKind,
} from "./rules.js";
import {
  setIntentLevel,
  setProjectLevel,
  type LevelChange,
} from "./set-level.js";

export interface AutonomyIo {
  // EN: Repository work tree root (coordinator worktree).
  // RU: Корень рабочего дерева репозитория (рабочее дерево координатора).
  readonly root: string;
  // EN: Seconds-precision ISO time; the current time when absent.
  // RU: Время ISO с точностью до секунд; текущее время, если не задано.
  readonly now?: () => string;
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

/**
 * EN: `aidlc-run autonomy get|set ...`; `argv` is what follows `autonomy`.
 * RU: `aidlc-run autonomy get|set ...`; `argv` - аргументы после `autonomy`.
 */
export function runAutonomyCommand(
  argv: readonly string[],
  io: AutonomyIo,
): Promise<CommandResult> {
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

// EN: The decision command of `--command`, checked against the declared `--kind`.
// RU: Команда решения из `--command`, сверенная с объявленным `--kind`.
function commandOption(
  text: string,
  declared: DecisionKind | undefined,
): { command: DecisionCommand; kind: DecisionKind } {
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
  if (result.status === "invalid") {
    throw new UsageError(`--command: ${result.reason}`);
  }
  const command = result.value;
  if (declared === undefined || declared === command.kind) {
    return { command, kind: command.kind };
  }
  if (declared === "procedural") {
    if (!command.isProceduralAllowed) {
      throw new RefusedError(
        `a ${command.kind} decision cannot be declared procedural (${command.command}); only resume and conflict resolve --as test-wrong|implementation-wrong may be`,
      );
    }
    return { command, kind: "procedural" };
  }
  throw new UsageError(
    `--kind ${declared} does not match the kind ${command.kind} of the command (${command.command})`,
  );
}

/**
 * EN: `aidlc-run decide-allowed ...`; `argv` is what follows `decide-allowed`.
 * RU: `aidlc-run decide-allowed ...`; `argv` - аргументы после `decide-allowed`.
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
    const { level } = await resolveLevel(io.root, intent);
    let decision = decide(level, kind);
    if (derived?.command.isBudgetRaise === true && bolt !== null) {
      const budget = await readBudgetSnapshot(io.root, bolt);
      if (budget !== null) {
        decision = applyBudgetException(decision, budget);
      }
    }
    const output = {
      kind: decision.kind,
      level: decision.level,
      decision: decision.decision,
      rule: decision.rule,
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
      : `${decision.decision} ${decision.rule}\n`;
  });
}
