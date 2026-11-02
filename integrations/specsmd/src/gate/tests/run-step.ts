// EN: Runs one profile command (build, lint, coverage, mutation ...) and optionally reads its output file.
// RU: Запускает одну команду профиля (сборка, линтер, покрытие, мутации ...) и при необходимости читает ее файл вывода.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { ConfigError, expandCommand } from "./config.js";
import type { Command } from "./types.js";

export interface StepRun {
  readonly exitStatus: number | null;
  readonly timedOut: boolean;
  /** EN: Last lines of the combined output. RU: Последние строки объединенного вывода. */
  readonly outputTail: string;
  /**
   * EN: The combined output (stderr, then stdout), bounded to its last `MAX_OUTPUT_CHARS` characters.
   * RU: Объединенный вывод (stderr, затем stdout), ограниченный последними `MAX_OUTPUT_CHARS` символами.
   */
  readonly output: string;
  /** EN: Content of `{out}` or of `{dir}/lcov.info`; `null` when absent. RU: Содержимое `{out}` или `{dir}/lcov.info`; `null`, если файла нет. */
  readonly content: string | null;
}

export interface StepOptions {
  readonly cwd: string;
  readonly command: Command;
  readonly read?: "out" | "lcov";
  readonly timeoutMs?: number;
  readonly env?: Readonly<Record<string, string>>;
}

// EN: Bound of the full output kept for parsing (1 MiB of characters; the end of the output is kept).
// RU: Предел полного вывода, сохраняемого для разбора (1 MiB символов; сохраняется конец вывода).
export const MAX_OUTPUT_CHARS = 1024 * 1024;

function bounded(text: string): string {
  return text.length > MAX_OUTPUT_CHARS ? text.slice(-MAX_OUTPUT_CHARS) : text;
}

function tail(text: string): string {
  return text.trim().split("\n").slice(-20).join("\n").slice(-1000);
}

/**
 * EN: A command that cannot start is a configuration error (exit 5); a timeout is reported in the result.
 * RU: Команда, которую не удалось запустить, - ошибка конфигурации (код 5); тайм-аут сообщается в результате.
 */
export async function runStep(options: StepOptions): Promise<StepRun> {
  const dir = await mkdtemp(join(tmpdir(), "aidlc-step-"));
  try {
    const out = join(dir, "out");
    const argv = expandCommand(options.command, { out, dir });
    try {
      const result = await exec(argv, {
        cwd: options.cwd,
        ...(options.timeoutMs === undefined
          ? {}
          : { timeoutMs: options.timeoutMs }),
        ...(options.env === undefined ? {} : { env: options.env }),
      });
      let content: string | null = null;
      if (options.read !== undefined) {
        content = await readFile(
          options.read === "out" ? out : join(dir, "lcov.info"),
          "utf8",
        ).catch(() => null);
      }
      const combined = `${result.stderr}\n${result.stdout}`;
      return {
        exitStatus: result.status,
        timedOut: false,
        outputTail: tail(combined),
        output: bounded(combined),
        content,
      };
    } catch (error) {
      if (error instanceof ExecTimeoutError) {
        return {
          exitStatus: null,
          timedOut: true,
          outputTail: tail(error.stderr),
          output: bounded(`${error.stderr}\n${error.stdout}`),
          content: null,
        };
      }
      if (error instanceof ExecError && error.spawnErrorCode !== undefined) {
        throw new ConfigError(
          `command cannot start: ${argv[0] ?? ""} (${error.message})`,
          {
            cause: error,
          },
        );
      }
      const message = (error as Error).message;
      return {
        exitStatus: null,
        timedOut: false,
        outputTail: message,
        output: bounded(message),
        content: null,
      };
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
