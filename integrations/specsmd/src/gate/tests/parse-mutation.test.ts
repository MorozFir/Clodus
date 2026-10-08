// EN: Tests of the mutation report reader (story green-gate-changed-line-coverage, AC-5).
// RU: Тесты чтения отчета мутационного тестирования (история green-gate-changed-line-coverage, AC-5).
import { describe, expect, it } from "vitest";
import { parseMutationReport } from "./parse-mutation.js";
import { fixture } from "./test-helpers.js";

describe("parseMutationReport", () => {
  it("returns surviving and uncovered mutants sorted by file and line", () => {
    expect(parseMutationReport(fixture("mutation-report.json"))).toEqual([
      {
        file: "integrations/specsmd/src/calc.ts",
        line: 3,
        mutator: "ArithmeticOperator",
        status: "Survived",
      },
      {
        file: "integrations/specsmd/src/calc.ts",
        line: 8,
        mutator: "EqualityOperator",
        status: "Survived",
      },
      {
        file: "integrations/specsmd/src/calc.ts",
        line: 12,
        mutator: "StringLiteral",
        status: "NoCoverage",
      },
    ]);
  });

  it("returns nothing when every mutant is killed", () => {
    const json = JSON.stringify({
      files: {
        "a.ts": {
          mutants: [
            {
              status: "Killed",
              mutatorName: "X",
              location: { start: { line: 1 } },
            },
          ],
        },
      },
    });
    expect(parseMutationReport(json)).toEqual([]);
  });

  it("ignores files without mutants", () => {
    expect(
      parseMutationReport(JSON.stringify({ files: { "a.ts": {} } })),
    ).toEqual([]);
  });

  it("rejects input that is not a mutation report", () => {
    expect(() => parseMutationReport("{oops")).toThrow(/mutation/i);
    expect(() => parseMutationReport("{}")).toThrow(/mutation/i);
  });
});
