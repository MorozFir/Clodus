// EN: Append-only log of run records: validation, serialization, single-write append and reading.
// RU: Журнал записей запусков только на добавление: проверка, сериализация, добавление одной записью и чтение.
import type { ValidationResult } from "../../gate/ledger/validate.js";
import type { RunRecord } from "./types.js";

// EN: Sentinel of a stub body; the implementation replaces the stub.
// RU: Сигнальная ошибка тела-заглушки; реализация заменяет заглушку.
class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Checks a candidate against `aidlc-model-run/v1`; issues carry JSON pointers.
 * RU: Проверяет кандидата по `aidlc-model-run/v1`; замечания содержат JSON-указатели.
 */
export function validateRunRecord(raw: unknown): ValidationResult<RunRecord> {
  throw new NotImplementedError(`validateRunRecord/${typeof raw}`);
}

/**
 * EN: One line in the fixed key order of the record, with a trailing newline.
 * RU: Одна строка с фиксированным порядком ключей записи и завершающим переводом строки.
 */
export function serializeRunRecord(record: RunRecord): string {
  throw new NotImplementedError(`serializeRunRecord/${record.stage}`);
}

/**
 * EN: Validates, serializes, checks the size and appends the line with one write; rejection is a `ModelConfigError`.
 * RU: Проверяет, сериализует, контролирует размер и добавляет строку одной записью; отказ - `ModelConfigError`.
 */
export function appendRunRecord(
  file: string,
  candidate: unknown,
): Promise<RunRecord> {
  return Promise.reject(
    new NotImplementedError(`appendRunRecord/${file}/${typeof candidate}`),
  );
}

/**
 * EN: All records of a file; a missing file gives an empty list, an invalid line a `ModelConfigError` with file and line.
 * RU: Все записи файла; отсутствующий файл дает пустой список, неверная строка - `ModelConfigError` с файлом и строкой.
 */
export function readRunRecords(file: string): Promise<RunRecord[]> {
  return Promise.reject(new NotImplementedError(`readRunRecords/${file}`));
}

/**
 * EN: Path of the log of a bolt or of an intent below `root`.
 * RU: Путь журнала болта или интента внутри `root`.
 */
export function runsFileFor(
  root: string,
  target: { readonly bolt: string } | { readonly intent: string },
): string {
  throw new NotImplementedError(
    `runsFileFor/${root}/${Object.keys(target).join()}`,
  );
}
