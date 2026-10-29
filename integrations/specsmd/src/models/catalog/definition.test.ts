import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBuiltinCatalogue } from "./catalogue.js";
import {
  ROLE_PREFIX,
  readDefinitionModel,
  resolveFromDefinition,
  roleStageKey,
} from "./definition.js";
import { AGENTS_DIR, ROLE_MODELS, ROOT } from "./test-helpers.js";

describe("definition fallback", () => {
  it("verify roles resolve to their definition model at medium", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    const expected: Record<string, [string, string, string]> = {
      "verify.test-author": ["opus", "deep", "medium"],
      "verify.implementer": ["sonnet", "standard", "medium"],
      "verify.security-verifier": ["opus", "deep", "high"],
      "verify.functional-verifier": ["opus", "deep", "medium"],
      "verify.edge-case-auditor": ["opus", "deep", "medium"],
      "verify.finding-refuter": ["opus", "deep", "high"],
    };
    expect(Object.keys(expected)).toHaveLength(6);
    for (const [stage, [model, tier, effort]] of Object.entries(expected)) {
      expect(
        resolveFromDefinition(catalogue, stage, "medium", {
          agentsDir: AGENTS_DIR,
        }),
        stage,
      ).toEqual({ stage, tier, effort, model, source: "definition" });
    }
  });

  it("role name maps to the verify stage key", () => {
    expect(ROLE_PREFIX).toBe("aidlc-");
    expect(roleStageKey("aidlc-test-author")).toBe("verify.test-author");
    for (const role of Object.keys(ROLE_MODELS)) {
      expect(roleStageKey(role)).toBe(`verify.${role.slice(6)}`);
    }
  });

  it("definition model is read from the role frontmatter", () => {
    for (const [role, model] of Object.entries(ROLE_MODELS)) {
      expect(readDefinitionModel(AGENTS_DIR, roleStageKey(role))).toBe(model);
    }
  });

  it("missing role definition yields null", () => {
    const dir = mkdtempSync(join(tmpdir(), "catalog-agents-"));
    expect(readDefinitionModel(dir, "verify.test-author")).toBeNull();
  });

  it("definition without a model line yields null", () => {
    const dir = mkdtempSync(join(tmpdir(), "catalog-agents-"));
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "aidlc-implementer.md"),
      "---\nname: aidlc-implementer\n---\nBody\n",
    );
    expect(readDefinitionModel(dir, "verify.implementer")).toBeNull();
  });

  it("stage outside verify has no definition fallback", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    for (const stage of [
      "master.route",
      "construction.tdd.plan",
      "operations.build",
    ]) {
      expect(
        resolveFromDefinition(catalogue, stage, "medium", {
          agentsDir: AGENTS_DIR,
        }),
        stage,
      ).toBeNull();
    }
  });

  it("stage key cannot escape the definitions directory", () => {
    expect(readDefinitionModel(AGENTS_DIR, "verify.../../package")).toBeNull();
  });
});
