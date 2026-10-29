// EN: Reader of the coordinator event log `memory-bank/intents/<intent>/events.jsonl`: questions and decisions.
// RU: Чтение журнала событий координатора `memory-bank/intents/<intent>/events.jsonl`: вопросы и решения.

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
   * EN: Lines that are not valid JSON or not a known record; the empty segment after the final newline is not a line.
   * RU: Строки, не являющиеся корректным JSON или известной записью; пустой остаток после последнего перевода строки не строка.
   */
  readonly skipped_lines: number;
}

type Raw = Readonly<Record<string, unknown>>;

const isText = (value: unknown): value is string =>
  typeof value === "string" && value !== "";

// EN: Optional time: absent or `null` gives `null`, a non-string is invalid (`undefined`).
// RU: Необязательное время: отсутствие или `null` дают `null`, не строка недопустима (`undefined`).
function optionalTime(value: unknown): string | null | undefined {
  if (value === undefined || value === null) {
    return null;
  }
  return isText(value) ? value : undefined;
}

function toQuestion(raw: Raw): QuestionEntry | null {
  const shown = optionalTime(raw["shown_at"]);
  const answered = optionalTime(raw["answered_at"]);
  if (
    !isText(raw["id"]) ||
    !isText(raw["kind"]) ||
    !isText(raw["asked_at"]) ||
    shown === undefined ||
    answered === undefined
  ) {
    return null;
  }
  return {
    id: raw["id"],
    kind: raw["kind"],
    asked_at: raw["asked_at"],
    shown_at: shown,
    answered_at: answered,
  };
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
 * EN: Parses the text of `events.jsonl` line by line; never throws.
 * RU: Разбирает текст `events.jsonl` построчно; исключений не бросает.
 */
export function readEventLog(text: string): EventLog {
  const questions: QuestionEntry[] = [];
  const decisions: DecisionEntry[] = [];
  let skipped = 0;
  for (const line of text.split("\n")) {
    if (line.trim() === "") {
      continue;
    }
    const raw = parseLine(line);
    const type = raw?.["type"];
    const entry =
      raw === null
        ? null
        : type === "question"
          ? toQuestion(raw)
          : type === "decision"
            ? toDecision(raw)
            : null;
    if (entry === null) {
      skipped += 1;
    } else if ("asked_at" in entry) {
      questions.push(entry);
    } else {
      decisions.push(entry);
    }
  }
  return { questions, decisions, skipped_lines: skipped };
}
