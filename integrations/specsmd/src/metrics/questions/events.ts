// EN: Reader of the coordinator event log `memory-bank/intents/<intent>/events.jsonl`: questions and decisions.
// RU: Чтение журнала событий координатора `memory-bank/intents/<intent>/events.jsonl`: вопросы и решения.
import { NotImplementedError } from "../types.js";

// EN: One question record; times are kept as written (ISO 8601 UTC), a missing time is `null`.
// RU: Одна запись вопроса; времена хранятся как записаны (ISO 8601 UTC), отсутствующее время равно `null`.
export interface QuestionEntry {
  readonly id: string;
  readonly kind: string;
  readonly asked_at: string;
  readonly shown_at: string | null;
  readonly answered_at: string | null;
}

export type DecidedBy = "human" | "coordinator";
export type AutonomyLevel = "supervised" | "assisted" | "autonomous";

// EN: One decision record.
// RU: Одна запись решения.
export interface DecisionEntry {
  readonly kind: string | null;
  readonly decided_by: DecidedBy;
  readonly level: AutonomyLevel;
}

export interface EventLog {
  readonly questions: readonly QuestionEntry[];
  readonly decisions: readonly DecisionEntry[];
  /**
   * EN: Lines that are not valid JSON or not a known record; the empty segment after the final newline is not a line.
   * RU: Строки, не являющиеся корректным JSON или известной записью; пустой остаток после последнего перевода строки не строка.
   */
  readonly skipped_lines: number;
}

/**
 * EN: Parses the text of `events.jsonl` line by line; never throws.
 * RU: Разбирает текст `events.jsonl` построчно; исключений не бросает.
 */
export function readEventLog(text: string): EventLog {
  throw new NotImplementedError(`readEventLog ${String(text.length)}`);
}
