import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { COMPLEXITIES, EFFORTS, TIERS } from "../config/scales.js";
import {
  CATALOGUE_PATH,
  CATALOGUE_SCHEMA,
  catalogueStageKeys,
  loadBuiltinCatalogue,
  loadCatalogue,
  stageDefault,
  validateCatalogue,
} from "./catalogue.js";
import { ALL_KEYS, FIXTURES, ROOT, configError } from "./test-helpers.js";

// EN: Independent form of a stage key: two or three lower-case kebab segments.
// RU: Независимая форма ключа стадии: два или три сегмента в нижнем регистре через дефис.
const SEGMENT = "[a-z][a-z0-9]*(?:-[a-z0-9]+)*";
const KEY_FORM = new RegExp(`^${SEGMENT}(?:\\.${SEGMENT}){1,2}$`);

const stagesOf = (keys: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(keys.map((key) => [key, { tier: "fast" }]));

const catalogueWith = (stages: Record<string, unknown>): unknown => ({
  schema: "aidlc-models-catalog/v1",
  tier_effort: { fast: "low", standard: "medium", deep: "high" },
  clients: {},
  stages,
});

describe("built-in catalogue", () => {
  it("built-in catalogue validates", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    expect(CATALOGUE_SCHEMA).toBe("aidlc-models-catalog/v1");
    expect(CATALOGUE_PATH).toBe(".specsmd/aidlc/model-catalog.yaml");
    expect(catalogue.schema).toBe(CATALOGUE_SCHEMA);
    expect(catalogue.tier_effort).toEqual({
      fast: "low",
      standard: "medium",
      deep: "high",
    });
    expect(Object.keys(catalogue.stages).sort()).toEqual(
      [...ALL_KEYS, "construction.worker"].sort(),
    );
    for (const [key, entry] of Object.entries(catalogue.stages)) {
      const hasTier = entry.tier !== undefined;
      const hasMap = entry.by_complexity !== undefined;
      expect(hasTier !== hasMap, key).toBe(true);
      if (entry.by_complexity !== undefined) {
        expect(Object.keys(entry.by_complexity).sort(), key).toEqual([
          "high",
          "low",
          "medium",
        ]);
      }
    }
    expect(Object.keys(catalogue.clients).sort()).toEqual([
      "claude-code",
      "codex",
    ]);
  });

  it("built-in catalogue carries the design defaults", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    expect(catalogue.stages["master.route"]).toEqual({
      tier: "fast",
      effort: "low",
      interactive: true,
    });
    expect(catalogue.stages["verify.security-verifier"]).toEqual({
      tier: "deep",
      effort: "high",
    });
    expect(catalogue.stages["verify.implementer"]).toEqual({
      by_complexity: { low: "fast", medium: "standard", high: "deep" },
    });
    const interactive = Object.entries(catalogue.stages)
      .filter(([, entry]) => entry.interactive === true)
      .map(([key]) => key)
      .sort();
    expect(interactive).toEqual([
      "inception.requirements",
      "inception.review",
      "master.route",
      "operations.deploy",
    ]);
  });

  it("entry without tier or by_complexity fails", () => {
    const error = configError(() =>
      loadCatalogue(join(FIXTURES, "invalid-no-tier.yaml")),
    );
    expect(error.exitCode).toBe(5);
    expect(
      error.issues.some((i) => i.path === "stages.inception.context"),
    ).toBe(true);
  });

  it("invalid client descriptor fails", () => {
    const error = configError(() =>
      loadCatalogue(join(FIXTURES, "invalid-client.yaml")),
    );
    expect(
      error.issues.some((i) => i.path.startsWith("clients.claude-code.models")),
    ).toBe(true);
  });

  it("valid catalogue loads with descriptors and stages", () => {
    const catalogue = loadCatalogue(join(FIXTURES, "valid-minimal.yaml"));
    expect(catalogue.stages["master.route"]).toEqual({
      tier: "fast",
      effort: "low",
      interactive: true,
    });
    expect(catalogue.clients["claude-code"]?.executor_kinds).toEqual([
      "subagent",
      "orca",
    ]);
    expect(catalogue.clients["claude-code"]?.list_command).toBeNull();
  });

  it("missing catalogue file is a config error", () => {
    const error = configError(() =>
      loadCatalogue(join(FIXTURES, "does-not-exist.yaml")),
    );
    expect(error.exitCode).toBe(5);
    expect(error.file).toContain("does-not-exist.yaml");
  });

  it("wrong schema identifier fails", () => {
    const value = {
      ...(catalogueWith(stagesOf(["master.route"])) as object),
      schema: "aidlc-models/v1",
    };
    const error = configError(() => validateCatalogue(value, "x.yaml"));
    expect(error.issues.some((i) => i.path === "schema")).toBe(true);
  });

  it("all issues are reported together", () => {
    const value = catalogueWith({
      "Bad Key": { tier: "fast" },
      "verify.implementer": { effort: "low" },
    });
    const error = configError(() => validateCatalogue(value, "x.yaml"));
    expect(error.issues.length).toBeGreaterThanOrEqual(2);
  });

  it("stage keys are exposed for the layer loaders", () => {
    const catalogue = loadCatalogue(join(FIXTURES, "valid-minimal.yaml"));
    expect([...catalogueStageKeys(catalogue)].sort()).toEqual([
      "construction.simple.plan",
      "master.route",
      "operations.build",
      "verify.implementer",
    ]);
  });

  it("stageDefault resolves tier, effort and interactive flag", () => {
    const catalogue = loadCatalogue(join(FIXTURES, "valid-minimal.yaml"));
    expect(stageDefault(catalogue, "master.route", "high")).toEqual({
      tier: "fast",
      effort: "low",
      interactive: true,
    });
    expect(stageDefault(catalogue, "verify.implementer", "low")).toEqual({
      tier: "fast",
      effort: "low",
      interactive: false,
    });
    expect(stageDefault(catalogue, "verify.implementer", "high")).toEqual({
      tier: "deep",
      effort: "high",
      interactive: false,
    });
    expect(stageDefault(catalogue, "operations.build", "medium")).toEqual({
      tier: "fast",
      effort: "low",
      interactive: false,
    });
    expect(stageDefault(catalogue, "unknown.stage", "medium")).toBeNull();
  });

  it("stage key outside the phase.scope.stage form fails", () => {
    const error = configError(() =>
      loadCatalogue(join(FIXTURES, "invalid-key-form.yaml")),
    );
    const text = JSON.stringify(error.issues);
    expect(text).toContain("Inception_Context");
    expect(text).toContain("verify.implementer.extra.deep");
    expect(
      configError(() =>
        validateCatalogue(catalogueWith({ verify: { tier: "fast" } }), "x"),
      ).issues.length,
    ).toBeGreaterThan(0);
  });

  it("by_complexity without high fails", () => {
    const error = configError(() =>
      loadCatalogue(join(FIXTURES, "invalid-no-high.yaml")),
    );
    expect(
      error.issues.some(
        (i) => i.path === "stages.construction.tdd.plan.by_complexity.high",
      ),
    ).toBe(true);
  });

  it("any string outside the key form fails naming the key (property)", () => {
    const first = configError(() =>
      validateCatalogue(catalogueWith(stagesOf(["Bad Key"])), "x"),
    );
    expect(JSON.stringify(first.issues)).toContain("Bad Key");
    fc.assert(
      fc.property(
        fc.string().filter((s) => !KEY_FORM.test(s)),
        (key) => {
          const error = configError(() =>
            validateCatalogue(catalogueWith(stagesOf([key])), "x.yaml"),
          );
          expect(
            error.issues.some(
              (i) => i.path.includes(key) || i.message.includes(key),
            ),
          ).toBe(true);
        },
      ),
    );
  });

  it("stage defaults stay on the scales for every key and complexity (property)", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    expect(stageDefault(catalogue, "master.route", "low")).not.toBeNull();
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_KEYS),
        fc.constantFrom(...COMPLEXITIES),
        (key, complexity) => {
          const result = stageDefault(catalogue, key, complexity);
          expect(result).not.toBeNull();
          expect(TIERS).toContain(result?.tier);
          expect(EFFORTS).toContain(result?.effort);
        },
      ),
    );
  });
});
