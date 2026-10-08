import { EXIT_ERROR, EXIT_USAGE } from "./exit-codes.js";

// EN: Typed errors with a cause and an exit code mapping; try/catch is used only at boundaries.
// RU: Типизированные ошибки с причиной и кодом завершения; try/catch применяется только на границах.

export interface AidlcErrorOptions {
  readonly cause?: unknown;
  readonly exitCode?: number;
}

/**
 * EN: Base class: stable `code` string, process `exitCode` and optional `cause`.
 * RU: Базовый класс: стабильная строка `code`, код завершения `exitCode` и необязательная причина `cause`.
 */
export class AidlcError extends Error {
  readonly code: string;
  readonly exitCode: number;

  constructor(code: string, message: string, options: AidlcErrorOptions = {}) {
    super(
      message,
      options.cause === undefined ? undefined : { cause: options.cause },
    );
    this.name = new.target.name;
    this.code = code;
    this.exitCode = options.exitCode ?? EXIT_ERROR;
  }
}

/**
 * EN: Invalid command line; exit code 2.
 * RU: Неверная командная строка; код завершения 2.
 */
export class UsageError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("usage", message, { exitCode: EXIT_USAGE, ...options });
  }
}

export interface ExecErrorOptions extends AidlcErrorOptions {
  readonly spawnErrorCode?: string;
  readonly status?: number | null;
  readonly stdout?: string;
  readonly stderr?: string;
  readonly code?: string;
}

/**
 * EN: A subprocess could not be started, failed, or exceeded a limit.
 * RU: Подпроцесс не удалось запустить, он завершился ошибкой или превысил лимит.
 */
export class ExecError extends AidlcError {
  readonly argv: readonly string[];
  readonly spawnErrorCode: string | undefined;
  readonly status: number | null | undefined;
  readonly stdout: string;
  readonly stderr: string;

  constructor(
    argv: readonly string[],
    message: string,
    options: ExecErrorOptions = {},
  ) {
    super(options.code ?? "exec", message, options);
    this.argv = argv;
    this.spawnErrorCode = options.spawnErrorCode;
    this.status = options.status;
    this.stdout = options.stdout ?? "";
    this.stderr = options.stderr ?? "";
  }
}

/**
 * EN: A subprocess exceeded its timeout and its process group was killed.
 * RU: Подпроцесс превысил тайм-аут, его группа процессов завершена принудительно.
 */
export class ExecTimeoutError extends ExecError {
  readonly timeoutMs: number;

  constructor(
    argv: readonly string[],
    timeoutMs: number,
    output: { stdout?: string; stderr?: string } = {},
    options: AidlcErrorOptions = {},
  ) {
    super(
      argv,
      `command timed out after ${String(timeoutMs)} ms: ${argv.join(" ")}`,
      {
        ...options,
        code: "exec-timeout",
        ...(output.stdout === undefined ? {} : { stdout: output.stdout }),
        ...(output.stderr === undefined ? {} : { stderr: output.stderr }),
      },
    );
    this.timeoutMs = timeoutMs;
  }
}

/**
 * EN: A git invocation exited with a non-zero status.
 * RU: Вызов git завершился с ненулевым статусом.
 */
export class GitError extends AidlcError {
  readonly argv: readonly string[];
  readonly status: number | null;
  readonly stderr: string;

  constructor(
    argv: readonly string[],
    status: number | null,
    stderr: string,
    options: AidlcErrorOptions = {},
  ) {
    super(
      "git",
      `git failed (${String(status)}): ${argv.join(" ")}${stderr === "" ? "" : `: ${stderr.trim()}`}`,
      options,
    );
    this.argv = argv;
    this.status = status;
    this.stderr = stderr;
  }
}

/**
 * EN: The lock could not be created or released.
 * RU: Блокировку не удалось создать или снять.
 */
export class LockError extends AidlcError {
  constructor(
    message: string,
    options: AidlcErrorOptions & { code?: string } = {},
  ) {
    super(options.code ?? "lock", message, options);
  }
}

export interface LockHolder {
  readonly pid: number;
  readonly createdAt: string;
}

/**
 * EN: The lock stayed taken for longer than the timeout.
 * RU: Блокировка оставалась занятой дольше тайм-аута.
 */
export class LockTimeoutError extends LockError {
  readonly lockPath: string;
  readonly timeoutMs: number;
  readonly holder: LockHolder | undefined;

  constructor(
    lockPath: string,
    timeoutMs: number,
    holder?: LockHolder,
    options: AidlcErrorOptions = {},
  ) {
    super(
      `lock ${lockPath} is held${holder === undefined ? "" : ` by pid ${String(holder.pid)}`}; gave up after ${String(timeoutMs)} ms`,
      { ...options, code: "lock-timeout" },
    );
    this.lockPath = lockPath;
    this.timeoutMs = timeoutMs;
    this.holder = holder;
  }
}

export interface ParseErrorLocation {
  readonly file?: string;
  readonly line?: number;
}

/**
 * EN: Malformed or missing frontmatter, with file and line.
 * RU: Некорректный или отсутствующий frontmatter с указанием файла и строки.
 */
export class FrontmatterError extends AidlcError {
  readonly file: string | undefined;
  readonly line: number | undefined;

  constructor(
    message: string,
    location: ParseErrorLocation = {},
    options: AidlcErrorOptions = {},
  ) {
    const where =
      location.file === undefined
        ? ""
        : `${location.file}${location.line === undefined ? "" : `:${String(location.line)}`}: `;
    super("frontmatter", `${where}${message}`, options);
    this.file = location.file;
    this.line = location.line;
  }
}

/**
 * EN: The input is not valid UTF-8.
 * RU: Входные данные не являются корректным UTF-8.
 */
export class EncodingError extends AidlcError {
  readonly file: string | undefined;

  constructor(file?: string, options: AidlcErrorOptions = {}) {
    super(
      "encoding",
      `${file === undefined ? "input" : file} is not valid UTF-8`,
      options,
    );
    this.file = file;
  }
}

/**
 * EN: Invalid glob pattern.
 * RU: Некорректный glob-шаблон.
 */
export class GlobSyntaxError extends AidlcError {
  readonly pattern: string;

  constructor(
    pattern: string,
    reason: string,
    options: AidlcErrorOptions = {},
  ) {
    super("glob-syntax", `invalid glob "${pattern}": ${reason}`, options);
    this.pattern = pattern;
  }
}

/**
 * EN: Exit code of any error; unknown errors map to 1.
 * RU: Код завершения для любой ошибки; неизвестные ошибки дают 1.
 */
export function exitCodeOf(error: unknown): number {
  return error instanceof AidlcError ? error.exitCode : EXIT_ERROR;
}

/**
 * EN: One-line message including the cause chain.
 * RU: Однострочное сообщение с цепочкой причин.
 */
export function formatError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const parts = [error.message];
  let cause: unknown = error.cause;
  while (cause !== undefined) {
    parts.push(
      cause instanceof Error
        ? cause.message
        : typeof cause === "string"
          ? cause
          : JSON.stringify(cause),
    );
    cause = cause instanceof Error ? cause.cause : undefined;
  }
  return parts.join(": ");
}
