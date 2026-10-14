// EN: Repro test of round 2 for `aidlc-gate lock --upstream`: an ambiguous ref with core.warnAmbiguousRefs disabled
// EN: (f-81735e3a3763, f-e261cf5719e2).
// RU: Репро-тест раунда 2 для `aidlc-gate lock --upstream`: неоднозначная ссылка при отключенном core.warnAmbiguousRefs
// RU: (f-81735e3a3763, f-e261cf5719e2).
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { BOLT, Project, testSource, type GateRun } from "./test-helpers.js";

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

describe("aidlc-gate lock --upstream round 2", () => {
  it("refuses an ambiguous ref with exit 2 although warnAmbiguousRefs is false and writes nothing", async () => {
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
    project.git("config", "core.warnAmbiguousRefs", "false");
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
