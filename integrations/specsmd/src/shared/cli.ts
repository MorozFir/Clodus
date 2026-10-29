import { parseArgs } from "node:util";
import { AidlcError, UsageError, exitCodeOf } from "./errors.js";
import { EXIT_OK } from "./exit-codes.js";
import { createLogger, resolveLogLevel, type Logger } from "./log.js";

// EN: Command line framework: nested sub-commands, `node:util.parseArgs` options, `--json`, `--help`,
// EN: usage errors (exit 2), and mapping of typed errors to exit codes. Results go to stdout, logs to stderr.
// RU: Каркас командной строки: вложенные подкоманды, опции `node:util.parseArgs`, `--json`, `--help`,
// RU: ошибки использования (код 2) и отображение типизированных ошибок в коды завершения. Результаты - в stdout, логи - в stderr.

export interface OptionSpec {
  readonly type: "boolean" | "string";
  readonly description: string;
  readonly short?: string;
  /** EN: Repeatable option (string only). RU: Повторяемая опция (только string). */
  readonly multiple?: boolean;
  readonly required?: boolean;
  readonly valueName?: string;
  readonly choices?: readonly string[];
  /** EN: Parsed but not listed in the help (a removed form that answers with guidance). RU: Разбирается, но не выводится в справке (удаленная форма, отвечающая подсказкой). */
  readonly hidden?: boolean;
}

export interface PositionalSpec {
  readonly name: string;
  readonly description: string;
  readonly required?: boolean;
  readonly variadic?: boolean;
}

export interface CommandOutcome {
  /** EN: Process exit code; default 0. RU: Код завершения процесса; по умолчанию 0. */
  readonly exitCode?: number;
  /** EN: Fields merged into the `--json` result object. RU: Поля, добавляемые в JSON-результат `--json`. */
  readonly result?: Readonly<Record<string, unknown>>;
  /** EN: Text printed to stdout in plain mode. RU: Текст для stdout в обычном режиме. */
  readonly text?: string;
}

export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly cwd: string;
}

export interface CommandContext {
  /** EN: Resolved command path, for example `["patch", "record"]`. RU: Путь команды, например `["patch", "record"]`. */
  readonly command: readonly string[];
  readonly positionals: readonly string[];
  readonly json: boolean;
  readonly logger: Logger;
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  getString(name: string): string | undefined;
  /** EN: Throws `UsageError` when the option is absent. RU: Бросает `UsageError`, если опции нет. */
  requireString(name: string): string;
  getStrings(name: string): string[];
  getFlag(name: string): boolean;
}

export interface CommandSpec {
  readonly name: string;
  readonly summary: string;
  readonly options?: Readonly<Record<string, OptionSpec>>;
  readonly positionals?: readonly PositionalSpec[];
  readonly subcommands?: readonly CommandSpec[];
  /** EN: Runs but is not listed in the help (a removed form that answers with guidance). RU: Выполняется, но не выводится в справке (удаленная форма, отвечающая подсказкой). */
  readonly hidden?: boolean;
  readonly run?: (
    context: CommandContext,
  ) => CommandOutcome | undefined | Promise<CommandOutcome | undefined>;
}

export interface CliSpec {
  readonly name: string;
  readonly summary: string;
  readonly version?: string;
  /** EN: Value of `schema` in the `--json` result. RU: Значение `schema` в JSON-результате `--json`. */
  readonly resultSchema?: string;
  readonly commands: readonly CommandSpec[];
}

const GLOBAL_OPTIONS: Readonly<Record<string, OptionSpec>> = {
  json: {
    type: "boolean",
    description: "Print a JSON result object on stdout",
  },
  "log-level": {
    type: "string",
    description: "Log level on stderr (default warn)",
    valueName: "level",
    choices: ["debug", "info", "warn", "error"],
  },
  help: { type: "boolean", short: "h", description: "Show help" },
};

function defaultIo(): CliIo {
  return {
    stdout: (text) => {
      process.stdout.write(text);
    },
    stderr: (text) => {
      process.stderr.write(text);
    },
    env: process.env,
    cwd: process.cwd(),
  };
}

function resolve(
  spec: CliSpec,
  argv: readonly string[],
): { path: CommandSpec[]; rest: string[] } {
  const path: CommandSpec[] = [];
  let candidates: readonly CommandSpec[] = spec.commands;
  let index = 0;
  while (index < argv.length) {
    const token = argv[index] ?? "";
    const match = token.startsWith("-")
      ? undefined
      : candidates.find((command) => command.name === token);
    if (match === undefined) {
      break;
    }
    path.push(match);
    candidates = match.subcommands ?? [];
    index += 1;
  }
  return { path, rest: argv.slice(index) };
}

function valueLabel(option: OptionSpec): string {
  return `<${option.valueName ?? option.choices?.join("|") ?? "value"}>`;
}

/**
 * EN: Help text for the command at `commandPath` (empty path: top level).
 * RU: Текст справки для команды по пути `commandPath` (пустой путь - верхний уровень).
 */
export function renderHelp(
  spec: CliSpec,
  commandPath: readonly string[] = [],
): string {
  const nodes: CommandSpec[] = [];
  let candidates: readonly CommandSpec[] = spec.commands;
  for (const name of commandPath) {
    const node = candidates.find((command) => command.name === name);
    if (node === undefined) {
      break;
    }
    nodes.push(node);
    candidates = node.subcommands ?? [];
  }
  const current = nodes.at(-1);
  const subcommands = (
    current === undefined ? spec.commands : (current.subcommands ?? [])
  ).filter((command) => command.hidden !== true);
  const words = [spec.name, ...nodes.map((node) => node.name)];
  const positionals = (current?.positionals ?? []).map((item) => {
    const label = `${item.name}${item.variadic === true ? "..." : ""}`;
    return item.required === true ? `<${label}>` : `[${label}]`;
  });
  const usage = [...words];
  if (subcommands.length > 0) {
    usage.push(current?.run === undefined ? "<command>" : "[command]");
  }
  usage.push(...positionals, "[options]");
  const lines = [
    `Usage: ${usage.join(" ")}`,
    "",
    current?.summary ?? spec.summary,
  ];
  const table = (rows: readonly (readonly [string, string])[]): string[] => {
    const width = Math.max(...rows.map(([left]) => left.length));
    return rows.map(([left, right]) => `  ${left.padEnd(width)}  ${right}`);
  };
  if (subcommands.length > 0) {
    lines.push(
      "",
      "Commands:",
      ...table(
        subcommands.map((command) => [command.name, command.summary] as const),
      ),
    );
  }
  const optionRow = (
    name: string,
    option: OptionSpec,
  ): readonly [string, string] => [
    `${option.short === undefined ? "" : `-${option.short}, `}--${name}${option.type === "string" ? ` ${valueLabel(option)}` : ""}`,
    `${option.description}${option.required === true ? " (required)" : ""}${option.multiple === true ? " (repeatable)" : ""}`,
  ];
  const own = Object.entries(current?.options ?? {}).filter(
    ([, option]) => option.hidden !== true,
  );
  if (own.length > 0) {
    lines.push(
      "",
      "Options:",
      ...table(own.map(([name, option]) => optionRow(name, option))),
    );
  }
  const globals = Object.entries(GLOBAL_OPTIONS);
  if (spec.version !== undefined) {
    globals.push([
      "version",
      { type: "boolean", description: "Print the version" },
    ]);
  }
  lines.push(
    "",
    "Global options:",
    ...table(globals.map(([name, option]) => optionRow(name, option))),
  );
  return `${lines.join("\n")}\n`;
}

function toParseArgsOptions(
  options: Readonly<Record<string, OptionSpec>>,
): Record<
  string,
  { type: "boolean" | "string"; short?: string; multiple?: boolean }
> {
  const result: Record<
    string,
    { type: "boolean" | "string"; short?: string; multiple?: boolean }
  > = {};
  for (const [name, option] of Object.entries(options)) {
    result[name] = {
      type: option.type,
      ...(option.short === undefined ? {} : { short: option.short }),
      ...(option.multiple === true ? { multiple: true } : {}),
    };
  }
  return result;
}

function makeContext(
  path: readonly CommandSpec[],
  positionals: readonly string[],
  values: Readonly<Record<string, unknown>>,
  json: boolean,
  logger: Logger,
  io: CliIo,
): CommandContext {
  const getStrings = (name: string): string[] => {
    const value = values[name];
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === "string");
    }
    return typeof value === "string" ? [value] : [];
  };
  const getString = (name: string): string | undefined => {
    const value = values[name];
    return Array.isArray(value)
      ? getStrings(name).at(-1)
      : typeof value === "string"
        ? value
        : undefined;
  };
  return {
    command: path.map((node) => node.name),
    positionals,
    json,
    logger,
    cwd: io.cwd,
    env: io.env,
    getString,
    getStrings,
    getFlag: (name) => values[name] === true,
    requireString: (name) => {
      const value = getString(name);
      if (value === undefined) {
        throw new UsageError(`missing required option --${name}`);
      }
      return value;
    },
  };
}

function validate(
  command: CommandSpec,
  positionals: readonly string[],
  values: Readonly<Record<string, unknown>>,
): void {
  for (const [name, option] of Object.entries(command.options ?? {})) {
    const value = values[name];
    if (
      option.required === true &&
      (value === undefined || (Array.isArray(value) && value.length === 0))
    ) {
      throw new UsageError(`missing required option --${name}`);
    }
    if (option.choices !== undefined) {
      for (const item of Array.isArray(value) ? value : [value]) {
        if (typeof item === "string" && !option.choices.includes(item)) {
          throw new UsageError(
            `invalid value "${item}" for --${name}; expected one of ${option.choices.join(", ")}`,
          );
        }
      }
    }
  }
  const specs = command.positionals ?? [];
  specs.forEach((item, index) => {
    if (item.required === true && positionals[index] === undefined) {
      throw new UsageError(`missing required argument <${item.name}>`);
    }
  });
  const last = specs.at(-1);
  if (last?.variadic !== true && positionals.length > specs.length) {
    throw new UsageError(
      `unexpected argument "${positionals[specs.length] ?? ""}"`,
    );
  }
}

/**
 * EN: Runs a command line and returns the exit code. Never throws.
 * RU: Выполняет командную строку и возвращает код завершения. Исключений не бросает.
 */
export async function runCli(
  spec: CliSpec,
  argv: readonly string[],
  io: CliIo = defaultIo(),
): Promise<number> {
  const json = argv.includes("--json");
  const { path, rest } = resolve(spec, argv);
  const commandName = path.map((node) => node.name).join(" ");
  const names = path.map((node) => node.name);
  let logger: Logger = createLogger({ write: io.stderr });

  const emitJson = (exitCode: number, extra: Record<string, unknown>): void => {
    io.stdout(
      `${JSON.stringify({
        ...(spec.resultSchema === undefined
          ? {}
          : { schema: spec.resultSchema }),
        command: commandName,
        ok: exitCode === 0,
        exit_code: exitCode,
        ...extra,
      })}\n`,
    );
  };
  const fail = (error: unknown): number => {
    const exitCode = exitCodeOf(error);
    const code = error instanceof AidlcError ? error.code : "internal";
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof UsageError) {
      io.stderr(`error: ${message}\n\n${renderHelp(spec, names)}`);
    } else if (error instanceof AidlcError) {
      io.stderr(`error: ${message}\n`);
    } else {
      io.stderr(`internal error: ${message}\n`);
      logger.debug(error instanceof Error ? (error.stack ?? message) : message);
    }
    if (json) {
      emitJson(exitCode, { error: { code, message } });
    }
    return exitCode;
  };

  try {
    const current = path.at(-1);
    const wantsHelp = rest.includes("--help") || rest.includes("-h");
    if (wantsHelp) {
      io.stdout(renderHelp(spec, names));
      return EXIT_OK;
    }
    if (
      current === undefined &&
      spec.version !== undefined &&
      rest[0] === "--version"
    ) {
      io.stdout(`${spec.version}\n`);
      return EXIT_OK;
    }
    if (current === undefined) {
      const first = rest[0];
      throw new UsageError(
        first === undefined || first.startsWith("-")
          ? "a command is required"
          : `unknown command "${first}"`,
      );
    }
    const hasSubcommands = (current.subcommands ?? []).length > 0;
    if (current.run === undefined) {
      const first = rest[0];
      throw new UsageError(
        hasSubcommands && first !== undefined && !first.startsWith("-")
          ? `unknown command "${first}"`
          : `a sub-command is required: ${(current.subcommands ?? [])
              .filter((node) => node.hidden !== true)
              .map((node) => node.name)
              .join(", ")}`,
      );
    }
    const optionSpecs = { ...GLOBAL_OPTIONS, ...(current.options ?? {}) };
    let parsed: ReturnType<typeof parseArgs>;
    try {
      parsed = parseArgs({
        args: rest,
        options: toParseArgsOptions(optionSpecs),
        allowPositionals: true,
        strict: true,
      });
    } catch (error) {
      throw new UsageError(
        (error as Error).message.split(". ")[0] ?? "invalid arguments",
        { cause: error },
      );
    }
    const values = parsed.values as Record<string, unknown>;
    logger = createLogger({
      level: resolveLogLevel(
        typeof values["log-level"] === "string"
          ? values["log-level"]
          : undefined,
        io.env,
      ),
      write: io.stderr,
    });
    validate(current, parsed.positionals, values);
    const outcome = await current.run(
      makeContext(path, parsed.positionals, values, json, logger, io),
    );
    const exitCode = outcome?.exitCode ?? EXIT_OK;
    if (json) {
      const reserved = new Set(["ok", "exit_code", "schema", "command"]);
      const result = Object.fromEntries(
        Object.entries(outcome?.result ?? {}).filter(
          ([key]) => !reserved.has(key),
        ),
      );
      emitJson(exitCode, result);
    } else if (outcome?.text !== undefined) {
      io.stdout(
        outcome.text.endsWith("\n") ? outcome.text : `${outcome.text}\n`,
      );
    }
    return exitCode;
  } catch (error) {
    return fail(error);
  }
}

/**
 * EN: Entry point helper: runs the command line of the current process and sets `process.exitCode`.
 * RU: Вспомогательная функция точки входа: выполняет командную строку процесса и задает `process.exitCode`.
 */
export async function runMain(
  spec: CliSpec,
  argv: readonly string[] = process.argv.slice(2),
): Promise<void> {
  process.exitCode = await runCli(spec, argv);
}
