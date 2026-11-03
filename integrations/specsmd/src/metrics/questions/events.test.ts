// EN: Reader of the coordinator event log: question and decision records, skipped lines.
// RU: Чтение журнала событий координатора: записи вопросов и решений, пропущенные строки.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DECISION_KINDS } from "../../autonomy/rules.js";
import { foldLog } from "../../run/questions/log.js";
import {
  answeredLine as writerAnswered,
  at,
  deliveryLine as writerDelivery,
  NOW,
  questionLine as writerQuestion,
  shownLine as writerShown,
  type Json,
} from "../../run/questions/test-helpers.js";
import { decisionLine, questionLine } from "../test-helpers.js";
import { readEventLog, type QuestionEntry } from "./events.js";

const KINDS = ["checkpoint", "procedural", "disposition", "push-mr"] as const;
const LEVELS = ["supervised", "assisted", "autonomous"] as const;
const DECIDERS = ["human", "coordinator"] as const;
const KNOWN_TYPES = new Set(["question", "decision"]);

const text = (lines: readonly string[]): string => `${lines.join("\n")}\n`;

// EN: True when the line parses as an object of a known record type.
// RU: Истина, если строка разбирается как объект известного типа записи.
function isKnownRecord(line: string): boolean {
  try {
    const value = JSON.parse(line) as unknown;
    return (
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value) &&
      KNOWN_TYPES.has(String((value as Record<string, unknown>)["type"]))
    );
  } catch {
    return false;
  }
}

type GeneratedLine =
  | { readonly kind: "question"; readonly line: (index: number) => string }
  | { readonly kind: "decision"; readonly line: (index: number) => string }
  | { readonly kind: "unusable"; readonly line: (index: number) => string };

const isoArbitrary = fc
  .integer({ min: 0, max: 86_400 * 30 })
  .map((seconds) =>
    new Date(Date.UTC(2026, 9, 1) + seconds * 1000)
      .toISOString()
      .replace(".000Z", "Z"),
  );

// EN: Time `seconds` after `iso` in the seconds format.
// RU: Время через `seconds` секунд после `iso` в формате с секундами.
const after = (iso: string, seconds: number): string =>
  new Date(Date.parse(iso) + seconds * 1000)
    .toISOString()
    .replace(".000Z", "Z");

// EN: A question with ordered times: shown and answered are not before asked, answered is not before shown.
// RU: Вопрос с упорядоченными временами: показ и ответ не раньше вопроса, ответ не раньше показа.
const questionArbitrary: fc.Arbitrary<GeneratedLine> = fc
  .record({
    kind: fc.constantFrom(...KINDS),
    asked: isoArbitrary,
    shown: fc.option(fc.integer({ min: 0, max: 3600 }), { nil: undefined }),
    answered: fc.option(fc.integer({ min: 0, max: 3600 }), { nil: undefined }),
  })
  .map((item) => {
    const shown =
      item.shown === undefined ? undefined : after(item.asked, item.shown);
    const answered =
      item.answered === undefined
        ? undefined
        : after(shown ?? item.asked, item.answered);
    return {
      kind: "question" as const,
      line: (index: number) =>
        questionLine({
          id: `q-${String(index).padStart(8, "0")}`,
          kind: item.kind,
          asked_at: item.asked,
          ...(shown === undefined ? {} : { shown_at: shown }),
          ...(answered === undefined ? {} : { answered_at: answered }),
        }),
    };
  });

const decisionArbitrary: fc.Arbitrary<GeneratedLine> = fc
  .record({
    decider: fc.constantFrom(...DECIDERS),
    level: fc.constantFrom(...LEVELS),
  })
  .map((item) => ({
    kind: "decision" as const,
    line: (index: number) =>
      decisionLine(
        `d-${String(index).padStart(8, "0")}`,
        item.decider,
        item.level,
      ),
  }));

// EN: Non-blank single-line text that is not a known record: garbage, JSON scalars, arrays and unknown types.
// RU: Непустой однострочный текст, не являющийся известной записью: мусор, скаляры JSON, массивы и неизвестные типы.
const unusableArbitrary: fc.Arbitrary<GeneratedLine> = fc
  .oneof(
    fc.string({ minLength: 1, maxLength: 40 }),
    fc.jsonValue().map((value) => JSON.stringify(value)),
    fc
      .string({ minLength: 1, maxLength: 12 })
      .map((type) => JSON.stringify({ v: 1, type, id: "x" })),
  )
  .filter(
    (line) =>
      line.trim() !== "" &&
      !line.includes("\n") &&
      !line.includes("\r") &&
      !isKnownRecord(line),
  )
  .map((line) => ({ kind: "unusable" as const, line: () => line }));

describe("readEventLog", () => {
  it("reads question records with kind and ask, show and answer times", () => {
    const log = readEventLog(
      text([
        questionLine({
          id: "q-00000001",
          kind: "checkpoint",
          asked_at: "2026-10-11T10:00:00Z",
          shown_at: "2026-10-11T10:00:30Z",
          answered_at: "2026-10-11T10:01:30Z",
        }),
        questionLine({
          id: "q-00000002",
          kind: "procedural",
          asked_at: "2026-10-11T11:00:00Z",
        }),
      ]),
    );

    expect(log.questions).toMatchObject([
      {
        id: "q-00000001",
        kind: "checkpoint",
        asked_at: "2026-10-11T10:00:00Z",
        shown_at: "2026-10-11T10:00:30Z",
        answered_at: "2026-10-11T10:01:30Z",
      },
      {
        id: "q-00000002",
        kind: "procedural",
        asked_at: "2026-10-11T11:00:00Z",
        shown_at: null,
        answered_at: null,
      },
    ]);
    expect(log.decisions).toEqual([]);
    expect(log.skipped_lines).toBe(0);
  });

  it("reads decision records with decided_by and level", () => {
    const log = readEventLog(
      text([
        decisionLine("d-00000001", "human", "supervised"),
        decisionLine("d-00000002", "coordinator", "autonomous"),
      ]),
    );

    expect(log.decisions).toMatchObject([
      { kind: "checkpoint", decided_by: "human", level: "supervised" },
      { kind: "checkpoint", decided_by: "coordinator", level: "autonomous" },
    ]);
    expect(log.questions).toEqual([]);
  });

  it("keeps shown_at null when only answered_at is present", () => {
    const log = readEventLog(
      text([
        questionLine({
          id: "q-00000003",
          kind: "procedural",
          asked_at: "2026-10-11T14:00:00Z",
          answered_at: "2026-10-11T14:10:00Z",
        }),
      ]),
    );

    expect(log.questions[0]).toMatchObject({
      shown_at: null,
      answered_at: "2026-10-11T14:10:00Z",
    });
  });

  it("skips and counts a line that is not JSON and a record of unknown type", () => {
    const log = readEventLog(
      text([
        "not json at all",
        JSON.stringify({ v: 1, type: "mystery", id: "x-1" }),
        decisionLine("d-00000001", "human", "assisted"),
        '{"v":1,"type":"question","id":"q-0',
      ]),
    );

    expect(log.skipped_lines).toBe(3);
    expect(log.decisions).toHaveLength(1);
    expect(log.questions).toEqual([]);
  });

  it("returns empty lists and no skipped lines for an empty log", () => {
    const log = readEventLog("");

    expect(log).toEqual({ questions: [], decisions: [], skipped_lines: 0 });
  });

  it("property: never throws and counts exactly the unusable lines", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.oneof(questionArbitrary, decisionArbitrary, unusableArbitrary),
          { maxLength: 30 },
        ),
        (generated) => {
          const lines = generated.map((item, index) => item.line(index));
          const count = (kind: GeneratedLine["kind"]): number =>
            generated.filter((item) => item.kind === kind).length;

          const log = readEventLog(lines.length === 0 ? "" : text(lines));

          expect(log.skipped_lines).toBe(count("unusable"));
          expect(log.questions).toHaveLength(count("question"));
          expect(log.decisions).toHaveLength(count("decision"));
        },
      ),
      { numRuns: 200, includeErrorInReport: true },
    );
  });
});

type Times = Pick<
  QuestionEntry,
  "id" | "kind" | "asked_at" | "shown_at" | "answered_at"
>;

// EN: Identity, kind and times of a question entry, without any other member.
// RU: Идентификатор, вид и времена записи вопроса без прочих членов.
const timesOf = (entry: Times): Times => ({
  id: entry.id,
  kind: entry.kind,
  asked_at: entry.asked_at,
  shown_at: entry.shown_at,
  answered_at: entry.answered_at,
});

const jsonl = (records: readonly Json[]): string =>
  records.map((record) => `${JSON.stringify(record)}\n`).join("");

// EN: Lines of one question as the question commands append them, each with its time for ordering.
// RU: Строки одного вопроса в том виде, в каком их дописывают команды вопросов, каждая со временем для упорядочения.
interface WriterQuestion {
  readonly kind: string | null;
  readonly asked: number;
  readonly shown: readonly number[];
  readonly answered: readonly number[];
  readonly deliveries: number;
}

const writerQuestionArbitrary: fc.Arbitrary<WriterQuestion> = fc.record({
  kind: fc.constantFrom<string | null>(...DECISION_KINDS, null),
  asked: fc.integer({ min: -3600, max: 3600 }),
  shown: fc.array(fc.integer({ min: 0, max: 600 }), { maxLength: 2 }),
  answered: fc.array(fc.integer({ min: 0, max: 600 }), { maxLength: 2 }),
  deliveries: fc.integer({ min: 0, max: 2 }),
});

// EN: Writer lines of the questions: per question the `question` line, then `shown`, `answered` and `delivery` lines
// EN: at non-decreasing times; the questions follow each other in the log.
// RU: Строки писателя для вопросов: для каждого вопроса строка `question`, затем строки `shown`, `answered` и
// RU: `delivery` в неубывающие моменты; вопросы идут в журнале друг за другом.
function writerLog(questions: readonly WriterQuestion[]): string {
  const records: Json[] = [];
  questions.forEach((item, index) => {
    const id = `q-${index.toString(16).padStart(8, "0")}`;
    let time = item.asked;
    records.push(
      writerQuestion({ id, kind: item.kind, asked_at: at(item.asked) }),
    );
    for (const step of item.shown) {
      time += step;
      records.push(writerShown(id, at(time)));
    }
    for (const step of item.answered) {
      time += step;
      records.push(writerAnswered(id, at(time)));
    }
    for (let count = 0; count < item.deliveries; count += 1) {
      records.push(
        writerDelivery(id, at(time), {
          status: "delivered",
          method: "session",
          error: null,
        }),
      );
    }
  });
  return jsonl(records);
}

describe("readEventLog and the question writer", () => {
  it("folds shown and answered lines of the writer into asked, shown and answered times", () => {
    const text = jsonl([
      writerQuestion({ id: "q-0000000a", asked_at: NOW }),
      writerQuestion({
        id: "q-0000000b",
        kind: "procedural",
        asked_at: at(10),
      }),
      writerShown("q-0000000a", at(30)),
      writerShown("q-0000000b", at(20)),
      writerAnswered("q-0000000a", at(90)),
      writerDelivery("q-0000000a", at(90), {
        status: "delivered",
        method: "session",
        error: null,
      }),
      writerQuestion({ id: "q-0000000c", kind: null, asked_at: at(40) }),
    ]);

    const log = readEventLog(text);

    expect(log.questions.map(timesOf)).toEqual([
      {
        id: "q-0000000a",
        kind: "checkpoint",
        asked_at: NOW,
        shown_at: at(30),
        answered_at: at(90),
      },
      {
        id: "q-0000000b",
        kind: "procedural",
        asked_at: at(10),
        shown_at: at(20),
        answered_at: null,
      },
      {
        id: "q-0000000c",
        kind: "unclassified",
        asked_at: at(40),
        shown_at: null,
        answered_at: null,
      },
    ]);
    expect(log.skipped_lines).toBe(0);
  });

  it("property: every line shape that the writer appends parses to the same state as foldLog", () => {
    fc.assert(
      fc.property(
        fc.array(writerQuestionArbitrary, { maxLength: 12 }),
        (questions) => {
          const text = writerLog(questions);
          const folded = foldLog(text).questions.map((state) => ({
            id: state.id,
            kind: state.kind ?? "unclassified",
            asked_at: state.asked_at,
            shown_at: state.shown_at,
            answered_at: state.answered_at,
          }));

          const log = readEventLog(text);

          expect(log.questions.map(timesOf)).toEqual(folded);
          expect(log.skipped_lines).toBe(0);
        },
      ),
      { numRuns: 200, includeErrorInReport: true },
    );
  });

  it("property: a question asked, shown and answered at t1 <= t2 <= t3 is read with exactly these times", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -86_400, max: 86_400 }),
        fc.integer({ min: 0, max: 86_400 }),
        fc.integer({ min: 0, max: 86_400 }),
        (asked, toShown, toAnswered) => {
          const t1 = at(asked);
          const t2 = at(asked + toShown);
          const t3 = at(asked + toShown + toAnswered);
          const text = jsonl([
            writerQuestion({ id: "q-0000abcd", asked_at: t1 }),
            writerShown("q-0000abcd", t2),
            writerAnswered("q-0000abcd", t3),
          ]);

          const log = readEventLog(text);

          expect(log.questions.map(timesOf)).toEqual([
            {
              id: "q-0000abcd",
              kind: "checkpoint",
              asked_at: t1,
              shown_at: t2,
              answered_at: t3,
            },
          ]);
        },
      ),
      { numRuns: 200, includeErrorInReport: true },
    );
  });
});
