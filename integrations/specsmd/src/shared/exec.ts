import { spawn } from "node:child_process";
import { ExecError, ExecTimeoutError } from "./errors.js";

// EN: Subprocess execution without a shell: argument arrays, timeout with process group kill, captured output.
// RU: Запуск подпроцессов без shell: массивы аргументов, тайм-аут с завершением группы процессов, перехват вывода.

export const DEFAULT_EXEC_TIMEOUT_MS = 120_000;
export const DEFAULT_MAX_BUFFER_BYTES = 64 * 1024 * 1024;

export interface ExecOptions {
  readonly cwd?: string;
  /** EN: Added to the current environment; `undefined` removes a variable. RU: Добавляется к текущему окружению; `undefined` удаляет переменную. */
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly timeoutMs?: number;
  readonly input?: string | Uint8Array;
  readonly maxBufferBytes?: number;
}

export interface ExecResult {
  readonly argv: readonly string[];
  readonly status: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly stdoutBytes: Buffer;
  readonly durationMs: number;
}

function killGroup(pid: number | undefined): void {
  if (pid === undefined) {
    return;
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // EN: The process is already gone. RU: Процесс уже завершен.
    }
  }
}

/**
 * EN: Runs a program. A non-zero status is a result; spawn failure, timeout and output overflow are typed errors.
 * RU: Запускает программу. Ненулевой статус - результат; сбой запуска, тайм-аут и переполнение вывода - типизированные ошибки.
 */
export function exec(
  argv: readonly string[],
  options: ExecOptions = {},
): Promise<ExecResult> {
  const [program, ...args] = argv;
  if (program === undefined || program === "") {
    return Promise.reject(new ExecError(argv, "empty command"));
  }
  const timeoutMs = options.timeoutMs ?? DEFAULT_EXEC_TIMEOUT_MS;
  const maxBuffer = options.maxBufferBytes ?? DEFAULT_MAX_BUFFER_BYTES;
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const [key, value] of Object.entries(options.env ?? {})) {
    if (value === undefined) {
      Reflect.deleteProperty(env, key);
    } else {
      env[key] = value;
    }
  }
  const started = process.hrtime.bigint();
  return new Promise<ExecResult>((resolve, reject) => {
    const child = spawn(program, args, {
      cwd: options.cwd,
      env,
      shell: false,
      detached: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let size = 0;
    let settled = false;
    const text = (chunks: Buffer[]): string =>
      Buffer.concat(chunks).toString("utf8");
    const finish = (action: () => void): void => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        action();
      }
    };
    const timer = setTimeout(() => {
      killGroup(child.pid);
      finish(() => {
        reject(
          new ExecTimeoutError(argv, timeoutMs, {
            stdout: text(stdout),
            stderr: text(stderr),
          }),
        );
      });
    }, timeoutMs);
    const collect =
      (chunks: Buffer[]) =>
      (chunk: Buffer): void => {
        size += chunk.length;
        if (size > maxBuffer) {
          killGroup(child.pid);
          finish(() => {
            reject(
              new ExecError(
                argv,
                `output exceeded ${String(maxBuffer)} bytes`,
                { code: "exec-output-limit" },
              ),
            );
          });
          return;
        }
        chunks.push(chunk);
      };
    child.stdout.on("data", collect(stdout));
    child.stderr.on("data", collect(stderr));
    child.stdin.on("error", () => {
      // EN: The program may exit before reading its input. RU: Программа может завершиться, не прочитав ввод.
    });
    child.on("error", (error: NodeJS.ErrnoException) => {
      finish(() => {
        reject(
          new ExecError(argv, `cannot start ${program}: ${error.message}`, {
            cause: error,
            ...(error.code === undefined ? {} : { spawnErrorCode: error.code }),
          }),
        );
      });
    });
    child.on("close", (status, signal) => {
      finish(() => {
        resolve({
          argv,
          status,
          signal,
          stdout: text(stdout),
          stderr: text(stderr),
          stdoutBytes: Buffer.concat(stdout),
          durationMs: Number(process.hrtime.bigint() - started) / 1e6,
        });
      });
    });
    child.stdin.end(
      options.input === undefined ? undefined : Buffer.from(options.input),
    );
  });
}

/**
 * EN: Like `exec`, but a non-zero status throws `ExecError` carrying the output.
 * RU: Как `exec`, но ненулевой статус бросает `ExecError` с выводом.
 */
export async function execOk(
  argv: readonly string[],
  options: ExecOptions = {},
): Promise<ExecResult> {
  const result = await exec(argv, options);
  if (result.status !== 0) {
    throw new ExecError(
      argv,
      `command failed (${String(result.status ?? result.signal)}): ${argv.join(" ")}`,
      {
        status: result.status,
        stdout: result.stdout,
        stderr: result.stderr,
      },
    );
  }
  return result;
}
