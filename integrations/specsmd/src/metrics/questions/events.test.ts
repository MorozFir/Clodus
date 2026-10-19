// EN: Reader of the coordinator event log: question and decision records, skipped lines.
// RU: Чтение журнала событий координатора: записи вопросов и решений, пропущенные строки.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decisionLine, questionLine } from "../test-helpers.js";
import { readEventLog } from "./events.js";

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

const questionArbitrary: fc.Arbitrary<GeneratedLine> = fc
  .record({
    kind: fc.constantFrom(...KINDS),
    asked: isoArbitrary,
    shown: fc.option(isoArbitrary, { nil: undefined }),
    answered: fc.option(isoArbitrary, { nil: undefined }),
  })
  .map((item) => ({
    kind: "question" as const,
    line: (index: number) =>
      questionLine({
        id: `q-${String(index).padStart(8, "0")}`,
        kind: item.kind,
        asked_at: item.asked,
        ...(item.shown === undefined ? {} : { shown_at: item.shown }),
        ...(item.answered === undefined ? {} : { answered_at: item.answered }),
      }),
  }));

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
