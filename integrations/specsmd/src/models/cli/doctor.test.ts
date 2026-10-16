import { afterEach, describe, expect, it } from "vitest";
import {
  LEVELS,
  PERSONAL_REL,
  PROJECT_REL,
  STAGES,
  cleanupTempDirs,
  makeRoot,
  parseJson,
  patchIn,
  removeIn,
  runIn,
  writeIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

interface Row {
  stage: string;
  level: string;
  tier: string;
  model: string;
  effort: string;
  flags: string[];
  notes: string[];
  error?: string | null;
}

function rowsOf(stdout: string): Row[] {
  return parseJson(stdout)["rows"] as Row[];
}

function warningsOf(stdout: string): string[] {
  return parseJson(stdout)["warnings"] as string[];
}

function rowOf(rows: Row[], stage: string, level: string): Row {
  const row = rows.find((item) => item.stage === stage && item.level === level);
  if (row === undefined) {
    return expect.fail(`no row for ${stage} at ${level}`);
  }
  return row;
}

describe("doctor command", () => {
  it("doctor prints every stage and level with deciding layer", async () => {
    const root = makeRoot();
    const json = await runIn(root, ["doctor", "--json"]);
    expect(json.code).toBe(0);
    const envelope = parseJson(json.stdout);
    expect(envelope["ok"]).toBe(true);
    expect(envelope["exit_code"]).toBe(0);
    const rows = rowsOf(json.stdout);
    expect(rows.map((row) => `${row.stage}/${row.level}`)).toEqual(
      STAGES.flatMap((stage) => LEVELS.map((level) => `${stage}/${level}`)),
    );
    expect(rows).toHaveLength(STAGES.length * 3);
    const expected: [string, string, string, string, string][] = [
      ["construction.ddd.implement", "low", "fast", "model-a", "low"],
      ["construction.ddd.implement", "medium", "standard", "model-b", "medium"],
      ["construction.ddd.implement", "high", "deep", "model-d", "high"],
      ["construction.ddd.test", "low", "deep", "model-d", "high"],
      ["construction.tdd.plan", "low", "deep", "model-d", "high"],
      ["master.route", "medium", "fast", "model-a", "low"],
      ["verify.security-verifier", "low", "deep", "model-d", "high"],
    ];
    for (const [stage, level, tier, model, effort] of expected) {
      const row = rowOf(rows, stage, level);
      expect(row.tier, `${stage}/${level}`).toBe(tier);
      expect(row.model, `${stage}/${level}`).toBe(model);
      expect(row.effort, `${stage}/${level}`).toBe(effort);
      expect(row.flags, `${stage}/${level}`).toEqual([]);
    }
    const plain = await runIn(root, ["doctor"]);
    expect(plain.code).toBe(0);
    for (const stage of STAGES) {
      const lines = plain.stdout
        .split("\n")
        .filter((line) => line.includes(stage));
      expect(lines, stage).toHaveLength(3);
      const layer =
        stage === "construction.tdd.plan"
          ? "tier:project"
          : stage === "construction.ddd.test"
            ? "tier:personal"
            : "tier:catalogue";
      for (const line of lines) {
        expect(line, stage).toContain(layer);
      }
    }
    expect(plain.stdout).toContain("model-d");
  });

  it("fallback rows are flagged and exit 0", async () => {
    const root = makeRoot();
    patchIn(
      root,
      PROJECT_REL,
      "fast: { models: [model-a] }",
      "fast: { unsupported: true }",
    );
    const json = await runIn(root, ["doctor", "--json"]);
    expect(json.code).toBe(0);
    const rows = rowsOf(json.stdout);
    const fell = rowOf(rows, "master.route", "medium");
    expect(fell.flags).toContain("fallback");
    expect(fell.flags).not.toContain("failed");
    expect(fell.tier).toBe("standard");
    expect(fell.model).toBe("model-b");
    expect(fell.error ?? null).toBeNull();
    expect(rowOf(rows, "construction.ddd.test", "medium").flags).toEqual([]);
    expect(rows.every((row) => !row.flags.includes("failed"))).toBe(true);
    const plain = await runIn(root, ["doctor"]);
    expect(plain.code).toBe(0);
    const line = plain.stdout
      .split("\n")
      .find((item) => item.includes("master.route"));
    expect(line).toContain("fallback");
  });

  it("unresolvable rows are flagged and exit 3", async () => {
    const root = makeRoot();
    patchIn(
      root,
      PROJECT_REL,
      "on_unavailable: nearest-higher",
      "on_unavailable: fail",
    );
    patchIn(
      root,
      PROJECT_REL,
      "standard: { models: [model-b, model-c] }",
      "standard: { unsupported: true }",
    );
    const json = await runIn(root, ["doctor", "--json"]);
    expect(json.code).toBe(3);
    const envelope = parseJson(json.stdout);
    expect(envelope["ok"]).toBe(false);
    expect(envelope["exit_code"]).toBe(3);
    const rows = rowsOf(json.stdout);
    expect(rows).toHaveLength(STAGES.length * 3);
    const failed = rowOf(rows, "verify.implementer", "medium");
    expect(failed.flags).toContain("failed");
    expect(failed.error).toContain("verify.implementer");
    expect(failed.error).toContain("standard");
    const fine = rowOf(rows, "master.route", "medium");
    expect(fine.flags).not.toContain("failed");
    expect(fine.model).toBe("model-a");
    const plain = await runIn(root, ["doctor"]);
    expect(plain.code).toBe(3);
    for (const stage of STAGES) {
      expect(plain.stdout, stage).toContain(stage);
    }
    const line = plain.stdout
      .split("\n")
      .find(
        (item) =>
          item.includes("verify.implementer") && item.includes("medium"),
      );
    expect(line).toContain("failed");
  });

  it("configuration error exits 5 without a table", async () => {
    const root = makeRoot();
    patchIn(
      root,
      PROJECT_REL,
      "on_unavailable: nearest-higher",
      "on_unavailable: sometimes",
    );
    const run = await runIn(root, ["doctor"]);
    expect(run.code).toBe(5);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain("model-selection.yaml");
    expect(run.stderr).toContain("on_unavailable");
  });

  it("doctor warns about legacy executor and empty tiers", async () => {
    const root = makeRoot();
    const base = await runIn(root, ["doctor", "--json"]);
    expect(base.code).toBe(0);
    const warnings = warningsOf(base.stdout);
    expect(warnings).toContain(
      "bolt legacy-planned: legacy executor field; use models.pin",
    );
    expect(warnings).toContain(
      "bolt both-fields: executor ignored, models.pin wins",
    );
    expect(warnings).toEqual([...warnings].sort());
    expect(warnings.some((item) => item.includes("done-bolt"))).toBe(false);
    expect(warnings.some((item) => item.includes("has no candidates"))).toBe(
      false,
    );
    const plain = await runIn(root, ["doctor"]);
    expect(plain.code).toBe(0);
    expect(plain.stderr).toContain(
      "bolt legacy-planned: legacy executor field; use models.pin",
    );

    const unsupported = makeRoot();
    patchIn(
      unsupported,
      PROJECT_REL,
      "fast: { models: [model-a] }",
      "fast: { unsupported: true }",
    );
    const emptyTier = await runIn(unsupported, ["doctor", "--json"]);
    expect(emptyTier.code).toBe(0);
    expect(warningsOf(emptyTier.stdout)).toContain(
      "client client-a: tier fast has no candidates",
    );

    const excluded = makeRoot();
    writeIn(
      excluded,
      PERSONAL_REL,
      "schema: aidlc-models-local/v1\nunavailable_models: [model-a]\n",
    );
    const afterExclusion = await runIn(excluded, ["doctor", "--json"]);
    expect(afterExclusion.code).toBe(0);
    expect(warningsOf(afterExclusion.stdout)).toContain(
      "client client-a: tier fast has no candidates",
    );
  });

  it("doctor warns about stale discovery", async () => {
    const root = makeRoot();
    patchIn(
      root,
      PROJECT_REL,
      "clients:\n  client-a:\n",
      "clients:\n  client-a:\n    discovered_at: 2020-01-01T00:00:00Z\n",
    );
    const run = await runIn(root, ["doctor", "--json"]);
    expect(run.code).toBe(0);
    expect(
      warningsOf(run.stdout).some((item) =>
        /^client client-a: discovery is \d+ days old$/.test(item),
      ),
    ).toBe(true);
  });

  it("doctor without layers prints the catalogue-only table", async () => {
    const root = makeRoot();
    removeIn(root, PROJECT_REL);
    removeIn(root, PERSONAL_REL);
    const json = await runIn(root, ["doctor", "--json"]);
    expect(json.code).toBe(0);
    const rows = rowsOf(json.stdout);
    expect(rows).toHaveLength(STAGES.length * 3);
    expect(rows.every((row) => !row.flags.includes("failed"))).toBe(true);
    const implement = rowOf(rows, "construction.ddd.implement", "medium");
    expect(implement.tier).toBe("standard");
    expect(implement.effort).toBe("medium");
    expect(implement.model).toBe("-");
    const role = rowOf(rows, "verify.implementer", "medium");
    expect(role.model).toBe("model-def");
    expect(warningsOf(json.stdout)).toContain(
      "client client-a: no discovered models; run model discovery (model-setup)",
    );
    const plain = await runIn(root, ["doctor"]);
    expect(plain.code).toBe(0);
    for (const stage of STAGES) {
      expect(plain.stdout, stage).toContain(stage);
    }
    expect(plain.stderr).toContain("no discovered models");
  });

  it("client option resolves every row for that client", async () => {
    const root = makeRoot();
    const run = await runIn(root, ["doctor", "--client", "client-b", "--json"]);
    expect(run.code).toBe(0);
    const rows = rowsOf(run.stdout);
    expect(rowOf(rows, "verify.implementer", "high").model).toBe("model-def");
    expect(rowOf(rows, "master.route", "low").model).toBe("-");
    const unknown = await runIn(root, ["doctor", "--client", "client-zz"]);
    expect(unknown.code).toBe(5);
  });
});
