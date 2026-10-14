// EN: Candidate sources of model discovery: the client list command and the confirmed candidate file.
// RU: Источники кандидатов обнаружения моделей: команда списка клиента и подтвержденный файл кандидатов.
/* eslint-disable @typescript-eslint/no-unused-vars -- EN: stub bodies ignore their parameters until the implementation. RU: тела заглушек не используют параметры до реализации. */
import { NotImplementedError, type CandidateSet } from "./types.js";

export const CANDIDATES_SCHEMA = "aidlc-models-candidates/v1";
export const LIST_TIMEOUT_MS = 20_000;

/**
 * EN: Reads and validates a candidate file (YAML or JSON) for the client.
 * RU: Читает и проверяет файл кандидатов (YAML или JSON) для клиента.
 */
export function parseCandidateFile(
  _path: string,
  _client: string,
): CandidateSet {
  throw new NotImplementedError();
}

/**
 * EN: Parses the output of a list command: a JSON array or one id per line.
 * RU: Разбирает вывод команды списка: JSON-массив или один идентификатор на строку.
 */
export function parseListOutput(_stdout: string): CandidateSet {
  throw new NotImplementedError();
}

/**
 * EN: Runs the list command (argument array, 20 s timeout) and parses its output.
 * RU: Запускает команду списка (массив аргументов, тайм-аут 20 с) и разбирает ее вывод.
 */
export function listCandidates(
  _command: readonly string[],
  _cwd: string,
): Promise<CandidateSet> {
  return Promise.reject(new NotImplementedError());
}

/**
 * EN: Combines listed models with the tiers and effort of a candidate file.
 * RU: Объединяет перечисленные модели с уровнями и усилием из файла кандидатов.
 */
export function mergeCandidates(
  _listed: CandidateSet | null,
  _file: CandidateSet | null,
): CandidateSet {
  throw new NotImplementedError();
}
