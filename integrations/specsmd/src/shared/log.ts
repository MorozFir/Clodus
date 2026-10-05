import { UsageError } from "./errors.js";

// EN: Minimal stderr logger; stdout is reserved for command results.
// RU: Минимальный логгер в stderr; stdout зарезервирован для результатов команд.

export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const DEFAULT_LOG_LEVEL: LogLevel = "warn";

export type LogAttributes = Readonly<
  Record<string, string | number | boolean | undefined>
>;

export interface Logger {
  readonly level: LogLevel;
  debug(message: string, attributes?: LogAttributes): void;
  info(message: string, attributes?: LogAttributes): void;
  warn(message: string, attributes?: LogAttributes): void;
  error(message: string, attributes?: LogAttributes): void;
}

export interface LoggerOptions {
  readonly level?: LogLevel;
  readonly write?: (line: string) => void;
}

/**
 * EN: Validates a level name.
 * RU: Проверяет имя уровня.
 */
export function parseLogLevel(value: string): LogLevel {
  const level = LOG_LEVELS.find((candidate) => candidate === value);
  if (level === undefined) {
    throw new UsageError(
      `invalid log level "${value}"; expected one of ${LOG_LEVELS.join(", ")}`,
    );
  }
  return level;
}

/**
 * EN: Level from `--log-level`, then `AIDLC_LOG_LEVEL`, then `warn`.
 * RU: Уровень из `--log-level`, затем из `AIDLC_LOG_LEVEL`, затем `warn`.
 */
export function resolveLogLevel(
  cliValue: string | undefined,
  env: Readonly<Record<string, string | undefined>>,
): LogLevel {
  if (cliValue !== undefined) {
    return parseLogLevel(cliValue);
  }
  const fromEnv = env.AIDLC_LOG_LEVEL;
  return fromEnv === undefined || fromEnv === ""
    ? DEFAULT_LOG_LEVEL
    : parseLogLevel(fromEnv);
}

function formatValue(value: string | number | boolean): string {
  const text = String(value);
  return /[\s"=]/.test(text) || text === "" ? JSON.stringify(text) : text;
}

/**
 * EN: Creates a logger that writes `level: message key=value` lines to stderr.
 * RU: Создает логгер, пишущий в stderr строки `level: message key=value`.
 */
export function createLogger(options: LoggerOptions = {}): Logger {
  const level = options.level ?? DEFAULT_LOG_LEVEL;
  const threshold = LOG_LEVELS.indexOf(level);
  const write =
    options.write ??
    ((line: string): void => {
      process.stderr.write(line);
    });
  const emit = (
    target: LogLevel,
    message: string,
    attributes?: LogAttributes,
  ): void => {
    if (LOG_LEVELS.indexOf(target) < threshold) {
      return;
    }
    const pairs = Object.entries(attributes ?? {})
      .filter(
        (entry): entry is [string, string | number | boolean] =>
          entry[1] !== undefined,
      )
      .map(([key, value]) => `${key}=${formatValue(value)}`);
    write(`${[`${target}: ${message}`, ...pairs].join(" ")}\n`);
  };
  return {
    level,
    debug: (message, attributes) => {
      emit("debug", message, attributes);
    },
    info: (message, attributes) => {
      emit("info", message, attributes);
    },
    warn: (message, attributes) => {
      emit("warn", message, attributes);
    },
    error: (message, attributes) => {
      emit("error", message, attributes);
    },
  };
}
