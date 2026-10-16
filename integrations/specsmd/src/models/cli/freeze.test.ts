import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { serializeAssignment } from "../resolve/resolve.js";
import {
  PROJECT_REL,
  TDD_STAGES,
  assignmentFile,
  boltFile,
  cleanupTempDirs,
  makeRoot,
  parseJson,
  patchIn,
  runIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

type Entry = Record<string, unknown>;

function frozenOf(root: string, id: string): Record<string, unknown> {
  return parseJson(readFileSync(assignmentFile(root, id), "utf8"));
}

describe("freeze command", () => {
  it("freeze writes the assignment of the bolt", async () => {
    const root = makeRoot();
    const bolt = readFileSync(boltFile(root, "alpha"), "utf8");
    const run = await runIn(root, ["freeze", "--bolt", "alpha"]);
    expect(run.code).toBe(0);
    expect(run.stdout).toContain("assignment.json");
    expect(run.stdout).toContain(String(TDD_STAGES.length));
    const text = readFileSync(assignmentFile(root, "alpha"), "utf8");
    const frozen = parseJson(text);
    expect(frozen["schema"]).toBe("aidlc-model-assignment/v1");
    expect(frozen["bolt"]).toBe("alpha");
    expect(text).toBe(
      serializeAssignment(
        frozen as unknown as Parameters<typeof serializeAssignment>[0],
      ),
    );
    const stages = frozen["stages"] as Record<string, Entry>;
    expect(Object.keys(stages).sort()).toEqual([...TDD_STAGES]);
    for (const [stage, entry] of Object.entries(stages)) {
      expect(entry["stage"], stage).toBe(stage);
      expect(entry["complexity"], stage).toEqual({
        level: "high",
        source: "override",
      });
      if (stage !== "construction.tdd.report") {
        expect(entry["tier"], stage).toBe("deep");
        expect(entry["model"], stage).toBe("model-d");
      }
    }
    expect(stages["construction.tdd.report"]?.["tier"]).toBe("fast");
    expect(stages["construction.tdd.report"]?.["model"]).toBe("model-a");
    expect(readFileSync(boltFile(root, "alpha"), "utf8")).toBe(bolt);

    const json = await runIn(makeRoot(), [
      "freeze",
      "--bolt",
      "alpha",
      "--json",
    ]);
    expect(json.code).toBe(0);
    const envelope = parseJson(json.stdout);
    expect(envelope["bolt"]).toBe("alpha");
    expect(envelope["file"]).toBe(
      "memory-bank/bolts/alpha/models/assignment.json",
    );
    expect(envelope["stages"]).toEqual([...TDD_STAGES]);
  });

  it("freeze uses the legacy executor pin", async () => {
    const root = makeRoot();
    const run = await runIn(root, ["freeze", "--bolt", "legacy-planned"]);
    expect(run.code).toBe(0);
    const stages = frozenOf(root, "legacy-planned")["stages"] as Record<
      string,
      Entry
    >;
    expect(Object.keys(stages).sort()).toEqual([...TDD_STAGES]);
    for (const [stage, entry] of Object.entries(stages)) {
      expect(entry["model"], stage).toBe("model-c");
      expect((entry["provenance"] as Entry)["model"], stage).toBe(
        "pin(legacy)",
      );
    }
    const resolved = await runIn(root, [
      "resolve",
      "--stage",
      "verify.implementer",
      "--bolt",
      "legacy-planned",
      "--json",
    ]);
    expect(resolved.code).toBe(0);
    const parsed = parseJson(resolved.stdout);
    expect(parsed["source"]).toBe("frozen");
    expect(parsed["model"]).toBe("model-c");
  });

  it("second freeze exits 5 unless forced", async () => {
    const root = makeRoot();
    const first = await runIn(root, ["freeze", "--bolt", "rubric-bolt"]);
    expect(first.code).toBe(0);
    const file = assignmentFile(root, "rubric-bolt");
    const before = readFileSync(file, "utf8");
    patchIn(
      root,
      PROJECT_REL,
      "construction.tdd.plan: { tier: deep }",
      "construction.tdd.plan: { tier: fast }",
    );
    const again = await runIn(root, ["freeze", "--bolt", "rubric-bolt"]);
    expect(again.code).toBe(5);
    expect(again.stderr).toContain("assignment.json");
    expect(readFileSync(file, "utf8")).toBe(before);
    const forced = await runIn(root, [
      "freeze",
      "--bolt",
      "rubric-bolt",
      "--force",
    ]);
    expect(forced.code).toBe(0);
    const after = readFileSync(file, "utf8");
    expect(after).not.toBe(before);
    const stages = parseJson(after)["stages"] as Record<string, Entry>;
    expect(stages["construction.tdd.plan"]?.["tier"]).toBe("fast");
  });

  it("failing stage exits 3 and writes nothing", async () => {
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
    const run = await runIn(root, ["freeze", "--bolt", "rubric-bolt"]);
    expect(run.code).toBe(3);
    expect(run.stderr).toContain("verify.implementer");
    const file = assignmentFile(root, "rubric-bolt");
    expect(existsSync(file)).toBe(false);
    if (existsSync(dirname(file))) {
      expect(readdirSync(dirname(file))).toEqual([]);
    }
  });

  it("missing bolt and invalid id exit 5", async () => {
    const root = makeRoot();
    const missing = await runIn(root, ["freeze", "--bolt", "no-such-bolt"]);
    expect(missing.code).toBe(5);
    expect(missing.stderr).toContain("no-such-bolt");
    const invalid = await runIn(root, ["freeze", "--bolt", "a/../b"]);
    expect(invalid.code).toBe(5);
    const usage = await runIn(root, ["freeze"]);
    expect(usage.code).toBe(2);
  });
});
