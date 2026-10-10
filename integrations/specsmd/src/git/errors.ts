import { AidlcError } from "../shared/errors.js";
import { GIT_EXIT } from "../shared/exit-codes.js";

// EN: Typed errors of `aidlc-git` shared by its modules.
// RU: Типизированные ошибки `aidlc-git`, общие для его модулей.

/**
 * EN: The request is well formed but the repository state or a rule forbids it; exit code 3.
 * RU: Запрос корректен, но состояние репозитория или правило его запрещают; код завершения 3.
 */
export class RefusalError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("refused", message, { exitCode: GIT_EXIT.REFUSED, ...options });
  }
}

/**
 * EN: The operation could not be completed because a prerequisite such as `git fetch` failed; exit code 5.
 * RU: Операцию не удалось выполнить, потому что не удалась предпосылка, например `git fetch`; код завершения 5.
 */
export class IncompleteError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("incomplete", message, { exitCode: GIT_EXIT.INCOMPLETE, ...options });
  }
}
