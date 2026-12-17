// EN: Typed errors of the scheduler of `aidlc-run`: refusal (exit 3), configuration or corrupted state (exit 5), and the
// EN: sentinel of bodies that are not written yet.
// RU: Типизированные ошибки планировщика `aidlc-run`: отказ (код 3), конфигурация или поврежденное состояние (код 5) и
// RU: сигнальная ошибка еще не написанных тел функций.
import {
  AidlcError,
  type AidlcErrorOptions,
  type LockTimeoutError,
} from "../../shared/errors.js";

/** EN: Exit code of a refusal. RU: Код завершения отказа. */
export const EXIT_REFUSED = 3;
/** EN: Exit code of an invalid configuration or a corrupted state file. RU: Код завершения неверной конфигурации или поврежденного файла состояния. */
export const EXIT_CONFIG = 5;

/**
 * EN: Raised by a body that is not implemented yet.
 * RU: Бросается телом функции, которое еще не реализовано.
 */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`not implemented: ${what}`);
    this.name = "NotImplementedError";
  }
}

/**
 * EN: The request is well formed but the bolts, the loop state or a rule forbid it; exit code 3.
 * RU: Запрос корректен, но болты, состояние цикла или правило его запрещают; код завершения 3.
 */
export class RefusalError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("refused", message, { exitCode: EXIT_REFUSED, ...options });
  }
}

/**
 * EN: `memory-bank/execution.yaml` or `run-state.json` is invalid; the message names the file and the key; exit code 5.
 * RU: `memory-bank/execution.yaml` или `run-state.json` неверен; сообщение называет файл и ключ; код завершения 5.
 */
export class ConfigError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("config", message, { exitCode: EXIT_CONFIG, ...options });
  }
}

/**
 * EN: A lock of the runner stayed held for longer than its timeout; the message names the class `lock timeout`, the
 * EN: lock (`what`), its directory and the holder; exit code 1. The original `LockTimeoutError` is the cause.
 * RU: Блокировка исполнителя оставалась занятой дольше тайм-аута; сообщение называет класс `lock timeout`, блокировку
 * RU: (`what`), ее каталог и владельца; код завершения 1. Исходная `LockTimeoutError` - причина.
 */
export class NamedLockTimeoutError extends AidlcError {
  readonly lockDir: string;

  constructor(what: string, lockDir: string, cause: LockTimeoutError) {
    super(
      "lock-timeout",
      `lock timeout: ${what} ${lockDir} is held${cause.holder === undefined ? "" : ` by pid ${String(cause.holder.pid)}`}; gave up after ${String(cause.timeoutMs)} ms, retry when the other writer is done`,
      { cause },
    );
    this.lockDir = lockDir;
  }
}
