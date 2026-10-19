// EN: Command line `aidlc-metrics`: commands `intent`, `range`, `report` and the in-process runner.
// RU: Командная строка `aidlc-metrics`: команды `intent`, `range`, `report` и запуск внутри процесса.
import type { CliIo } from "../../shared/cli.js";
import { NotImplementedError } from "../types.js";

// EN: Dependencies of a run; `now` is the clock of `generated_at`.
// RU: Зависимости запуска; `now` - часы для `generated_at`.
export interface MetricsCliOptions {
  readonly now?: () => Date;
}

/**
 * EN: Runs one command line with the given streams, environment and working directory; returns the exit code.
 * RU: Выполняет одну командную строку с заданными потоками, окружением и рабочим каталогом; возвращает код завершения.
 */
export function runMetricsCli(
  argv: readonly string[],
  io?: CliIo,
  options: MetricsCliOptions = {},
): Promise<number> {
  throw new NotImplementedError(
    `runMetricsCli ${argv.join(" ")} ${String(io?.cwd)} ${String(options.now)}`,
  );
}
