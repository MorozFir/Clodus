// EN: The `effort_by_complexity` key of the project rules `memory-bank/model-selection.yaml`.
// RU: Ключ `effort_by_complexity` правил проекта `memory-bank/model-selection.yaml`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import { SPECSMD } from "../catalog/test-helpers.js";
import { ModelConfigError } from "./errors.js";
import {
  PROJECT_SCHEMA,
  loadProjectRules,
  validateProjectRules,
} from "./project.js";

afterEach(cleanupTempDirs);

const FILE = "memory-bank/model-selection.yaml";
const OPTIONS = {
  knownStages: new Set(["verify.implementer", "verify.security-verifier"]),
};

const rulesWith = (map: unknown): Record<string, unknown> => ({
  schema: PROJECT_SCHEMA,
  effort_by_complexity: map,
});

function failure(run: () => unknown): ModelConfigError {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ModelConfigError);
  return caught as ModelConfigError;
}

describe("project effort by complexity", () => {
  it("project rules accept a full effort by complexity map", () => {
    const map = { low: "low", medium: "medium", high: "high" };
    expect(() =>
      validateProjectRules(rulesWith(map), FILE, OPTIONS),
    ).not.toThrow();
    const rules = validateProjectRules(rulesWith(map), FILE, OPTIONS);
    expect(rules.effort_by_complexity).toEqual(map);
  });

  it("project rules accept a partial effort by complexity map and leave an absent one unset", () => {
    expect(() =>
      validateProjectRules(rulesWith({ high: "max" }), FILE, OPTIONS),
    ).not.toThrow();
    const partial = validateProjectRules(
      rulesWith({ high: "max" }),
      FILE,
      OPTIONS,
    );
    expect(partial.effort_by_complexity).toEqual({ high: "max" });
    const absent = validateProjectRules(
      { schema: PROJECT_SCHEMA },
      FILE,
      OPTIONS,
    );
    expect(absent.effort_by_complexity).toBeUndefined();
  });

  it("project rules load effort by complexity from the file", () => {
    const dir = makeTempDir("aidlc-models-effort-");
    const file = join(dir, "model-selection.yaml");
    writeFileSync(
      file,
      [
        "schema: aidlc-models/v1",
        "effort_by_complexity: { low: low, medium: medium, high: high }",
        "stages:",
        "  verify.implementer: { effort: max }",
        "",
      ].join("\n"),
    );
    expect(() => loadProjectRules(file, OPTIONS)).not.toThrow();
    const rules = loadProjectRules(file, OPTIONS);
    expect(rules.effort_by_complexity).toEqual({
      low: "low",
      medium: "medium",
      high: "high",
    });
    expect(rules.stages["verify.implementer"]).toEqual({ effort: "max" });
  });

  it("an unknown complexity in effort by complexity names the file, the key path and the levels", () => {
    const error = failure(() =>
      validateProjectRules(
        rulesWith({ low: "low", extreme: "high" }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.exitCode).toBe(5);
    expect(error.message).toContain(FILE);
    expect(error.issues.map((issue) => issue.path)).toEqual([
      "effort_by_complexity.extreme",
    ]);
    for (const level of ["low", "medium", "high"]) {
      expect(error.issues[0]?.message).toContain(level);
    }
  });

  it("a value outside the effort scale names the key path and the allowed efforts", () => {
    const error = failure(() =>
      validateProjectRules(
        rulesWith({ low: "turbo", medium: 3, high: "high" }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.exitCode).toBe(5);
    expect(error.issues.map((issue) => issue.path).sort()).toEqual([
      "effort_by_complexity.low",
      "effort_by_complexity.medium",
    ]);
    for (const issue of error.issues) {
      expect(issue.message).toContain("low, medium, high, max");
    }
  });

  it("effort by complexity that is not a mapping is rejected", () => {
    for (const value of ["high", ["high"], 3]) {
      const error = failure(() =>
        validateProjectRules(rulesWith(value), FILE, OPTIONS),
      );
      expect(error.issues, JSON.stringify(value)).toHaveLength(1);
      expect(error.issues[0]?.path, JSON.stringify(value)).toBe(
        "effort_by_complexity",
      );
      expect(error.issues[0]?.message, JSON.stringify(value)).toContain(
        "mapping",
      );
    }
  });

  it("forbidden keys inside effort by complexity stay rejected while the plain map loads", () => {
    expect(() =>
      validateProjectRules(rulesWith({ medium: "low" }), FILE, OPTIONS),
    ).not.toThrow();
    const map = JSON.parse('{"medium":"low","__proto__":{"x":1}}') as unknown;
    const error = failure(() =>
      validateProjectRules(rulesWith(map), FILE, OPTIONS),
    );
    expect(error.issues.some((issue) => issue.path.includes("__proto__"))).toBe(
      true,
    );
  });

  it("the project rules schema declares effort by complexity with the three levels", () => {
    const schema = JSON.parse(
      readFileSync(
        join(SPECSMD, "src", "schema", "models-project.schema.json"),
        "utf8",
      ),
    ) as {
      properties: Record<
        string,
        {
          type?: string;
          additionalProperties?: unknown;
          properties?: Record<string, unknown>;
        }
      >;
    };
    const entry = schema.properties["effort_by_complexity"];
    expect(entry).toBeDefined();
    expect(entry?.type).toBe("object");
    expect(entry?.additionalProperties).toBe(false);
    expect(Object.keys(entry?.properties ?? {}).sort()).toEqual([
      "high",
      "low",
      "medium",
    ]);
  });
});
