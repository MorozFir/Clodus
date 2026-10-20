// EN: The `effort_by_complexity` key of the stage catalogue: built-in values, validation and stage defaults.
// RU: Ключ `effort_by_complexity` каталога стадий: встроенные значения, проверка и значения стадий по умолчанию.
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadBuiltinCatalogue,
  loadCatalogue,
  stageDefault,
  validateCatalogue,
} from "./catalogue.js";
import { resolveFromDefinition } from "./definition.js";
import { AGENTS_DIR, FIXTURES, ROOT, configError } from "./test-helpers.js";

const catalogueWith = (extra: Record<string, unknown>): unknown => ({
  schema: "aidlc-models-catalog/v1",
  tier_effort: { fast: "low", standard: "medium", deep: "high" },
  clients: {},
  stages: {
    "master.route": { tier: "fast", effort: "low" },
    "verify.implementer": {
      by_complexity: { low: "fast", medium: "standard", high: "deep" },
    },
  },
  ...extra,
});

describe("catalogue effort by complexity", () => {
  it("the built-in catalogue declares effort by complexity and keeps tier_effort as the fallback", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    expect(catalogue.effort_by_complexity).toEqual({
      low: "medium",
      medium: "medium",
      high: "high",
    });
    expect(catalogue.tier_effort).toEqual({
      fast: "low",
      standard: "medium",
      deep: "high",
    });
    expect(catalogue.stages["construction.worker"]).toEqual({
      tier: "standard",
      effort: "medium",
    });
  });

  it("catalogue validation accepts an effort by complexity map", () => {
    const map = { low: "low", medium: "high", high: "max" };
    const value = catalogueWith({ effort_by_complexity: map });
    expect(() => validateCatalogue(value, "x.yaml")).not.toThrow();
    expect(validateCatalogue(value, "x.yaml").effort_by_complexity).toEqual(
      map,
    );
  });

  it("catalogue validation rejects an unknown complexity in effort by complexity", () => {
    const error = configError(() =>
      validateCatalogue(
        catalogueWith({
          effort_by_complexity: {
            low: "medium",
            medium: "medium",
            high: "high",
            extreme: "max",
          },
        }),
        "x.yaml",
      ),
    );
    expect(error.exitCode).toBe(5);
    expect(error.issues.map((issue) => issue.path)).toEqual([
      "effort_by_complexity.extreme",
    ]);
  });

  it("catalogue validation rejects a value outside the effort scale", () => {
    const error = configError(() =>
      validateCatalogue(
        catalogueWith({
          effort_by_complexity: { low: "turbo", medium: "medium", high: 3 },
        }),
        "x.yaml",
      ),
    );
    const paths = error.issues.map((issue) => issue.path).sort();
    expect(paths).toEqual([
      "effort_by_complexity.high",
      "effort_by_complexity.low",
    ]);
    for (const issue of error.issues) {
      expect(issue.message).toContain("low, medium, high, max");
    }
  });

  it("catalogue validation rejects a map without every complexity", () => {
    const error = configError(() =>
      validateCatalogue(
        catalogueWith({ effort_by_complexity: { low: "low", medium: "low" } }),
        "x.yaml",
      ),
    );
    expect(error.issues.map((issue) => issue.path)).toEqual([
      "effort_by_complexity.high",
    ]);
  });

  it("catalogue validation rejects effort by complexity that is not a mapping", () => {
    const error = configError(() =>
      validateCatalogue(
        catalogueWith({ effort_by_complexity: ["medium"] }),
        "x.yaml",
      ),
    );
    expect(error.issues).toHaveLength(1);
    expect(error.issues[0]?.path).toBe("effort_by_complexity");
    expect(error.issues[0]?.message).toContain("mapping");
  });

  it("forbidden keys inside the catalogue effort by complexity are reported and the key itself is known", () => {
    const map = JSON.parse(
      '{"low":"medium","medium":"medium","high":"high","__proto__":{"x":1}}',
    ) as unknown;
    const error = configError(() =>
      validateCatalogue(catalogueWith({ effort_by_complexity: map }), "x.yaml"),
    );
    expect(error.issues.some((issue) => issue.path.includes("__proto__"))).toBe(
      true,
    );
    expect(
      error.issues.filter((issue) => issue.path === "effort_by_complexity"),
    ).toEqual([]);
  });
});

describe("stage defaults with effort by complexity", () => {
  it("stageDefault follows the effort by complexity map for stages without a declared effort", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    expect(stageDefault(catalogue, "verify.implementer", "low")).toEqual({
      tier: "fast",
      effort: "medium",
      interactive: false,
    });
    expect(stageDefault(catalogue, "verify.implementer", "medium")).toEqual({
      tier: "standard",
      effort: "medium",
      interactive: false,
    });
    expect(stageDefault(catalogue, "verify.implementer", "high")).toEqual({
      tier: "deep",
      effort: "high",
      interactive: false,
    });
    expect(stageDefault(catalogue, "verify.test-author", "medium")).toEqual({
      tier: "deep",
      effort: "medium",
      interactive: false,
    });
    expect(stageDefault(catalogue, "master.route", "high")).toEqual({
      tier: "fast",
      effort: "low",
      interactive: true,
    });
    expect(stageDefault(catalogue, "verify.security-verifier", "low")).toEqual({
      tier: "deep",
      effort: "high",
      interactive: false,
    });
    expect(stageDefault(catalogue, "construction.worker", "high")).toEqual({
      tier: "standard",
      effort: "medium",
      interactive: false,
    });
  });

  it("stageDefault uses tier_effort for a catalogue without effort by complexity", () => {
    const fixture = loadCatalogue(join(FIXTURES, "valid-minimal.yaml"));
    expect(fixture.effort_by_complexity).toBeUndefined();
    expect(stageDefault(fixture, "verify.implementer", "low")?.effort).toBe(
      "low",
    );
    const mapped = {
      ...fixture,
      effort_by_complexity: { low: "max", medium: "max", high: "max" },
    } as const;
    expect(stageDefault(mapped, "verify.implementer", "low")).toEqual({
      tier: "fast",
      effort: "max",
      interactive: false,
    });
    expect(stageDefault(mapped, "master.route", "low")?.effort).toBe("low");
  });

  it("definition fallback takes the effort by complexity of the catalogue", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    const expected = { low: "medium", medium: "medium", high: "high" } as const;
    for (const level of ["low", "medium", "high"] as const) {
      expect(
        resolveFromDefinition(catalogue, "verify.test-author", level, {
          agentsDir: AGENTS_DIR,
        })?.effort,
        level,
      ).toBe(expected[level]);
      expect(
        resolveFromDefinition(catalogue, "verify.security-verifier", level, {
          agentsDir: AGENTS_DIR,
        })?.effort,
        level,
      ).toBe("high");
    }
  });
});
