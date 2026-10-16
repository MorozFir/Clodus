import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import { ModelConfigError } from "./errors.js";
import {
  PROJECT_SCHEMA,
  emptyProjectRules,
  loadProjectRules,
  validateProjectRules,
} from "./project.js";

afterEach(cleanupTempDirs);

const fixture = (name: string): string =>
  fileURLToPath(new URL(`../../../testdata/models/${name}`, import.meta.url));
const raw = (name: string): Record<string, unknown> =>
  parse(readFileSync(fixture(name), "utf8")) as Record<string, unknown>;

const FILE = "memory-bank/model-selection.yaml";
const OPTIONS = {
  knownStages: new Set([
    "verify.implementer",
    "verify.security-verifier",
    "verify.test-author",
    "construction.ddd.technical-design",
  ]),
};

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

const withKey = (key: string, value: unknown): Record<string, unknown> => ({
  schema: PROJECT_SCHEMA,
  [key]: value,
});

describe("project rules file", () => {
  it("schema identifier is aidlc-models/v1", () => {
    expect(PROJECT_SCHEMA).toBe("aidlc-models/v1");
  });

  it("design 2.3 example loads as typed rules", () => {
    const rules = loadProjectRules(fixture("project-example.yaml"), OPTIONS);
    expect(rules).toMatchObject({
      default_client: "claude-code",
      on_unavailable: "nearest-higher",
      discovery: { max_age_days: 30 },
      stages: {
        "verify.implementer": {
          by_complexity: { low: "standard", medium: "standard", high: "deep" },
        },
      },
      constraints: {
        stages: { "verify.security-verifier": { min_tier: "deep" } },
        forbidden_models: [],
        allowed_models: null,
      },
      prices: { opus: { input: 0, output: 0 } },
    });
    const client = rules.clients["claude-code"];
    expect(client?.discovered_at).toBe("2026-10-09T13:40:00Z");
    expect(client?.tiers.deep?.models).toEqual(["opus"]);
    expect(client?.tiers.standard?.models).toEqual(["sonnet"]);
    expect(client?.tiers.fast?.models).toEqual(["haiku"]);
    expect(client?.effort).toEqual({
      low: "low",
      medium: "medium",
      high: "high",
      max: "max",
    });
  });

  it("validateProjectRules accepts the parsed example", () => {
    const rules = validateProjectRules(
      raw("project-example.yaml"),
      FILE,
      OPTIONS,
    );
    expect(rules.default_client).toBe("claude-code");
  });

  it("missing file yields empty rules", () => {
    const dir = makeTempDir("aidlc-models-");
    const rules = loadProjectRules(join(dir, "absent.yaml"), OPTIONS);
    expect(rules).toEqual(emptyProjectRules());
    expect(rules.clients).toEqual({});
    expect(rules.stages).toEqual({});
    expect(rules.constraints).toEqual({
      stages: {},
      forbidden_models: [],
      allowed_models: null,
    });
    expect(rules.prices).toEqual({});
  });

  it("unknown tier names file, key path and allowed values", () => {
    const error = failure(() =>
      validateProjectRules(
        withKey("stages", { "verify.implementer": { tier: "turbo" } }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain(FILE);
    expect(error.message).toContain("stages.verify.implementer.tier");
    for (const allowed of ["fast", "standard", "deep"]) {
      expect(error.message).toContain(allowed);
    }
    expect(error.exitCode).toBe(5);
  });

  it("mixed case tier from a file is rejected naming the allowed values", () => {
    const error = failure(() =>
      loadProjectRules(fixture("project-unknown-tier.yaml"), OPTIONS),
    );
    expect(error.message).toContain("stages.verify.implementer.tier");
    expect(error.message).toContain("deep");
  });

  it("empty tier string is rejected", () => {
    const error = failure(() =>
      validateProjectRules(
        withKey("stages", { "verify.implementer": { tier: "" } }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("stages.verify.implementer.tier");
  });

  it("unknown effort names the key path and allowed values", () => {
    const error = failure(() =>
      validateProjectRules(
        withKey("stages", {
          "verify.implementer": { tier: "deep", effort: "extreme" },
        }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("stages.verify.implementer.effort");
    for (const allowed of ["low", "medium", "high", "max"]) {
      expect(error.message).toContain(allowed);
    }
  });

  it("unknown stage key under stages fails naming the key", () => {
    const error = failure(() =>
      validateProjectRules(
        withKey("stages", { "verify.no-such-stage": { tier: "deep" } }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("verify.no-such-stage");
    expect(error.message).toContain(FILE);
  });

  it("unknown stage key under constraints.stages fails naming the key", () => {
    const error = failure(() =>
      validateProjectRules(
        withKey("constraints", {
          stages: { "verify.no-such-stage": { min_tier: "deep" } },
        }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("verify.no-such-stage");
  });

  it("known stage keys come from the loader option", () => {
    const rules = validateProjectRules(
      withKey("stages", { "custom.stage": { tier: "fast" } }),
      FILE,
      { knownStages: new Set(["custom.stage"]) },
    );
    expect(rules.stages["custom.stage"]).toEqual({ tier: "fast" });
  });

  it("min_tier above max_tier fails naming the stage", () => {
    const error = failure(() =>
      validateProjectRules(
        withKey("constraints", {
          stages: {
            "verify.security-verifier": { min_tier: "deep", max_tier: "fast" },
          },
        }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("verify.security-verifier");
  });

  it("min_tier equal to max_tier is allowed", () => {
    const rules = validateProjectRules(
      withKey("constraints", {
        stages: {
          "verify.security-verifier": {
            min_tier: "standard",
            max_tier: "standard",
          },
        },
      }),
      FILE,
      OPTIONS,
    );
    expect(rules.constraints.stages["verify.security-verifier"]).toEqual({
      min_tier: "standard",
      max_tier: "standard",
    });
  });

  it("negative price fails", () => {
    for (const price of [
      { input: -1, output: 0 },
      { input: 0, output: -0.5 },
    ]) {
      const error = failure(() =>
        validateProjectRules(
          withKey("prices", { "model-a": price }),
          FILE,
          OPTIONS,
        ),
      );
      expect(error.message).toContain("prices.model-a");
    }
  });

  it("yaml syntax error is a config error with line and column", () => {
    const error = failure(() =>
      loadProjectRules(fixture("project-syntax-error.yaml"), OPTIONS),
    );
    expect(error.exitCode).toBe(5);
    expect(error.file).toContain("project-syntax-error.yaml");
    expect(error.line).toBeGreaterThanOrEqual(1);
    expect(error.column).toBeGreaterThanOrEqual(1);
    expect(error.message).toMatch(/\b\d+:\d+\b|line \d+/);
  });

  it("on_unavailable outside the three values fails", () => {
    const error = failure(() =>
      validateProjectRules(withKey("on_unavailable", "ignore"), FILE, OPTIONS),
    );
    expect(error.message).toContain("on_unavailable");
    for (const allowed of ["nearest-higher", "nearest-lower", "fail"]) {
      expect(error.message).toContain(allowed);
    }
  });

  it.each(["nearest-higher", "nearest-lower", "fail"])(
    "on_unavailable %s is accepted",
    (value) => {
      const rules = validateProjectRules(
        withKey("on_unavailable", value),
        FILE,
        OPTIONS,
      );
      expect(rules.on_unavailable).toBe(value);
    },
  );

  it("unknown top-level key fails naming the key", () => {
    const error = failure(() =>
      validateProjectRules(withKey("surprise", 1), FILE, OPTIONS),
    );
    expect(error.message).toContain("surprise");
  });

  it("wrong schema identifier fails", () => {
    const error = failure(() =>
      validateProjectRules({ schema: "aidlc-models/v2" }, FILE, OPTIONS),
    );
    expect(error.message).toContain("schema");
  });

  it("model id outside the pattern in a client profile fails naming the id", () => {
    const error = failure(() =>
      validateProjectRules(
        withKey("clients", {
          "client-x": {
            tiers: {
              deep: { models: ["bad id;"] },
              standard: { models: ["model-a"] },
              fast: { models: ["model-b"] },
            },
          },
        }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("bad id;");
  });
});
