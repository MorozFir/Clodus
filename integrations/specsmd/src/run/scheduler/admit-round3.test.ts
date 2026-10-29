// EN: Admission of `aidlc-run start` for a bolt whose failed run was cleaned: the bolt is not integrated, `next` lists it
// EN: as ready, so `admitStart` admits it as well (finding f-466b481e618d).
// RU: Допуск `aidlc-run start` для болта, чей неудачный запуск был очищен: болт не интегрирован, `next` выдает его как
// RU: готовый, поэтому `admitStart` тоже его допускает (замечание f-466b481e618d).
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { admitStart, type AdmitInput } from "./admit.js";
import { computeNext } from "./next.js";
import {
  A,
  addBoltWorktree,
  B,
  emptyState,
  FakePorts,
  finishedRun,
  INTENT,
  loadedLimits,
  makeTopicRepo,
  node,
  readRunStateFile,
  resultOf,
  run,
  writeRunState,
} from "./test-helpers.js";
import type { CleanupResult, NextResult, RunEntry, RunState } from "./types.js";

afterEach(cleanupTempDirs);

function input(overrides: Partial<AdmitInput>): AdmitInput {
  return {
    bolt: A,
    nodes: [node(A), node(B)],
    state: emptyState(),
    integrated: new Set(),
    limits: loadedLimits(),
    memAvailableMb: undefined,
    ignoreLimits: false,
    ...overrides,
  };
}

// EN: A is not integrated; every run of A ended and was cleaned, so nothing of A is started; next and admitStart agree.
// RU: A не интегрирован; каждый запуск A завершен и очищен, поэтому ничего из A не запущено; next и admitStart
// RU: согласованы.
function expectAdmittedLikeNext(runs: readonly RunEntry[]): void {
  const state: RunState = { ...emptyState(), runs };

  const next = computeNext({
    nodes: [node(A), node(B)],
    integrated: new Set(),
    state,
    limits: loadedLimits(),
    memAvailableMb: undefined,
  });
  const result = admitStart(input({ state }));

  expect(next.ready).toContain(A);
  expect(result).toMatchObject({
    admitted: true,
    reasons: [],
    notes: [],
    message: "",
  });
}

describe("start of a bolt whose failed run was cleaned", () => {
  it("f-466b481e618d loop-state-resume#AC-6 a bolt that is not integrated and whose only run is cleaned is admitted like in next", () => {
    expectAdmittedLikeNext([finishedRun(A, { status: "cleaned" })]);
  });

  it("f-466b481e618d loop-state-resume#AC-6 a bolt that is not integrated and whose two runs are cleaned is admitted like in next", () => {
    expectAdmittedLikeNext([
      finishedRun(A, { status: "cleaned" }),
      finishedRun(A, { status: "cleaned" }),
    ]);
  });

  it("f-466b481e618d loop-state-resume#AC-6 a failed bolt cleaned by cleanup is ready in next and admitted by start", async () => {
    // EN: A failed before its first commit: bolt/A has no commit of its own and its worktree is clean.
    // RU: A завершился сбоем до первого коммита: у bolt/A нет собственных коммитов, и его worktree чист.
    const repo = makeTopicRepo({ [A]: {} });
    const worktree = addBoltWorktree(repo, A);
    writeRunState(repo, [
      finishedRun(A, {
        status: "failed",
        backend: "subagent",
        handle: null,
        worktree,
        branch: `bolt/${A}`,
      }),
    ]);
    const fake = new FakePorts();
    resultOf<CleanupResult>(
      await run(repo, ["cleanup", "--intent", INTENT, "--json"], fake.ports),
    );
    const state = readRunStateFile(repo);
    expect(state.runs.map((entry) => entry.status)).toEqual(["cleaned"]);

    const next = resultOf<NextResult>(
      await run(repo, ["next", "--intent", INTENT, "--json"], fake.ports),
    );
    const result = admitStart(input({ nodes: [node(A)], state }));

    expect(next.ready).toEqual([A]);
    expect(result.admitted).toBe(true);
    expect(result.reasons).toEqual([]);
  });
});
