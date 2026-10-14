import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Complexity } from "../config/scales.js";
import { configError, thrown } from "../resolve/test-helpers.js";
import { RISK_FLAGS, assessComplexity, rubricLevel } from "./rubric.js";
import type { RiskFlag } from "./rubric.js";

const LEVELS: readonly Complexity[] = ["low", "medium", "high"];

// EN: Independent form of design section 4: base by score, raised by distinct flag count.
// RU: Независимая форма раздела 4 дизайна: базовый уровень по сумме, повышение по числу различных флагов.
function expectedLevel(score: number, flags: number): Complexity {
  const base = score <= 6 ? 0 : score <= 9 ? 1 : 2;
  const raised = flags === 0 ? base : flags === 1 ? base + 1 : 2;
  return LEVELS[Math.min(raised, 2)] ?? "high";
}

function expectedRationale(
  scores: readonly number[],
  flags: readonly string[],
): string {
  const score = scores.reduce((sum, value) => sum + value, 0);
  const parts = `score ${String(score)} (${scores.join("+")})`;
  const base = LEVELS[score <= 6 ? 0 : score <= 9 ? 1 : 2] ?? "high";
  const sorted = [...new Set(flags)].sort();
  if (sorted.length === 0) {
    return `${parts} -> ${base}`;
  }
  if (sorted.length === 1) {
    return `${parts}, risk ${sorted.join(", ")} -> ${base}+1`;
  }
  return `${parts}, risk ${sorted.join(", ")} -> high`;
}

const block = (a: number, b: number, c: number, d: number): unknown => ({
  avg_complexity: a,
  avg_uncertainty: b,
  max_dependencies: c,
  testing_scope: d,
});

// EN: All eight subsets of the three risk flags.
// RU: Все восемь подмножеств трех флагов риска.
function flagSubsets(): RiskFlag[][] {
  const subsets: RiskFlag[][] = [];
  for (let mask = 0; mask < 8; mask += 1) {
    subsets.push(RISK_FLAGS.filter((_, index) => (mask >> index) % 2 === 1));
  }
  return subsets;
}

const FIELDS = [
  "avg_complexity",
  "avg_uncertainty",
  "max_dependencies",
  "testing_scope",
] as const;

describe("complexity rubric", () => {
  it("rubric level follows design section 4 for all 81 x 8 inputs", () => {
    expect([...RISK_FLAGS].sort()).toEqual([
      "data-migration",
      "public-interface",
      "security",
    ]);
    const subsets = flagSubsets();
    expect(subsets).toHaveLength(8);
    for (let score = 4; score <= 12; score += 1) {
      for (let flags = 0; flags <= 3; flags += 1) {
        expect(
          rubricLevel(score, flags),
          `${String(score)}/${String(flags)}`,
        ).toBe(expectedLevel(score, flags));
      }
    }
    let checked = 0;
    for (const a of [1, 2, 3]) {
      for (const b of [1, 2, 3]) {
        for (const c of [1, 2, 3]) {
          for (const d of [1, 2, 3]) {
            for (const flags of subsets) {
              const result = assessComplexity(block(a, b, c, d), flags);
              const label = `${[a, b, c, d].join("")}/${flags.join(",")}`;
              const score = a + b + c + d;
              expect(result.level, label).toBe(
                expectedLevel(score, flags.length),
              );
              expect(result.source, label).toBe("rubric");
              expect(result.score, label).toBe(score);
              expect(result.risk, label).toEqual([...flags].sort());
              expect(result.rationale, label).toBe(
                expectedRationale([a, b, c, d], flags),
              );
              expect(result.override_reason, label).toBeNull();
              checked += 1;
            }
          }
        }
      }
    }
    expect(checked).toBe(648);
  });

  it("level depends only on the distinct risk flag set (property)", () => {
    expect(assessComplexity(block(2, 2, 2, 2), ["security"]).level).toBe(
      "high",
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 1, max: 3 }),
        fc.array(fc.constantFrom(...RISK_FLAGS), { maxLength: 8 }),
        (a, b, c, d, flags) => {
          const distinct = new Set(flags).size;
          const result = assessComplexity(block(a, b, c, d), flags);
          const reversed = assessComplexity(
            block(a, b, c, d),
            [...flags].reverse(),
          );
          expect(result.level).toBe(expectedLevel(a + b + c + d, distinct));
          expect(reversed.level).toBe(result.level);
          expect(reversed.rationale).toBe(result.rationale);
        },
      ),
    );
  });

  it("missing complexity block defaults to medium", () => {
    for (const missing of [undefined, null]) {
      expect(assessComplexity(missing)).toEqual({
        level: "medium",
        source: "defaulted",
        score: null,
        risk: [],
        rationale: "no complexity block -> medium (defaulted)",
        override_reason: null,
      });
    }
  });

  it("score outside 1..3 fails naming the field", () => {
    for (const field of FIELDS) {
      const bad: unknown[] = [0, 4, 2.5, "2", Number.NaN, null, -1];
      for (const value of bad) {
        const input: Record<string, unknown> = {
          avg_complexity: 2,
          avg_uncertainty: 2,
          max_dependencies: 2,
          testing_scope: 2,
          [field]: value,
        };
        const error = configError(thrown(() => assessComplexity(input)));
        expect(error.file, field).toBe("bolt.md");
        expect(
          error.issues.map((issue) => issue.path),
          field,
        ).toContain(`complexity.${field}`);
        expect(error.message).toContain(field);
      }
      const missing = Object.fromEntries(
        FIELDS.filter((name) => name !== field).map((name) => [name, 2]),
      );
      const error = configError(thrown(() => assessComplexity(missing)));
      expect(error.issues.map((issue) => issue.path)).toContain(
        `complexity.${field}`,
      );
    }
    const notBlock = configError(thrown(() => assessComplexity("high")));
    expect(notBlock.issues.map((issue) => issue.path)).toContain("complexity");
  });

  it("calibration bolts resolve to medium and high", () => {
    const ledger = assessComplexity(block(3, 1, 1, 2), []);
    expect(ledger.level).toBe("medium");
    expect(ledger.score).toBe(7);
    expect(ledger.rationale).toBe("score 7 (3+1+1+2) -> medium");
    const reviewFixes = assessComplexity(block(3, 2, 3, 3));
    expect(reviewFixes.level).toBe("high");
    expect(reviewFixes.score).toBe(11);
    expect(reviewFixes.rationale).toBe("score 11 (3+2+3+3) -> high");
  });

  it("unknown risk flag fails", () => {
    const error = configError(
      thrown(() => assessComplexity(block(2, 2, 2, 2), ["security", "bogus"])),
    );
    expect(error.file).toBe("bolt.md");
    expect(error.issues.map((issue) => issue.path)).toContain(
      "models.complexity.risk[1]",
    );
    expect(error.message).toContain("bogus");
    const notList = configError(
      thrown(() => assessComplexity(block(2, 2, 2, 2), "security")),
    );
    expect(notList.issues.map((issue) => issue.path)).toContain(
      "models.complexity.risk",
    );
  });

  it("duplicate risk flags are counted once", () => {
    const once = assessComplexity(block(1, 1, 1, 2), ["security"]);
    const twice = assessComplexity(block(1, 1, 1, 2), ["security", "security"]);
    expect(once.level).toBe("medium");
    expect(twice.level).toBe("medium");
    expect(twice.risk).toEqual(["security"]);
    expect(twice.rationale).toBe("score 5 (1+1+1+2), risk security -> low+1");
    const mixed = assessComplexity(block(1, 1, 1, 2), [
      "security",
      "security",
      "data-migration",
    ]);
    expect(mixed.level).toBe("high");
    expect(mixed.risk).toEqual(["data-migration", "security"]);
  });
});
