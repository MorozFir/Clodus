// EN: Tests of `aidlc-gate lock --bolt <id> --upstream <ref> --approved-by <name>` through the CLI
// EN: (story upstream-lock-epoch, AC-1, AC-3, AC-4, AC-6): phases, refusals, state and the files the command writes.
// RU: Тесты `aidlc-gate lock --bolt <id> --upstream <ref> --approved-by <name>` через CLI
// RU: (история upstream-lock-epoch, AC-1, AC-3, AC-4, AC-6): фазы, отказы, состояние и файлы, которые пишет команда.
import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { Phase } from "./types.js";
import {
  BOLT,
  passing,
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
const NEW_FILE = "src/new.test.ts";
const NAMES = ["splits by heading", "joins parts"];

type Change = string | null;

function output(run: GateRun): string {
  return `${run.stdout}\n${run.stderr}`;
}

// EN: Commits `upstream` on a branch, returns to the previous branch and writes `merged` into the work tree.
// RU: Коммитит `upstream` в ветке, возвращается в прежнюю ветку и записывает `merged` в рабочее дерево.
function mergeUpstream(
  project: Project,
  upstream: Record<string, Change>,
  merged: Record<string, Change> = upstream,
): string {
  const start = project.git("rev-parse", "--abbrev-ref", "HEAD");
  project.git("checkout", "-q", "-b", REF);
  for (const [path, content] of Object.entries(upstream)) {
    if (content === null) {
      project.git("rm", "-q", "--", path);
    } else {
      project.write({ [path]: content });
      project.git("add", "--", path);
    }
  }
  project.git("commit", "-q", "--allow-empty", "-m", "upstream");
  project.git("checkout", "-q", start);
  for (const [path, content] of Object.entries(merged)) {
    if (content === null) {
      rmSync(join(project.root, path), { force: true });
    } else {
      project.write({ [path]: content });
    }
  }
  return project.git("rev-parse", REF);
}

async function locked(phase: Phase = "implementing"): Promise<Project> {
  const project = new Project();
  await project.toLocked();
  project.patchState((state) => {
    state.phase = phase;
  });
  return project;
}

function files(root: string, dir: string): string[] {
  const result: string[] = [];
  for (const name of readdirSync(join(root, dir)).sort()) {
    const path = `${dir}/${name}`;
    if (statSync(join(root, path)).isDirectory()) {
      result.push(...files(root, path));
    } else {
      result.push(path);
    }
  }
  return result;
}

function upstreamLock(project: Project, ref = REF): Promise<GateRun> {
  return project.run(
    "lock",
    "--bolt",
    BOLT,
    "--upstream",
    ref,
    "--approved-by",
    "hana",
  );
}

const ADDED = {
  [NEW_FILE]: testSource(["fresh test"]),
  [TEST_FILE]: testSource([...NAMES, "extra part"]),
};

describe("aidlc-gate lock --upstream", () => {
  it("writes the upstream epoch in implementing and logs one lock event without moving the phase", async () => {
    const project = await locked("implementing");
    const commit = mergeUpstream(project, ADDED);
    const before = project.state();
    const run = await upstreamLock(project);
    expect(run.code, output(run)).toBe(0);
    expect(run.json["epoch"]).toBe(2);
    expect(run.json["kind"]).toBe("upstream");
    expect(run.json["ref"]).toBe(REF);
    expect(run.json["commit"]).toBe(commit);
    expect(run.json["files"]).toEqual([NEW_FILE, TEST_FILE]);
    const lock = project.readJson(LOCK);
    expect(lock["epoch"]).toBe(2);
    expect(lock["amendments"]).toEqual([
      {
        epoch: 2,
        kind: "upstream",
        ref: REF,
        commit,
        approved_by: "hana",
        files: [NEW_FILE, TEST_FILE],
      },
    ]);
    const after = project.state();
    expect(after.phase).toBe("implementing");
    expect(after.lock_epoch).toBe(2);
    expect(after.lock_pending).toBe(before.lock_pending);
    expect(after.history).toHaveLength(before.history.length + 1);
    const event = after.history.at(-1);
    expect(event?.event).toBe("lock");
    expect(event?.detail).toContain("epoch 2");
    expect(event?.detail).toContain(REF);
    expect({ ...after, lock_epoch: 0, history: [] }).toEqual({
      ...before,
      lock_epoch: 0,
      history: [],
    });
  });

  it("writes the upstream epoch in awaiting-human and keeps the escalation", async () => {
    const project = await locked("awaiting-human");
    mergeUpstream(project, ADDED);
    const before = project.state();
    const run = await upstreamLock(project);
    expect(run.code, output(run)).toBe(0);
    const after = project.state();
    expect(after.phase).toBe("awaiting-human");
    expect(after.lock_epoch).toBe(2);
    expect(after.escalation).toEqual(before.escalation);
    expect(project.readJson(LOCK)["epoch"]).toBe(2);
  });

  it("changes only test-lock.json and state.json and writes no conflict, finding or gate report", async () => {
    const project = await locked("implementing");
    mergeUpstream(project, ADDED);
    const listing = files(project.root, V);
    const lockBefore = project.read(LOCK);
    const run = await upstreamLock(project);
    expect(run.code, output(run)).toBe(0);
    expect(project.read(LOCK)).not.toBe(lockBefore);
    expect(files(project.root, V)).toEqual(listing);
    expect(project.exists(`${V}/conflicts.json`)).toBe(false);
    expect(project.exists(`${V}/findings.json`)).toBe(false);
  });

  it("lets the next green gate pass after the upstream epoch", async () => {
    const project = await locked("locking");
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "tests",
      "--approved-by",
      "hana",
    );
    mergeUpstream(project, ADDED);
    const run = await upstreamLock(project);
    expect(run.code, output(run)).toBe(0);
    project.setTests(
      [
        ...NAMES.map((name) => passing(name)),
        passing("extra part"),
        passing("fresh test", NEW_FILE),
      ],
      0,
    );
    const green = await project.run("green", "--bolt", BOLT);
    expect(green.code, output(green)).toBe(0);
    expect(project.state().phase).toBe("verifying");
  });
});

describe("aidlc-gate lock --upstream refusals", () => {
  function refused(project: Project, run: GateRun, code: number): void {
    expect(output(run)).not.toMatch(/unknown option/i);
    expect(run.code, output(run)).toBe(code);
    expect(project.read(LOCK)).toBe(lockSnapshot.get(project));
    expect(project.read(STATE)).toBe(stateSnapshot.get(project));
  }
  const lockSnapshot = new WeakMap<Project, string>();
  const stateSnapshot = new WeakMap<Project, string>();

  function remember(project: Project): void {
    lockSnapshot.set(project, project.read(LOCK));
    stateSnapshot.set(project, project.read(STATE));
  }

  it("refuses an added file absent from the ref with exit 3 and leaves test-lock.json and state.json byte-identical", async () => {
    const project = await locked();
    mergeUpstream(project, { [TEST_FILE]: ADDED[TEST_FILE] }, ADDED);
    remember(project);
    const run = await upstreamLock(project);
    refused(project, run, 3);
    expect(output(run)).toContain(NEW_FILE);
  });

  it("refuses a removed file present in the ref and an added file with other content, one entry per file", async () => {
    const project = await locked();
    mergeUpstream(
      project,
      { "src/other.test.ts": testSource(["same"]) },
      { "src/other.test.ts": testSource(["different"]), [TEST_FILE]: null },
    );
    remember(project);
    const run = await upstreamLock(project);
    refused(project, run, 3);
    const text = output(run);
    expect(text).toContain("src/other.test.ts");
    expect(text).toContain(TEST_FILE);
  });

  it("refuses an unknown ref with exit 2 naming the ref", async () => {
    const project = await locked();
    remember(project);
    const run = await upstreamLock(project, "no-such-ref");
    refused(project, run, 2);
    expect(output(run)).toContain("no-such-ref");
  });

  it("refuses a ref that starts with a dash with exit 2 naming the ref", async () => {
    const project = await locked();
    mergeUpstream(project, ADDED);
    remember(project);
    const run = await project.run(
      "lock",
      "--bolt",
      BOLT,
      "--upstream=--evil-ref",
      "--approved-by",
      "hana",
    );
    refused(project, run, 2);
    expect(output(run)).toContain("--evil-ref");
  });

  it("refuses when there is no lock with exit 3 naming the missing lock", async () => {
    const project = await locked();
    mergeUpstream(project, ADDED);
    project.patchState((state) => {
      state.lock_epoch = 0;
    });
    remember(project);
    rmSync(join(project.root, LOCK));
    const run = await upstreamLock(project);
    expect(output(run)).not.toMatch(/unknown option/i);
    expect(run.code, output(run)).toBe(3);
    expect(output(run)).toMatch(/lock/i);
    expect(project.exists(LOCK)).toBe(false);
    expect(project.read(STATE)).toBe(stateSnapshot.get(project));
  });

  it("refuses in planning, test-authoring, locking, verifying and reporting with the phase error and keeps the phase", async () => {
    const project = await locked();
    mergeUpstream(project, ADDED);
    for (const phase of [
      "planning",
      "test-authoring",
      "locking",
      "verifying",
      "reporting",
    ] as const) {
      project.patchState((state) => {
        state.phase = phase;
      });
      remember(project);
      const run = await upstreamLock(project);
      expect(output(run), phase).not.toMatch(/unknown option/i);
      expect(run.code, `${phase}: ${output(run)}`).toBe(2);
      expect(output(run), phase).toContain(`not allowed in phase ${phase}`);
      expect(project.read(LOCK), phase).toBe(lockSnapshot.get(project));
      expect(project.read(STATE), phase).toBe(stateSnapshot.get(project));
    }
  });

  it("refuses --upstream without --approved-by with exit 2", async () => {
    const project = await locked();
    mergeUpstream(project, ADDED);
    remember(project);
    const run = await project.run("lock", "--bolt", BOLT, "--upstream", REF);
    refused(project, run, 2);
    expect(output(run)).toContain("--approved-by");
  });

  it("refuses --approved-by without --upstream with exit 2", async () => {
    const project = await locked();
    remember(project);
    const run = await project.run(
      "lock",
      "--bolt",
      BOLT,
      "--approved-by",
      "hana",
    );
    refused(project, run, 2);
    expect(output(run)).toContain("--upstream");
  });

  it("refuses an empty change set with exit 3 and writes nothing", async () => {
    const project = await locked();
    mergeUpstream(project, {});
    remember(project);
    const run = await upstreamLock(project);
    refused(project, run, 3);
    expect(output(run)).toMatch(/nothing to re-lock/);
    expect(readFileSync(join(project.root, LOCK), "utf8")).toBe(
      lockSnapshot.get(project),
    );
  });
});
