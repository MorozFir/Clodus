import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  boltFile,
  cleanupTempDirs,
  makeRoot,
  parseJson,
  runIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const IMPLEMENT = "construction.ddd.implement";

function provenanceOf(stdout: string): Record<string, string> {
  return parseJson(stdout)["provenance"] as Record<string, string>;
}

describe("legacy executor pin", () => {
  it("resolve uses the legacy executor with provenance pin(legacy)", async () => {
    const root = makeRoot();
    const run = await runIn(root, [
      "resolve",
      "--stage",
      IMPLEMENT,
      "--bolt",
      "legacy-planned",
      "--json",
    ]);
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed["model"]).toBe("model-c");
    expect(parsed["notes"]).toEqual([]);
    const provenance = provenanceOf(run.stdout);
    expect(provenance["model"]).toBe("pin(legacy)");
    expect(provenance["tier"]).toBe("catalogue");
    expect(provenance["effort"]).toBe("tier_effort");
    const other = await runIn(root, [
      "resolve",
      "--stage",
      "verify.security-verifier",
      "--bolt",
      "legacy-planned",
      "--json",
    ]);
    expect(other.code).toBe(0);
    expect(parseJson(other.stdout)["model"]).toBe("model-c");
    expect(provenanceOf(other.stdout)["model"]).toBe("pin(legacy)");
  });

  it("models.pin wins over executor and doctor warns", async () => {
    const root = makeRoot();
    const run = await runIn(root, [
      "resolve",
      "--stage",
      IMPLEMENT,
      "--bolt",
      "both-fields",
      "--json",
    ]);
    expect(run.code).toBe(0);
    expect(parseJson(run.stdout)["model"]).toBe("model-d");
    expect(provenanceOf(run.stdout)["model"]).toBe("pin");
    const doctor = await runIn(root, ["doctor", "--json"]);
    expect(doctor.code).toBe(0);
    expect(parseJson(doctor.stdout)["warnings"]).toContain(
      "bolt both-fields: executor ignored, models.pin wins",
    );
    const plain = await runIn(root, ["doctor"]);
    expect(plain.stderr).toContain(
      "bolt both-fields: executor ignored, models.pin wins",
    );
  });

  it("executor outside the models of the client is ignored with a note", async () => {
    const root = makeRoot();
    const run = await runIn(root, [
      "resolve",
      "--stage",
      IMPLEMENT,
      "--bolt",
      "unknown-exec",
      "--json",
    ]);
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed["model"]).toBe("model-b");
    expect(parsed["notes"]).toEqual([
      "ignored: executor model-z (not a model of client client-a)",
    ]);
    expect(provenanceOf(run.stdout)["model"]).toBe("profile");
  });

  it("completed bolt with executor is never rewritten", async () => {
    const root = makeRoot();
    const names = [
      "done-bolt",
      "legacy-planned",
      "both-fields",
      "unknown-exec",
    ];
    const before = names.map((name) =>
      readFileSync(boltFile(root, name), "utf8"),
    );
    const commands = [
      ["resolve", "--stage", IMPLEMENT, "--bolt", "done-bolt"],
      ["resolve", "--stage", IMPLEMENT, "--bolt", "legacy-planned", "--json"],
      ["doctor"],
      ["freeze", "--bolt", "done-bolt"],
      ["freeze", "--bolt", "legacy-planned", "--force"],
    ];
    for (const argv of commands) {
      const run = await runIn(root, argv);
      expect(run.code, argv.join(" ")).toBe(0);
    }
    const after = names.map((name) =>
      readFileSync(boltFile(root, name), "utf8"),
    );
    expect(after).toEqual(before);
    expect(after[0]).toContain("executor: model-z");
    const doctor = await runIn(root, ["doctor", "--json"]);
    const warnings = parseJson(doctor.stdout)["warnings"] as string[];
    expect(warnings.some((item) => item.includes("done-bolt"))).toBe(false);
  });

  it("resolve help documents the legacy executor rule", async () => {
    const root = makeRoot();
    const help = await runIn(root, ["resolve", "--help"]);
    expect(help.code).toBe(0);
    expect(help.stdout).toContain("executor");
    expect(help.stdout).toContain("--stage");
    expect(help.stdout).toContain("--bolt");
  });
});
