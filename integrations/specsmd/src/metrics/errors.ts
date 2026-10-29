// EN: Typed errors of `aidlc-metrics`.
// RU: Типизированные ошибки `aidlc-metrics`.
import { AidlcError } from "../shared/errors.js";

// EN: Exit code of a request that is well formed but names something the repository does not hold.
// RU: Код завершения запроса, который корректен, но называет то, чего нет в репозитории.
export const EXIT_REFUSED = 3;

/**
 * EN: An intent or a revision is not found in the repository; exit code 3.
 * RU: Интент или ревизия не найдены в репозитории; код завершения 3.
 */
export class MetricsRefusalError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("refused", message, { exitCode: EXIT_REFUSED, ...options });
  }
}
