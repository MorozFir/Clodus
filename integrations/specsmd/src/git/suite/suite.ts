// EN: Runner of the project suite: the configured argument arrays run in order in one directory, without a shell, under
// EN: the shared test-run lock, each with the command timeout of `memory-bank/verification.yaml`.
// RU: Запуск набора проверок проекта: настроенные массивы аргументов выполняются по порядку в одном каталоге, без shell,
// RU: под общей блокировкой тестовых запусков, каждый с таймаутом команд из `memory-bank/verification.yaml`.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import {
  COMMAND_TIMEOUT_ENV,
  DEFAULT_COMMAND_TIMEOUT_MS,
} from "../../gate/tests/command-timeout.js";
import { withGateTestRun } from "../../gate/tests/test-run-limits.js";
import {
  AidlcError,
  ExecError,
  ExecTimeoutError,
} from "../../shared/errors.js";
import { exec, type ExecResult } from "../../shared/exec.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";

/**
 * EN: One command of the suite: program and arguments.
 * RU: Одна команда набора: программа и аргументы.
 */
export type SuiteCommand = readonly string[];

/**
 * EN: Options of `runSuite`.
 * RU: Параметры `runSuite`.
 */
export interface RunSuiteOptions {
  /** EN: Directory every command runs in; a git work tree. RU: Каталог, в котором выполняется каждая команда; рабочее дерево git. */
  readonly cwd: string;
  readonly commands: readonly SuiteCommand[];
  /**
   * EN: Environment of the commands; its `AIDLC_GATE_COMMAND_TIMEOUT_MS` overrides `timeouts.command_ms` of
   * EN: `<cwd>/memory-bank/verification.yaml`.
   * RU: Окружение команд; его `AIDLC_GATE_COMMAND_TIMEOUT_MS` переопределяет `timeouts.command_ms` из
   * RU: `<cwd>/memory-bank/verification.yaml`.
   */
  readonly env: Readonly<Record<string, string | undefined>>;
}

/**
 * EN: Outcome of one suite run; a run stops at the first failing command (non-zero exit, start failure or timeout).
 * RU: Итог одного запуска набора; запуск останавливается на первой упавшей команде (ненулевой код, сбой запуска или
 * RU: таймаут).
 */
export interface SuiteRun {
  readonly status: "passed" | "failed";
  readonly commands: readonly SuiteCommand[];
  /** EN: Time the commands ran, without the wait for the lock. RU: Время выполнения команд без ожидания блокировки. */
  readonly duration_ms: number;
  readonly failed_command?: SuiteCommand;
  /**
   * EN: Why `failed_command` failed (exit status, signal, timeout or start error) and the last lines of its output.
   * RU: Почему упала `failed_command` (код завершения, сигнал, таймаут или ошибка запуска) и последние строки ее вывода.
   */
  readonly failure?: string;
}

/**
 * EN: Invalid command timeout of the suite (`AIDLC_GATE_COMMAND_TIMEOUT_MS` or `timeouts.command_ms`); exit code 7.
 * RU: Неверный таймаут команд набора (`AIDLC_GATE_COMMAND_TIMEOUT_MS` или `timeouts.command_ms`); код завершения 7.
 */
export class SuiteConfigError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("suite-config", message, { exitCode: GIT_EXIT.CONFIG, ...options });
  }
}

// EN: Number of output lines of a failed command kept in `failure`.
// RU: Число строк вывода упавшей команды, сохраняемых в `failure`.
const OUTPUT_TAIL_LINES = 20;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positiveInteger(value: unknown, name: string): number {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return value;
  }
  throw new SuiteConfigError(
    `${name} must be a positive integer of milliseconds, got ${JSON.stringify(value)}`,
  );
}

// EN: `timeouts.command_ms` of `<cwd>/memory-bank/verification.yaml`; `undefined` when the file or the key is absent.
// RU: `timeouts.command_ms` из `<cwd>/memory-bank/verification.yaml`; `undefined`, если нет файла или ключа.
async function projectTimeout(cwd: string): Promise<number | undefined> {
  const path = join(cwd, "memory-bank", "verification.yaml");
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw new SuiteConfigError(`read ${path}: ${(error as Error).message}`, {
      cause: error,
    });
  }
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch (error) {
    throw new SuiteConfigError(
      `${path}: cannot parse YAML: ${(error as Error).message}`,
      { cause: error },
    );
  }
  if (!isRecord(raw) || raw["timeouts"] === undefined) {
    return undefined;
  }
  const timeouts = raw["timeouts"];
  if (!isRecord(timeouts)) {
    throw new SuiteConfigError(`${path}: timeouts must be a mapping`);
  }
  const value = timeouts["command_ms"];
  return value === undefined
    ? undefined
    : positiveInteger(value, `${path}: timeouts.command_ms`);
}

/**
 * EN: Timeout of every suite command in milliseconds, with the precedence of the gate command steps: the variable
 * EN: `AIDLC_GATE_COMMAND_TIMEOUT_MS` of the effective environment (the process environment with `env` applied, an
 * EN: empty value counts as unset), then `timeouts.command_ms` of `<cwd>/memory-bank/verification.yaml`, then the
 * EN: default of the gate. A suite has no bolt, so the bolt override does not apply.
 * RU: Таймаут каждой команды набора в миллисекундах с приоритетом командных шагов ворот: переменная
 * RU: `AIDLC_GATE_COMMAND_TIMEOUT_MS` действующего окружения (окружение процесса с примененным `env`, пустое значение
 * RU: считается незаданным), затем `timeouts.command_ms` из `<cwd>/memory-bank/verification.yaml`, затем значение ворот
 * RU: по умолчанию. У набора нет болта, поэтому переопределение болта не применяется.
 */
export async function suiteCommandTimeout(
  cwd: string,
  env: Readonly<Record<string, string | undefined>>,
): Promise<number> {
  const text = Object.hasOwn(env, COMMAND_TIMEOUT_ENV)
    ? env[COMMAND_TIMEOUT_ENV]
    : process.env[COMMAND_TIMEOUT_ENV];
  if (text !== undefined && text !== "") {
    return positiveInteger(
      /^[0-9]+$/.test(text) ? Number(text) : text,
      COMMAND_TIMEOUT_ENV,
    );
  }
  return (await projectTimeout(cwd)) ?? DEFAULT_COMMAND_TIMEOUT_MS;
}

// EN: The last lines of the output of a command: standard error when it has text, otherwise standard output.
// RU: Последние строки вывода команды: стандартный поток ошибок, если в нем есть текст, иначе стандартный вывод.
function outputTail(stdout: string, stderr: string): string {
  const text = stderr.trim() !== "" ? stderr : stdout;
  const lines = text.trimEnd().split("\n");
  return lines.slice(-OUTPUT_TAIL_LINES).join("\n");
}

function withOutput(reason: string, stdout: string, stderr: string): string {
  const tail = outputTail(stdout, stderr);
  return tail === "" ? reason : `${reason}; last output:\n${tail}`;
}

// EN: The failure text of a finished command, or `undefined` when it exited with 0.
// RU: Текст ошибки завершившейся команды либо `undefined`, если она завершилась с кодом 0.
function exitFailure(result: ExecResult): string | undefined {
  if (result.status === 0) {
    return undefined;
  }
  const reason =
    result.status === null
      ? `was stopped by signal ${result.signal ?? "unknown"}`
      : `exited with status ${String(result.status)}`;
  return withOutput(reason, result.stdout, result.stderr);
}

// EN: Runs one command; resolves to the failure text, or `undefined` when it passed. A timeout (the process group is
// EN: killed), a start failure and an output overflow are failures; other errors are thrown.
// RU: Выполняет одну команду; возвращает текст ошибки либо `undefined`, если она прошла. Таймаут (группа процессов
// RU: завершается), сбой запуска и переполнение вывода - ошибки команды; прочие ошибки выбрасываются.
async function runCommand(
  command: SuiteCommand,
  cwd: string,
  env: Readonly<Record<string, string | undefined>>,
  timeoutMs: number,
): Promise<string | undefined> {
  try {
    return exitFailure(await exec(command, { cwd, env, timeoutMs }));
  } catch (error) {
    if (error instanceof ExecTimeoutError) {
      return withOutput(
        `exceeded the command timeout of ${String(timeoutMs)} ms and was stopped`,
        error.stdout,
        error.stderr,
      );
    }
    if (error instanceof ExecError) {
      return error.message;
    }
    throw error;
  }
}

/**
 * EN: Runs the suite under the test-run lock of the common git directory of `cwd`.
 * RU: Выполняет набор под блокировкой тестовых запусков общего каталога git для `cwd`.
 */
export async function runSuite(options: RunSuiteOptions): Promise<SuiteRun> {
  const timeoutMs = await suiteCommandTimeout(options.cwd, options.env);
  const locked = await withGateTestRun(
    options.cwd,
    async (slotEnv): Promise<SuiteRun> => {
      const env = { ...options.env, ...slotEnv };
      const started = Date.now();
      for (const command of options.commands) {
        const failure = await runCommand(command, options.cwd, env, timeoutMs);
        if (failure !== undefined) {
          return {
            status: "failed",
            commands: options.commands,
            duration_ms: Date.now() - started,
            failed_command: command,
            failure,
          };
        }
      }
      return {
        status: "passed",
        commands: options.commands,
        duration_ms: Date.now() - started,
      };
    },
  );
  return locked.value;
}
