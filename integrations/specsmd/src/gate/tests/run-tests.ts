// EN: Runs a profile test command and reads its machine report.
// RU: Запускает команду тестов профиля и читает ее машинный отчет.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { ConfigError, expandCommand } from "./config.js";
import { parseGoTestJson } from "./parse-go-test-json.js";
import { parseVitestJson } from "./parse-vitest-json.js";
import { gateChildEnv } from "./run-step.js";
import type { ParsedTestReport } from "./test-report.js";
import {
  loadRunLimits,
  withGateTestRun,
  withWorkers,
  type RunLimits,
} from "./test-run-limits.js";
import type { Command, EffectiveConfig } from "./types.js";

export interface TestRun {
  readonly argv: readonly string[];
  readonly exitStatus: number | null;
  readonly timedOut: boolean;
  /** EN: `null` when no readable report exists. RU: `null`, если читаемого отчета нет. */
  readonly report: ParsedTestReport | null;
  readonly problem: string | null;
}

export interface TestRunOptions {
  readonly cwd: string;
  readonly config: EffectiveConfig;
  readonly command: Command;
  readonly regex?: string;
  readonly packages?: readonly string[];
  readonly timeoutMs?: number;
}

/**
 * EN: Runs the command without a shell. A command containing `{out}` is read from that file, otherwise from stdout.
 * EN: A command that cannot start is a configuration error (exit 5); a timeout or an unreadable report is a result.
 * RU: Запускает команду без оболочки. Команда с `{out}` читается из этого файла, иначе из stdout.
 * RU: Команда, которую не удалось запустить, - ошибка конфигурации (код 5); тайм-аут или нечитаемый отчет - результат.
 * EN: The run takes a slot of the shared test-run lock and a vitest command carries `--maxWorkers` of `execution.yaml`.
 * EN: The command runs without the worker and client session variables of the gate process (`gateChildEnv`).
 * RU: Запуск занимает слот общей блокировки тестовых запусков, а команда vitest получает `--maxWorkers` из
 * RU: `execution.yaml`. Команда выполняется без переменных рабочего и сеанса клиента процесса ворот (`gateChildEnv`).
 */
export async function runTestCommand(
  options: TestRunOptions,
): Promise<TestRun> {
  const limits = await loadRunLimits(options.cwd);
  const { value } = await withGateTestRun(options.cwd, (env) =>
    runUnlocked(options, limits, env),
  );
  return value;
}

async function runUnlocked(
  options: TestRunOptions,
  limits: RunLimits,
  env: Readonly<Record<string, string>>,
): Promise<TestRun> {
  const dir = await mkdtemp(join(tmpdir(), "aidlc-gate-"));
  try {
    const out = join(dir, "report.json");
    const argv = withWorkers(
      expandCommand(options.command, {
        out,
        dir,
        ...(options.regex === undefined ? {} : { regex: options.regex }),
        ...(options.packages === undefined
          ? {}
          : { packages: options.packages }),
      }),
      limits,
    );
    const readsFile = options.command.some((argument) =>
      argument.includes("{out}"),
    );
    let result;
    try {
      result = await exec(argv, {
        cwd: options.cwd,
        env: gateChildEnv(env),
        ...(options.timeoutMs === undefined
          ? {}
          : { timeoutMs: options.timeoutMs }),
      });
    } catch (error) {
      if (error instanceof ExecTimeoutError) {
        return {
          argv,
          exitStatus: null,
          timedOut: true,
          report: null,
          problem: error.message,
        };
      }
      if (error instanceof ExecError && error.spawnErrorCode !== undefined) {
        throw new ConfigError(
          `test command cannot start: ${argv[0] ?? ""} (${error.message})`,
          {
            cause: error,
          },
        );
      }
      return {
        argv,
        exitStatus: null,
        timedOut: false,
        report: null,
        problem: (error as Error).message,
      };
    }
    let text: string;
    try {
      text = readsFile ? await readFile(out, "utf8") : result.stdout;
    } catch {
      // EN: The tool left no report file. RU: Средство не оставило файл отчета.
      text = "";
    }
    try {
      const report =
        options.config.profile_config.report_format === "go-test-json"
          ? parseGoTestJson(text)
          : parseVitestJson(text, options.cwd);
      if (report.tests.length === 0 && report.scopes.length === 0) {
        return {
          argv,
          exitStatus: result.status,
          timedOut: false,
          report: null,
          problem: `test command produced no readable report (exit status ${String(result.status)})`,
        };
      }
      return {
        argv,
        exitStatus: result.status,
        timedOut: false,
        report,
        problem: null,
      };
    } catch {
      return {
        argv,
        exitStatus: result.status,
        timedOut: false,
        report: null,
        problem: `test command produced no readable report (exit status ${String(result.status)})`,
      };
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
