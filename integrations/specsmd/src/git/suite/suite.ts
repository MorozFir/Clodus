// EN: Runner of the project suite: the configured argument arrays run in order in one directory, without a shell, under
// EN: the shared test-run lock, each with the command timeout of `memory-bank/verification.yaml`.
// RU: Запуск набора проверок проекта: настроенные массивы аргументов выполняются по порядку в одном каталоге, без shell,
// RU: под общей блокировкой тестовых запусков, каждый с таймаутом команд из `memory-bank/verification.yaml`.
import { NotImplementedError } from "./results.js";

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
  readonly duration_ms: number;
  readonly failed_command?: SuiteCommand;
}

/**
 * EN: Runs the suite under the test-run lock of the common git directory of `cwd`.
 * RU: Выполняет набор под блокировкой тестовых запусков общего каталога git для `cwd`.
 */
export function runSuite(options: RunSuiteOptions): Promise<SuiteRun> {
  void options;
  return Promise.reject(new NotImplementedError("runSuite"));
}
