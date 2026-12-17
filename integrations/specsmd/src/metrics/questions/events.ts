// EN: Reader of the coordinator event log `memory-bank/intents/<intent>/events.jsonl`: questions and decisions.
// RU: Чтение журнала событий координатора `memory-bank/intents/<intent>/events.jsonl`: вопросы и решения.
import { foldLog } from "../../run/questions/log.js";
import { parseInstant } from "../time.js";

// EN: One question state folded from its lines; times are kept as written, a missing time is `null`.
// RU: Состояние одного вопроса, свернутое из его строк; времена хранятся как записаны, отсутствующее время равно `null`.
export interface QuestionEntry {
  readonly id: string;
  readonly kind: string;
  readonly asked_at: string;
  readonly shown_at: string | null;
  readonly answered_at: string | null;
}

export type DecidedBy = "human" | "coordinator";
export type AutonomyLevel = "supervised" | "assisted" | "autonomous";

export const AUTONOMY_LEVELS: readonly AutonomyLevel[] = [
  "supervised",
  "assisted",
  "autonomous",
];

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
   * EN: Lines that are not valid JSON or not a known record, and questions with an unparseable or inverted time; the
   * EN: empty segment after the final newline is not a line.
   * RU: Строки, не являющиеся корректным JSON или известной записью, и вопросы с нечитаемым или перевернутым временем;
   * RU: пустой остаток после последнего перевода строки не строка.
   */
  readonly skipped_lines: number;
}

type Raw = Readonly<Record<string, unknown>>;

// EN: Line types that the question writer appends and `foldLog` reads.
// RU: Типы строк, которые дописывает писатель вопросов и читает `foldLog`.
const WRITER_TYPES: ReadonlySet<string> = new Set([
  "question",
  "shown",
  "answered",
  "delivery",
  "notified",
  "orca-message",
  "orca-bind",
]);

// EN: Warning of `foldLog` for a repeated `answered` line: the writer may append it, the first answer stands, so it is
// EN: not an unusable line.
// RU: Предупреждение `foldLog` о повторной строке `answered`: писатель может ее дописать, первый ответ действует, поэтому
// RU: это не негодная строка.
const REPEATED_ANSWER = /: second answered line for /;

// EN: Kind of a question that carries none.
// RU: Вид вопроса, у которого вида нет.
const UNCLASSIFIED = "unclassified";

// EN: True when asked, shown and answered times are times and none of them is before the one that precedes it.
// RU: Истина, если времена вопроса, показа и ответа - времена и ни одно не раньше предшествующего.
function hasOrderedTimes(entry: QuestionEntry): boolean {
  const asked = parseInstant(entry.asked_at);
  if (asked === null) {
    return false;
  }
  let previous = asked;
  for (const value of [entry.shown_at, entry.answered_at]) {
    if (value === null) {
      continue;
    }
    const time = parseInstant(value);
    if (time === null || time < previous) {
      return false;
    }
    previous = time;
  }
  return true;
}

function toDecision(raw: Raw): DecisionEntry | null {
  const by = raw["decided_by"];
  const level = raw["level"];
  if (
    (by !== "human" && by !== "coordinator") ||
    typeof level !== "string" ||
    !AUTONOMY_LEVELS.includes(level as AutonomyLevel)
  ) {
    return null;
  }
  return {
    kind: typeof raw["kind"] === "string" ? raw["kind"] : null,
    decided_by: by,
    level: level as AutonomyLevel,
  };
}

function parseLine(line: string): Raw | null {
  try {
    const value: unknown = JSON.parse(line);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Raw)
      : null;
  } catch {
    return null;
  }
}

/**
 * EN: Parses the text of `events.jsonl` line by line; never throws. Question lines are folded by `foldLog` of the
 * EN: question writer, so reader and writer share one record schema. A question with an unparseable or inverted time,
 * EN: a malformed question line and a line of unknown type are counted in `skipped_lines`.
 * RU: Разбирает текст `events.jsonl` построчно; исключений не бросает. Строки вопросов сворачивает `foldLog` писателя
 * RU: вопросов, поэтому у читателя и писателя одна схема записи. Вопрос с нечитаемым или перевернутым временем,
 * RU: искаженная строка вопроса и строка неизвестного типа учитываются в `skipped_lines`.
 */
export function readEventLog(text: string): EventLog {
  const decisions: DecisionEntry[] = [];
  const writerLines: string[] = [];
  let skipped = 0;
  for (const line of text.split("\n")) {
    if (line.trim() === "") {
      continue;
    }
    const raw = parseLine(line);
    const type = raw?.["type"];
    if (raw === null || typeof type !== "string") {
      skipped += 1;
    } else if (type === "decision") {
      const decision = toDecision(raw);
      if (decision === null) {
        skipped += 1;
      } else {
        decisions.push(decision);
      }
    } else if (WRITER_TYPES.has(type)) {
      writerLines.push(line);
    } else {
      skipped += 1;
    }
  }
  const folded = foldLog(writerLines.join("\n"));
  skipped += folded.warnings.filter(
    (warning) => !REPEATED_ANSWER.test(warning),
  ).length;
  const questions: QuestionEntry[] = [];
  for (const state of folded.questions) {
    const entry: QuestionEntry = {
      id: state.id,
      kind: state.kind ?? UNCLASSIFIED,
      asked_at: state.asked_at,
      shown_at: state.shown_at,
      answered_at: state.answered_at,
    };
    if (hasOrderedTimes(entry)) {
      questions.push(entry);
    } else {
      skipped += 1;
    }
  }
  return { questions, decisions, skipped_lines: skipped };
}
