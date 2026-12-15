// EN: Tests of the model stage of a custom verifier (story custom-verifier-registry AC-4): stage `verify.<id>` with the
// EN: default tier standard, an override in `model-selection.yaml`, the coverage check and the run capture stage.
// RU: Тесты стадии модели пользовательского верификатора (история custom-verifier-registry AC-4): стадия `verify.<id>` с
// RU: уровнем standard по умолчанию, переопределение в `model-selection.yaml`, проверка покрытия и стадия захвата запуска.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PROJECT_REL,
  cleanupTempDirs,
  makeRoot,
  parseJson,
  patchIn,
  runIn,
} from "../cli/test-helpers.js";
import { stageOfAgentType } from "../runs/capture.js";
import {
  loadBuiltinCatalogue,
  stageDefault,
  withCustomVerifierStages,
} from "./catalogue.js";
import { checkCoverage } from "./coverage.js";
import { CATALOGUE_FILE, ROOT } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const PERF = {
  id: "performance",
  agent: "aidlc-performance-reviewer",
  description: "Performance review",
};
const REGISTRY = `verifiers:\n  - { id: performance, agent: aidlc-performance-reviewer, description: Performance review }\n`;

function put(root: string, path: string, text: string): void {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

describe("catalogue with a custom verifier", () => {
  it("adds verify.<id> with the default tier standard", () => {
    const root = makeRoot();
    put(root, "memory-bank/verification.yaml", REGISTRY);
    const catalogue = loadBuiltinCatalogue(root);
    expect(catalogue.stages["verify.performance"]).toEqual({
      tier: "standard",
    });
    expect(stageDefault(catalogue, "verify.performance", "high")?.tier).toBe(
      "standard",
    );
  });

  it("leaves the catalogue unchanged without a registry", () => {
    const root = makeRoot();
    expect(loadBuiltinCatalogue(root).stages["verify.performance"]).toBe(
      undefined,
    );
  });

  it("keeps a stage the catalogue already declares", () => {
    const base = loadBuiltinCatalogue(makeRoot());
    const declared = {
      ...base,
      stages: {
        ...base.stages,
        "verify.performance": { tier: "deep" as const },
      },
    };
    expect(
      withCustomVerifierStages(declared, [PERF]).stages["verify.performance"],
    ).toEqual({ tier: "deep" });
  });

  it("resolves the stage, and model-selection.yaml overrides its tier", async () => {
    const root = makeRoot();
    put(root, "memory-bank/verification.yaml", REGISTRY);
    const argv = ["resolve", "--stage", "verify.performance", "--json"];
    const plain = parseJson((await runIn(root, argv)).stdout);
    expect(plain["stage"]).toBe("verify.performance");
    expect(plain["tier"]).toBe("standard");
    patchIn(
      root,
      PROJECT_REL,
      "stages:\n",
      "stages:\n  verify.performance: { tier: deep }\n",
    );
    const overridden = await runIn(root, argv);
    expect(overridden.code).toBe(0);
    expect(parseJson(overridden.stdout)["tier"]).toBe("deep");
  });

  it("without the registry the stage is unknown", async () => {
    const root = makeRoot();
    const result = await runIn(root, [
      "resolve",
      "--stage",
      "verify.performance",
      "--json",
    ]);
    expect(result.code).not.toBe(0);
  });
});

describe("coverage of a custom verifier", () => {
  it("reports no orphan or missing key for the custom stage", () => {
    const root = makeRoot();
    put(root, "memory-bank/verification.yaml", REGISTRY);
    const catalogue = loadBuiltinCatalogue(root);
    const result = checkCoverage({ root, catalogue });
    expect(result.orphans).not.toContain("verify.performance");
    expect(result.missing).not.toContain("verify.performance");
  });

  it("maps the agent definition of the custom verifier", () => {
    const root = makeRoot();
    put(root, "memory-bank/verification.yaml", REGISTRY);
    put(root, ".claude/agents/aidlc-performance-reviewer.md", "---\n---\n");
    const result = checkCoverage({
      root,
      catalogue: loadBuiltinCatalogue(root),
    });
    expect(result.unmapped).not.toContain(
      ".claude/agents/aidlc-performance-reviewer.md",
    );
  });

  it("the repository itself stays fully covered", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    const result = checkCoverage({ root: ROOT, catalogue });
    expect(result.missing).toEqual([]);
    expect(result.orphans).toEqual([]);
    expect(CATALOGUE_FILE).toContain("model-catalog.yaml");
  });
});

describe("run capture stage", () => {
  it("maps built-in agents through the fixed table and custom agents through the registry", () => {
    expect(stageOfAgentType("aidlc-security-verifier")).toBe(
      "verify.security-verifier",
    );
    expect(stageOfAgentType(PERF.agent)).toBeUndefined();
    expect(stageOfAgentType(PERF.agent, [PERF])).toBe("verify.performance");
    expect(stageOfAgentType("unknown-agent", [PERF])).toBeUndefined();
  });
});
