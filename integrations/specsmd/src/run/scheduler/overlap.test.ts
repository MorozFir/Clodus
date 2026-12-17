// EN: Overlap of `owned_paths` patterns: the pattern table of the story, braces, trailing slash, case, implicit paths,
// EN: entry validation and the no-false-negative and symmetry properties.
// RU: Пересечение шаблонов `owned_paths`: таблица шаблонов истории, фигурные скобки, завершающая косая черта, регистр,
// RU: неявные пути, проверка записей и свойства отсутствия ложных пропусков и симметрии.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { globMatch } from "../../shared/glob.js";
import { assertOwnedPath, boltsOverlap, patternsOverlap } from "./overlap.js";
import { A, B, INTENT, UNIT } from "./test-helpers.js";

// EN: Each case is checked in both orders, so the table also states symmetry.
// RU: Каждый случай проверяется в обоих порядках, поэтому таблица также утверждает симметрию.
function expectOverlap(a: string, b: string, expected: boolean): void {
  expect(patternsOverlap(a, b), `${a} vs ${b}`).toBe(expected);
  expect(patternsOverlap(b, a), `${b} vs ${a}`).toBe(expected);
}

describe("owned-paths-overlap patterns", () => {
  it("owned-paths-overlap#AC-1 the pattern table of the story", () => {
    const cases: readonly (readonly [string, string, boolean])[] = [
      ["src/run/**", "src/run/plan.ts", true],
      ["docs/en/*.md", "docs/*/run.md", true],
      ["a/b.ts", "a/b.ts", true],
      ["a/**", "a/**/x/*.ts", true],
      ["src/run/**", "src/git/**", false],
      ["src/**/*.test.ts", "src/run/plan.ts", false],
      ["docs/en/*.md", "docs/ru/*.md", false],
    ];
    for (const [a, b, expected] of cases) {
      expectOverlap(a, b, expected);
    }
  });

  it("owned-paths-overlap#EC-1 braces are expanded", () => {
    expectOverlap("src/{run,git}/**", "src/git/x.ts", true);
    expectOverlap("src/{run,git}/**", "src/hook/x.ts", false);
  });

  it("owned-paths-overlap#EC-2 a trailing slash means the whole directory", () => {
    expectOverlap("src/run/", "src/run/**", true);
    expectOverlap("src/run/", "src/run/plan.ts", true);
    expectOverlap("src/run/", "src/git/**", false);
  });

  it("owned-paths-overlap#EC-3 paths are case-sensitive", () => {
    expectOverlap("Docs/a.md", "docs/a.md", false);
  });

  it("owned-paths-overlap#AC-1 owned_paths entries outside the repository are refused with exit 3", () => {
    for (const entry of [
      "/etc/passwd",
      "../outside/**",
      "src/../../x",
      ":(glob)src/**",
      "-src/x",
    ]) {
      let caught: unknown;
      try {
        assertOwnedPath(entry);
      } catch (error) {
        caught = error;
      }
      expect(caught, entry).toMatchObject({ exitCode: 3 });
      expect((caught as Error).message, entry).toContain(entry);
    }
    expect(assertOwnedPath("src/run/**")).toBe("src/run/**");
  });
});

describe("owned-paths-overlap bolts", () => {
  const unitDir = `memory-bank/intents/${INTENT}/units/${UNIT}`;

  it("owned-paths-overlap#AC-6 the bolt directories and the shared unit directory are not compared", () => {
    const a = {
      id: A,
      intent: INTENT,
      unit: UNIT,
      ownedPaths: ["src/a/**", `memory-bank/bolts/${A}/**`, `${unitDir}/**`],
    };
    const b = {
      id: B,
      intent: INTENT,
      unit: UNIT,
      ownedPaths: [
        "src/b/**",
        `memory-bank/bolts/${B}/**`,
        `${unitDir}/stories/x.md`,
      ],
    };
    expect(boltsOverlap(a, b)).toBeUndefined();
    expect(boltsOverlap(b, a)).toBeUndefined();
  });

  it("owned-paths-overlap#AC-6 a shared declared path still overlaps and the first conflicting pair is reported", () => {
    const a = {
      id: A,
      intent: INTENT,
      unit: UNIT,
      ownedPaths: ["src/a/**", "src/shared/**", `${unitDir}/**`],
    };
    const b = {
      id: B,
      intent: INTENT,
      unit: UNIT,
      ownedPaths: [`${unitDir}/**`, "src/shared/x.ts", "src/shared/y.ts"],
    };
    expect(boltsOverlap(a, b)).toEqual({
      a: "src/shared/**",
      b: "src/shared/x.ts",
    });
    expect(boltsOverlap(b, a)).toEqual({
      a: "src/shared/x.ts",
      b: "src/shared/**",
    });
  });
});

// EN: Generators over a small alphabet, so that random paths and patterns often meet.
// RU: Генераторы над небольшим алфавитом, чтобы случайные пути и шаблоны часто совпадали.
const SEGMENTS = ["a", "b", "x", "c.ts", "d.md"] as const;
const pathArb = fc.array(fc.constantFrom(...SEGMENTS), {
  minLength: 1,
  maxLength: 4,
});
const TOKENS = [
  "a",
  "b",
  "x",
  "c.ts",
  "d.md",
  "*",
  "**",
  "*.ts",
  "?",
  "{a,b}",
  "{x,c.ts}",
] as const;
const freePatternArb = fc
  .array(fc.constantFrom(...TOKENS), { minLength: 1, maxLength: 4 })
  .map((parts) => parts.join("/"));

// EN: A pattern that generalizes the path segment by segment (it matches the path by construction).
// RU: Шаблон, обобщающий путь посегментно (по построению подходит под путь).
function generalize(segment: string, choice: number): string[] {
  switch (choice) {
    case 0:
      return [segment];
    case 1:
      return ["*"];
    case 2:
      return [`?${segment.slice(1)}`];
    case 3:
      return [
        segment.includes(".")
          ? `*${segment.slice(segment.indexOf("."))}`
          : `${segment}*`,
      ];
    case 4:
      return ["**"];
    case 5:
      return [`{${segment},zz}`];
    default:
      return ["**", segment];
  }
}

const choicesArb = fc.array(fc.integer({ min: 0, max: 6 }), {
  minLength: 4,
  maxLength: 4,
});

describe("owned-paths-overlap properties", () => {
  it("owned-paths-overlap#AC-2 a path matching both patterns implies overlap", () => {
    fc.assert(
      fc.property(
        pathArb,
        choicesArb,
        choicesArb,
        freePatternArb,
        fc.boolean(),
        (segments, first, second, free, useFree) => {
          const path = segments.join("/");
          const a = segments
            .flatMap((segment, index) => generalize(segment, first[index] ?? 0))
            .join("/");
          const b = useFree
            ? free
            : segments
                .flatMap((segment, index) =>
                  generalize(segment, second[index] ?? 0),
                )
                .join("/");
          if (globMatch(a, path) && globMatch(b, path)) {
            expect(patternsOverlap(a, b), `${a} vs ${b} on ${path}`).toBe(true);
          }
        },
      ),
      { numRuns: 400, includeErrorInReport: true },
    );
  });

  it("owned-paths-overlap#AC-1 overlap is symmetric", () => {
    fc.assert(
      fc.property(freePatternArb, freePatternArb, (a, b) => {
        expect(patternsOverlap(a, b)).toBe(patternsOverlap(b, a));
      }),
      { numRuns: 300, includeErrorInReport: true },
    );
  });
});
