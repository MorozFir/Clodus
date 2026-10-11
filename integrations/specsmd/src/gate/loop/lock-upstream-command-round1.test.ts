// EN: Repro tests of round 1 for `aidlc-gate lock --upstream`: removal of a bolt-authored file (f-9b4874ce9c46)
// EN: and an ambiguous ref (f-ca961a998f04).
// RU: Репро-тесты раунда 1 для `aidlc-gate lock --upstream`: удаление файла, созданного болтом (f-9b4874ce9c46),
// RU: и неоднозначная ссылка (f-ca961a998f04).
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT,
  Project,
  TEST_FILE,
  testSource,
  type GateRun,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const V = `memory-bank/bolts/${BOLT}/verification`;
const LOCK = `${V}/test-lock.json`;
const STATE = `${V}/state.json`;
const REF = "base-line";

function output(run: GateRun): string {
  return `${run.stdout}\n${run.stderr}`;
}

async function locked(): Promise<Project> {
  const project = new Project();
  await project.toLocked();
  project.patchState((state) => {
    state.phase = "implementing";
  });
  return project;
}

function upstreamLock(project: Project): Promise<GateRun> {
  return project.run(
    "lock",
    "--bolt",
    BOLT,
    "--upstream",
    REF,
    "--approved-by",
    "hana",
  );
}

describe("aidlc-gate lock --upstream round 1", () => {
  it("refuses a removed locked file that was authored after the base commit and is absent from the ref with exit 3", async () => {
    const project = await locked();
    const base = project.state().base_commit;
    expect(project.git("ls-tree", "-r", "--name-only", base)).not.toContain(
      TEST_FILE,
    );
    const upstream = project.git(
      "commit-tree",
      `${base}^{tree}`,
      "-p",
      base,
      "-m",
      "upstream",
    );
    project.git("branch", REF, upstream);
    rmSync(join(project.root, TEST_FILE));
    const lockBefore = project.read(LOCK);
    const stateBefore = project.read(STATE);
    const run = await upstreamLock(project);
    expect(run.code, output(run)).toBe(3);
    expect(output(run)).toContain(TEST_FILE);
    expect(output(run)).toContain("base commit");
    expect(project.read(LOCK)).toBe(lockBefore);
    expect(project.read(STATE)).toBe(stateBefore);
  });

  it("refuses an ambiguous ref with exit 2 naming the ref and writes nothing", async () => {
    const project = await locked();
    project.write({ "src/new.test.ts": testSource(["fresh test"]) });
    project.git("add", "--", "src/new.test.ts");
    const tree = project.git("write-tree");
    const upstream = project.git(
      "commit-tree",
      tree,
      "-p",
      "HEAD",
      "-m",
      "upstream",
    );
    project.git("reset", "-q", "--", "src/new.test.ts");
    project.git("branch", REF, upstream);
    project.git("tag", REF, "HEAD");
    const lockBefore = project.read(LOCK);
    const stateBefore = project.read(STATE);
    const run = await upstreamLock(project);
    expect(run.code, output(run)).toBe(2);
    expect(output(run)).toContain(REF);
    expect(output(run)).toContain("ambiguous");
    expect(project.read(LOCK)).toBe(lockBefore);
    expect(project.read(STATE)).toBe(stateBefore);
  });
});
