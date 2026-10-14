// EN: Command line `aidlc-models`: command specification and the in-process runner.
// RU: Командная строка `aidlc-models`: описание команд и запуск внутри процесса.
import type { CliIo, CliSpec } from "../../shared/cli.js";

// EN: Sentinel of a stub body; the implementation replaces the stub.
// RU: Сигнальная ошибка тела-заглушки; реализация заменяет заглушку.
class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

export const modelsCliSpec: CliSpec = {
  name: "aidlc-models",
  summary: "Model selection for the AI-DLC stages",
  commands: [],
};

/**
 * EN: Runs one command line with the given streams, environment and working directory; returns the exit code.
 * RU: Выполняет одну командную строку с заданными потоками, окружением и рабочим каталогом; возвращает код завершения.
 */
export function runModelsCli(
  argv: readonly string[],
  io?: CliIo,
): Promise<number> {
  return Promise.reject(
    new NotImplementedError(
      `runModelsCli/${String(argv.length)}/${io === undefined ? "default" : "io"}`,
    ),
  );
}
