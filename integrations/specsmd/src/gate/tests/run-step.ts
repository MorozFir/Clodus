// EN: Runs one profile command (build, lint, coverage, mutation ...) and optionally reads its output file.
// RU: Запускает одну команду профиля (сборка, линтер, покрытие, мутации ...) и при необходимости читает ее файл вывода.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WORKER_MARKERS } from "../../hook/worker-markers.js";
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { ConfigError, expandCommand } from "./config.js";
import {
  loadRunLimits,
  withGateTestRun,
  withWorkers,
  type RunLimits,
} from "./test-run-limits.js";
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
  /**
   * EN: The step runs the test suite (lock and worker limit apply).
   * RU: Шаг запускает набор тестов (действуют блокировка и лимит воркеров).
   */
  readonly testRun?: boolean;
}

// EN: Bound of the full output kept for parsing (1 MiB of characters; the end of the output is kept).
// RU: Предел полного вывода, сохраняемого для разбора (1 MiB символов; сохраняется конец вывода).
export const MAX_OUTPUT_CHARS = 1024 * 1024;

// EN: Variables of the client session a worker terminal runs in: the exact names and the name prefixes.
// RU: Переменные сеанса клиента, в котором работает терминал рабочего: точные имена и префиксы имен.
const CLIENT_SESSION_NAMES: readonly string[] = ["CLAUDECODE"];
const CLIENT_SESSION_PREFIXES: readonly string[] = ["CLAUDE_CODE_"];

// EN: True for a variable a gate child never inherits: a worker marker or a variable of the client session.
// RU: True для переменной, которую дочерний процесс ворот никогда не наследует: маркер рабочего или переменная сеанса
// RU: клиента.
function isWorkerSessionVariable(name: string): boolean {
  return (
    (WORKER_MARKERS as readonly string[]).includes(name) ||
    CLIENT_SESSION_NAMES.includes(name) ||
    CLIENT_SESSION_PREFIXES.some((prefix) => name.startsWith(prefix))
  );
}

/**
 * EN: Environment changes of a process the gate starts (`exec` adds them to the gate environment): every worker marker
 * EN: (`AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT`) and every variable of the client session
 * EN: (`CLAUDECODE`, `CLAUDE_CODE_*`) present in the gate process is removed, so the tests see the same environment in a
 * EN: worker and in the coordinator; `passed` (variables the gate sets itself, the test-run slot marker) is kept and
 * EN: wins. `PATH`, `HOME` and every other variable stay inherited.
 * RU: Изменения окружения процесса, который запускают ворота (`exec` добавляет их к окружению ворот): каждый маркер
 * RU: рабочего (`AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT`) и каждая переменная сеанса клиента
 * RU: (`CLAUDECODE`, `CLAUDE_CODE_*`), присутствующие в процессе ворот, удаляются, поэтому тесты видят одинаковое
 * RU: окружение в рабочем и в координаторе; `passed` (переменные, которые ворота задают сами, маркер слота тестового
 * RU: запуска) сохраняется и имеет приоритет. `PATH`, `HOME` и прочие переменные по-прежнему наследуются.
 */
export function gateChildEnv(
  passed: Readonly<Record<string, string>> = {},
): Record<string, string | undefined> {
  const removed = Object.keys(process.env)
    .filter(isWorkerSessionVariable)
    .map((name) => [name, undefined] as const);
  return { ...Object.fromEntries(removed), ...passed };
}

function bounded(text: string): string {
  return text.length > MAX_OUTPUT_CHARS ? text.slice(-MAX_OUTPUT_CHARS) : text;
}

function tail(text: string): string {
  return text.trim().split("\n").slice(-20).join("\n").slice(-1000);
}

/**
 * EN: A command that cannot start is a configuration error (exit 5); a timeout is reported in the result. The command
 * EN: runs without the worker and client session variables of the gate process (`gateChildEnv`).
 * RU: Команда, которую не удалось запустить, - ошибка конфигурации (код 5); тайм-аут сообщается в результате. Команда
 * RU: выполняется без переменных рабочего и сеанса клиента процесса ворот (`gateChildEnv`).
 * EN: A step with `testRun` (the coverage step) runs the test suite: it takes a slot of the shared test-run lock and a
 * EN: vitest command carries `--maxWorkers` of `execution.yaml`.
 * RU: Шаг с `testRun` (шаг покрытия) запускает набор тестов: он занимает слот общей блокировки тестовых запусков, а
 * RU: команда vitest получает `--maxWorkers` из `execution.yaml`.
 */
export async function runStep(options: StepOptions): Promise<StepRun> {
  if (options.testRun !== true) {
    return runUnlocked(options, null, {});
  }
  const limits = await loadRunLimits(options.cwd);
  const { value } = await withGateTestRun(options.cwd, (env) =>
    runUnlocked(options, limits, env),
  );
  return value;
}

async function runUnlocked(
  options: StepOptions,
  limits: RunLimits | null,
  slotEnv: Readonly<Record<string, string>>,
): Promise<StepRun> {
  const dir = await mkdtemp(join(tmpdir(), "aidlc-step-"));
  try {
    const out = join(dir, "out");
    const expanded = expandCommand(options.command, { out, dir });
    const argv = limits === null ? expanded : withWorkers(expanded, limits);
    try {
      const result = await exec(argv, {
        cwd: options.cwd,
        ...(options.timeoutMs === undefined
          ? {}
          : { timeoutMs: options.timeoutMs }),
        env: gateChildEnv({ ...slotEnv, ...options.env }),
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
