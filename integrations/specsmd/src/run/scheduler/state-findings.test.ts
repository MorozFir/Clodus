// EN: `aidlc-run state` after a resume and with recorded worktrees that are not registered: a resumed run is no longer
// EN: reported lost (findings f-6e776c0e3d47, f-9c93b479b927), and git runs only in worktrees registered in
// EN: `git worktree list` of the root (finding f-7958eb2fbac3).
// RU: `aidlc-run state` после продолжения и с записанными worktree, которые не зарегистрированы: продолженный запуск
// RU: больше не сообщается потерянным (замечания f-6e776c0e3d47, f-9c93b479b927), а git выполняется только в worktree,
// RU: зарегистрированных в `git worktree list` корня (замечание f-7958eb2fbac3).
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
} from "../../shared/test-helpers.js";
import { DEFAULT_LIMITS } from "./limits.js";
import { markCleaned, markFinished, resumeRun, setHandle } from "./state.js";
import {
  A,
  addBoltWorktree,
  B,
  C,
  commitWork,
  fakePorts,
  finishedRun,
  fixedClock,
  INTENT,
  makeTopicRepo,
  resultOf,
  run,
  runEntry,
  writeRunState,
  type StateView,
} from "./test-helpers.js";
import type { ClassifiedRun } from "./types.js";

afterEach(cleanupTempDirs);

const stateOf = async (
  root: string,
  ports = fakePorts().ports,
): Promise<StateView> =>
  resultOf<StateView>(
    await run(root, ["state", "--intent", INTENT, "--json"], ports),
  );

const runOf = (view: StateView, index: number): ClassifiedRun => {
  const found = view.runs.find((item) => item.index === index);
  expect(found, `run ${String(index)}`).toBeDefined();
  return found as ClassifiedRun;
};

const lostRuns = (view: StateView): number[] =>
  view.runs.filter((entry) => entry.status === "lost").map((e) => e.index);

const hinted = (view: StateView): number[] =>
  view.runs.filter((entry) => entry.resume_hint !== null).map((e) => e.index);

// EN: A repository on the topic branch with a registered worktree of `bolt` and one open subagent run in it.
// RU: Репозиторий на ветке topic с зарегистрированным worktree болта `bolt` и одним открытым запуском subagent в нем.
function lostRunRepo(bolt: string): { repo: string; worktree: string } {
  const repo = makeTopicRepo({ [A]: {}, [B]: {} });
  const worktree = addBoltWorktree(repo, bolt);
  writeRunState(repo, [
    runEntry(bolt, {
      backend: "subagent",
      handle: "agent-1",
      worktree,
      branch: `bolt/${bolt}`,
    }),
  ]);
  return { repo, worktree };
}

describe("state after a resume", () => {
  it("f-6e776c0e3d47 loop-state-resume#AC-4 a resumed run closes the run it resumes once the resumed run finished", async () => {
    const { repo } = lostRunRepo(A);
    await resumeRun(
      repo,
      INTENT,
      A,
      {
        backend: "subagent",
        rule: "R1",
        model: "fixture-model",
        effort: null,
        limits: DEFAULT_LIMITS,
      },
      { now: fixedClock },
    );
    await markFinished(repo, INTENT, A, "finished", { now: fixedClock });

    const view = await stateOf(repo);

    expect(view.runs).toHaveLength(2);
    expect(runOf(view, 1)).toMatchObject({ bolt: A, status: "finished" });
    expect(lostRuns(view)).toEqual([]);
    expect(hinted(view)).toEqual([]);
  });

  it("f-6e776c0e3d47 loop-state-resume#AC-4 runs marked cleaned after a resume are not reported lost", async () => {
    const { repo } = lostRunRepo(A);
    await resumeRun(
      repo,
      INTENT,
      A,
      {
        backend: "subagent",
        rule: "R1",
        model: "fixture-model",
        effort: null,
        limits: DEFAULT_LIMITS,
      },
      { now: fixedClock },
    );
    await markFinished(repo, INTENT, A, "finished", { now: fixedClock });
    await markCleaned(repo, INTENT, [0, 1], { now: fixedClock });

    const view = await stateOf(repo);

    expect(lostRuns(view)).toEqual([]);
    expect(hinted(view)).toEqual([]);
    expect(runOf(view, 1).status).toBe("cleaned");
  });

  it("f-9c93b479b927 loop-state-resume#AC-3 a run resumed on an alive Orca worker leaves no lost run and no resume hint", async () => {
    const { repo } = lostRunRepo(B);
    await resumeRun(
      repo,
      INTENT,
      B,
      {
        backend: "orca",
        rule: "R1",
        model: "fixture-model",
        effort: null,
        limits: DEFAULT_LIMITS,
      },
      { now: fixedClock },
    );
    await setHandle(repo, INTENT, B, "orca-b2", { now: fixedClock });

    const view = await stateOf(
      repo,
      fakePorts({ workers: { "orca-b2": "alive" } }).ports,
    );

    expect(runOf(view, 1)).toMatchObject({ bolt: B, status: "running" });
    expect(lostRuns(view)).toEqual([]);
    expect(hinted(view)).toEqual([]);
  });
});

describe("state reads git only in registered worktrees", () => {
  it("f-7958eb2fbac3 loop-state-resume#AC-2 a recorded worktree that is not registered in git worktree list gets no git query", async () => {
    const repo = makeTopicRepo({ [A]: {}, [B]: {}, [C]: {} });
    // EN: A bare repository committed inside the repository, with a branch x that has a commit.
    // RU: Голый репозиторий, закоммиченный внутри репозитория, с веткой x, на которой есть коммит.
    const embedded = join(repo, "vendor", "fixture.git");
    gitSync(repo, "init", "-q", "--bare", embedded);
    gitSync(repo, "push", "-q", embedded, "HEAD:refs/heads/x");
    // EN: A separate repository outside the root.
    // RU: Отдельный репозиторий вне корня.
    const outside = realpathSync(makeRepo());
    // EN: Control: a registered bolt worktree keeps its last commit time.
    // RU: Контроль: зарегистрированный worktree болта сохраняет время последнего коммита.
    const registered = addBoltWorktree(repo, B);
    commitWork(registered, B, "2026-10-20T12:10:00Z");
    writeRunState(repo, [
      finishedRun(A, {
        backend: "session",
        handle: null,
        worktree: embedded,
        branch: "x",
      }),
      finishedRun(C, {
        backend: "session",
        handle: null,
        worktree: outside,
        branch: null,
      }),
      finishedRun(B, {
        backend: "session",
        handle: null,
        worktree: registered,
        branch: `bolt/${B}`,
      }),
    ]);

    const view = await stateOf(repo);

    for (const index of [0, 1]) {
      expect(runOf(view, index).last_commit, String(index)).toBeNull();
      expect(runOf(view, index).last_progress, String(index)).toBeNull();
    }
    const control = runOf(view, 2).last_commit;
    expect(control === null ? null : Date.parse(control)).toBe(
      Date.parse("2026-10-20T12:10:00Z"),
    );
  });
});
