import { AidlcError, type AidlcErrorOptions } from "../../shared/errors.js";
import { EXIT_ERROR, GATE_EXIT } from "../../shared/exit-codes.js";

// EN: Typed errors of the ledger library; exit codes follow design 7.3.
// RU: Типизированные ошибки библиотеки журнала; коды завершения по разделу 7.3 дизайна.

/**
 * EN: The ledger file is unreadable or violates its schema; the file must not be overwritten.
 * RU: Файл журнала нечитаем или нарушает схему; файл перезаписывать нельзя.
 */
export class LedgerCorruptError extends AidlcError {
  readonly path: string | undefined;

  constructor(
    message: string,
    options: AidlcErrorOptions & { path?: string } = {},
  ) {
    super("ledger-corrupt", message, { exitCode: EXIT_ERROR, ...options });
    this.path = options.path;
  }
}

/**
 * EN: An operation is not allowed by the state machine (terminal status, wrong round, missing rationale).
 * RU: Операция запрещена конечным автоматом (конечный статус, неверный раунд, нет обоснования).
 */
export class TransitionError extends AidlcError {
  constructor(code: string, message: string, options: AidlcErrorOptions = {}) {
    super(code, message, { exitCode: GATE_EXIT.USAGE, ...options });
  }
}

/**
 * EN: Verifier or refuter output is missing or schema-invalid; exit code 7.
 * RU: Вывод верификатора или рефьютера отсутствует либо не соответствует схеме; код завершения 7.
 */
export class InvalidInputError extends AidlcError {
  readonly refs: readonly string[];

  constructor(
    message: string,
    refs: readonly string[] = [],
    options: AidlcErrorOptions = {},
  ) {
    super("invalid-input", message, {
      exitCode: GATE_EXIT.INVALID_INPUT,
      ...options,
    });
    this.refs = refs;
  }
}
