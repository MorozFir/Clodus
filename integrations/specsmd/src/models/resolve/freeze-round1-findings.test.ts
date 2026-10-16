import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { contextFor, loadBolt, loadLayers } from "../cli/context.js";
import {
  assignmentFile,
  cleanupTempDirs,
  makeRoot,
  rejected,
  runIn,
  writeIn,
} from "../cli/test-helpers.js";
import { ModelConfigError } from "../config/errors.js";
import { freezeBolt } from "./freeze.js";

afterEach(cleanupTempDirs);

describe("freeze round 1 findings", () => {
  it("f-dae8af43b826 failing creation of the models directory is a configuration error naming the target", async () => {
    const root = makeRoot();
    writeIn(root, "memory-bank/bolts/alpha/models", "not a directory");
    const layers = loadLayers(root);
    const base = contextFor(layers);
    const bolt = await loadBolt(layers, base, "alpha");
    const error = await rejected(() =>
      freezeBolt({
        ...base,
        bolt: bolt.models,
        boltDir: bolt.dir,
        boltId: bolt.id,
        boltType: bolt.type,
      }),
    );
    expect(error).toBeInstanceOf(ModelConfigError);
    const failure = error as ModelConfigError;
    expect(failure.message).toContain(join(bolt.dir, "models"));
    expect(failure.cause).toBeInstanceOf(Error);
    expect(readFileSync(join(bolt.dir, "models"), "utf8")).toBe(
      "not a directory",
    );
  });

  it("f-dae8af43b826 the same failure through the command exits 5 and not 1", async () => {
    const root = makeRoot();
    writeIn(root, "memory-bank/bolts/alpha/models", "not a directory");
    const run = await runIn(root, ["freeze", "--bolt", "alpha", "--force"]);
    expect(run.code).toBe(5);
    expect(run.stderr).not.toContain("internal error");
    expect(() => readFileSync(assignmentFile(root, "alpha"))).toThrow();
  });
});
