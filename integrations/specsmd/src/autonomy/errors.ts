// EN: Errors of the autonomy module; each carries the exit code of the `aidlc-run` table (2 usage, 3 refused, 5 config).
// RU: Ошибки модуля автономности; каждая несет код завершения из таблицы `aidlc-run` (2 использование, 3 отказ, 5 конфигурация).
import { AidlcError, type AidlcErrorOptions } from "../shared/errors.js";
import { EXIT_USAGE } from "../shared/exit-codes.js";

// EN: Exit code of a refused request (a declaration the rules do not allow).
// RU: Код завершения отклоненного запроса (объявление, которое правила не допускают).
export const EXIT_REFUSED = 3;
// EN: Exit code of an invalid autonomy configuration.
// RU: Код завершения неверной конфигурации автономности.
export const EXIT_CONFIG = 5;

/**
 * EN: Invalid autonomy configuration: `file` is the repository-relative path, `key` the offending key (`null` when the
 * EN: whole file is unreadable); exit code 5.
 * RU: Неверная конфигурация автономности: `file` - путь относительно репозитория, `key` - ошибочный ключ (`null`, если
 * RU: нечитаем весь файл); код 5.
 */
export class AutonomyConfigError extends AidlcError {
  readonly file: string;
  readonly key: string | null;

  constructor(
    file: string,
    key: string | null,
    problem: string,
    options: AidlcErrorOptions = {},
  ) {
    super(
      "autonomy-config",
      key === null ? `${file}: ${problem}` : `${file}: key ${key}: ${problem}`,
      {
        ...options,
        exitCode: EXIT_CONFIG,
      },
    );
    this.file = file;
    this.key = key;
  }
}

/**
 * EN: The intent directory `memory-bank/intents/<intent>/` does not exist; exit code 2.
 * RU: Каталог намерения `memory-bank/intents/<intent>/` не существует; код 2.
 */
export class IntentNotFoundError extends AidlcError {
  readonly intent: string;

  constructor(intent: string, path: string) {
    super("intent-not-found", `intent ${intent} does not exist: ${path}`, {
      exitCode: EXIT_USAGE,
    });
    this.intent = intent;
  }
}

/**
 * EN: A coordinator decision the rule table assigns to the human, or that cannot be checked; exit code 2.
 * RU: Решение координатора, которое таблица правил отдает человеку или которое нельзя проверить; код 2.
 */
export class HumanDecisionError extends AidlcError {
  // EN: Rule that assigns the decision to the human; `null` when the level cannot be resolved.
  // RU: Правило, отдающее решение человеку; `null`, если уровень не определяется.
  readonly rule: string | null;

  constructor(message: string, rule: string | null) {
    super("human-decision", message, { exitCode: EXIT_USAGE });
    this.rule = rule;
  }
}

/**
 * EN: A request the rules refuse (for example a declaration of a procedural kind); exit code 3.
 * RU: Запрос, который правила отклоняют (например, объявление процедурного вида); код 3.
 */
export class RefusedError extends AidlcError {
  constructor(message: string) {
    super("refused", message, { exitCode: EXIT_REFUSED });
  }
}
