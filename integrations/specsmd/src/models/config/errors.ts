// EN: Errors of the model configuration layer.
// RU: Ошибки слоя конфигурации моделей.
import { AidlcError } from "../../shared/errors.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";

export interface ConfigIssue {
  // EN: Dotted key path inside the file, for example `stages.verify.implementer.tier`.
  // RU: Путь ключа внутри файла через точки, например `stages.verify.implementer.tier`.
  readonly path: string;
  readonly message: string;
}

export interface ModelConfigErrorOptions {
  readonly cause?: unknown;
  // EN: 1-based position of a YAML syntax error.
  // RU: Позиция синтаксической ошибки YAML, нумерация с 1.
  readonly line?: number;
  readonly column?: number;
}

function formatMessage(
  file: string,
  issues: readonly ConfigIssue[],
  options: ModelConfigErrorOptions,
): string {
  const position =
    options.line === undefined || options.column === undefined
      ? ""
      : `:${String(options.line)}:${String(options.column)}`;
  const lines = issues.map((issue) =>
    issue.path === "" ? issue.message : `${issue.path}: ${issue.message}`,
  );
  return [`${file}${position}: invalid model configuration`, ...lines].join(
    "\n  ",
  );
}

/**
 * EN: A configuration file is invalid; exit code 5. The message names the file, every key path and, for enum issues,
 * EN: the allowed values; values of secret-like keys are never echoed.
 * RU: Файл конфигурации некорректен; код завершения 5. Сообщение называет файл, каждый путь ключа и для перечислений
 * RU: допустимые значения; значения секретоподобных ключей не выводятся.
 */
export class ModelConfigError extends AidlcError {
  readonly file: string;
  readonly issues: readonly ConfigIssue[];
  readonly line: number | undefined;
  readonly column: number | undefined;

  constructor(
    file: string,
    issues: readonly ConfigIssue[],
    options: ModelConfigErrorOptions = {},
  ) {
    super("model-config", formatMessage(file, issues, options), {
      exitCode: GATE_EXIT.CONFIG,
      ...(options.cause === undefined ? {} : { cause: options.cause }),
    });
    this.file = file;
    this.issues = issues;
    this.line = options.line;
    this.column = options.column;
  }
}
