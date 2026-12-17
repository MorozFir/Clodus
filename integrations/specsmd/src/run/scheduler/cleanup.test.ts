// EN: `aidlc-run cleanup` on a real repository with bolt worktrees and a fake Orca: removal of workers, worktrees and
// EN: branches, kept items with reasons, `--bolt`, worktrees removed by hand, running bolts and the order of removal.
// RU: `aidlc-run cleanup` на настоящем репозитории с worktree болтов и поддельной Orca: удаление воркеров, worktree и
// RU: веток, сохраненные элементы с причинами, `--bolt`, worktree, удаленные вручную, работающие болты и порядок удаления.
import { existsSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  A,
  addBoltWorktree,
  B,
  boltBranches,
  C,
  commitWork,
  FakePorts,
  finishedRun,
  INTENT,
  integrateBolt,
  makeTopicRepo,
  readRunStateFile,
  resultAny,
  resultOf,
  run,
  runEntry,
  worktreePaths,
  writeRunState,
} from "./test-helpers.js";
import type { CleanupResult, RunEntry } from "./types.js";

afterEach(cleanupTempDirs);

interface CleanupEnv {
  readonly repo: string;
  readonly worktrees: Readonly<Record<string, string>>;
  readonly orca: FakePorts;
  /** EN: For each stopped handle: whether its worktree still existed at that moment. RU: Для каждого остановленного handle: существовал ли его worktree в тот момент. */
  readonly worktreeAtStop: Map<string, boolean>;
}

// EN: Bolts A and B worked in their worktrees, finished on orca and were integrated into the topic branch.
// RU: Болты A и B поработали в своих worktree, завершились на orca и интегрированы в ветку topic.
function cleanupEnv(
  options: {
    integrate?: readonly string[];
    runs?: (worktrees: Record<string, string>) => RunEntry[];
  } = {},
): CleanupEnv {
  const repo = makeTopicRepo({ [A]: {}, [B]: {}, [C]: {} });
  const worktrees: Record<string, string> = {};
  for (const id of [A, B]) {
    worktrees[id] = addBoltWorktree(repo, id);
    commitWork(worktrees[id], id);
  }
  for (const id of options.integrate ?? [A, B]) {
    integrateBolt(repo, id);
  }
  const runs =
    options.runs?.(worktrees) ??
    [A, B].map((id) =>
      finishedRun(id, {
        handle: `orca-${id}`,
        worktree: worktrees[id] ?? null,
        branch: `bolt/${id}`,
      }),
    );
  writeRunState(repo, runs);
  const worktreeAtStop = new Map<string, boolean>();
  const handles = Object.fromEntries(
    runs.map((entry) => [entry.handle ?? "", "alive" as const]),
  );
  const orca = new FakePorts({
    workers: handles,
    onStop: (handle) => {
      const entry = runs.find((item) => item.handle === handle);
      worktreeAtStop.set(
        handle,
        entry?.worktree != null && existsSync(entry.worktree),
      );
    },
  });
  return { repo, worktrees, orca, worktreeAtStop };
}

const cleanup = (env: CleanupEnv, ...extra: string[]) =>
  run(
    env.repo,
    ["cleanup", "--intent", INTENT, "--json", ...extra],
    env.orca.ports,
  );

const item = (bolt: string, kind: string, target: string) => ({
  bolt,
  kind,
  target,
});

describe("loop-state-resume cleanup", () => {
  it("loop-state-resume#AC-5 cleanup stops workers, removes worktrees and branches and marks the runs cleaned", async () => {
    const env = cleanupEnv();

    const result = resultOf<CleanupResult>(await cleanup(env));

    expect(result.removed).toHaveLength(6);
    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(A, "worker", `orca-${A}`),
        item(A, "worktree", env.worktrees[A] ?? ""),
        item(A, "branch", `bolt/${A}`),
        item(B, "worker", `orca-${B}`),
        item(B, "worktree", env.worktrees[B] ?? ""),
        item(B, "branch", `bolt/${B}`),
      ]),
    );
    expect(result.kept).toEqual([]);
    expect(worktreePaths(env.repo)).toEqual([env.repo]);
    expect(boltBranches(env.repo)).toEqual([]);
    expect([...env.orca.workers.keys()]).toEqual([]);
    expect([...env.orca.stopped].sort()).toEqual([`orca-${A}`, `orca-${B}`]);
    expect(
      readRunStateFile(env.repo).runs.map((entry) => entry.status),
    ).toEqual(["cleaned", "cleaned"]);
  });

  it("loop-state-resume#AC-5 the Orca worker is stopped before its worktree is removed", async () => {
    const env = cleanupEnv();

    resultOf<CleanupResult>(await cleanup(env));

    expect(Object.fromEntries(env.worktreeAtStop)).toEqual({
      [`orca-${A}`]: true,
      [`orca-${B}`]: true,
    });
  });

  it("loop-state-resume#AC-5 only registered bolt worktrees are removed", async () => {
    const outside = realpathSync(makeTempDir("aidlc-scheduler-outside-"));
    writeFiles(outside, { "keep.txt": "keep\n" });
    const env = cleanupEnv({
      runs: (worktrees) => [
        finishedRun(A, {
          handle: `orca-${A}`,
          worktree: worktrees[A] ?? null,
          branch: `bolt/${A}`,
        }),
        finishedRun(B, {
          handle: `orca-${B}`,
          worktree: worktrees[B] ?? null,
          branch: `bolt/${B}`,
        }),
        finishedRun(C, {
          backend: "subagent",
          handle: "agent-c",
          worktree: outside,
          branch: `bolt/${C}`,
        }),
      ],
    });

    await cleanup(env);

    expect(readFileSync(join(outside, "keep.txt"), "utf8")).toBe("keep\n");
    expect(worktreePaths(env.repo)).toEqual([env.repo]);
  });

  it("loop-state-resume#AC-6 an unmerged branch is kept with its reason and the rest is removed", async () => {
    const env = cleanupEnv({ integrate: [A] });

    const outcome = await cleanup(env);

    expect(outcome.exitCode).toBe(3);
    const result = resultAny<CleanupResult>(outcome);
    expect(result.kept).toContainEqual({
      ...item(B, "branch", `bolt/${B}`),
      reason: "unmerged",
    });
    expect(boltBranches(env.repo)).toEqual([`bolt/${B}`]);
    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(A, "worktree", env.worktrees[A] ?? ""),
        item(A, "branch", `bolt/${A}`),
      ]),
    );
    expect(existsSync(env.worktrees[A] ?? "")).toBe(false);
  });

  it("loop-state-resume#AC-6 a worktree with uncommitted changes is kept with its reason", async () => {
    const env = cleanupEnv();
    writeFiles(env.worktrees[A] ?? "", { "notes.txt": "unsaved\n" });

    const outcome = await cleanup(env);

    expect(outcome.exitCode).toBe(3);
    const result = resultAny<CleanupResult>(outcome);
    expect(result.kept).toContainEqual({
      ...item(A, "worktree", env.worktrees[A] ?? ""),
      reason: "dirty",
    });
    expect(
      readFileSync(join(env.worktrees[A] ?? "", "notes.txt"), "utf8"),
    ).toBe("unsaved\n");
    expect(worktreePaths(env.repo)).not.toContain(env.worktrees[B]);
    expect(boltBranches(env.repo)).not.toContain(`bolt/${B}`);
  });

  it("loop-state-resume#AC-6 --bolt limits cleanup to one bolt", async () => {
    const env = cleanupEnv();

    const result = resultOf<CleanupResult>(await cleanup(env, "--bolt", A));

    expect(result.removed.map((entry) => entry.bolt)).toEqual([A, A, A]);
    expect(worktreePaths(env.repo)).toEqual([env.repo, env.worktrees[B]]);
    expect(boltBranches(env.repo)).toEqual([`bolt/${B}`]);
    expect(env.orca.stopped).toEqual([`orca-${A}`]);
    expect(
      readRunStateFile(env.repo).runs.map((entry) => [
        entry.bolt,
        entry.status,
      ]),
    ).toEqual([
      [A, "cleaned"],
      [B, "finished"],
    ]);
  });

  it("loop-state-resume#EC-4 a worktree removed by hand is reported as already absent", async () => {
    const env = cleanupEnv();
    rmSync(env.worktrees[A] ?? "", { recursive: true, force: true });

    const result = resultOf<CleanupResult>(await cleanup(env));

    expect(result.absent).toContainEqual(
      item(A, "worktree", env.worktrees[A] ?? ""),
    );
    expect(result.kept).toEqual([]);
    expect(boltBranches(env.repo)).toEqual([]);
    expect(worktreePaths(env.repo)).toEqual([env.repo]);
  });

  it("loop-state-resume#EC-5 items of a running bolt are kept with reason running", async () => {
    const env = cleanupEnv({
      integrate: [A],
      runs: (worktrees) => [
        finishedRun(A, {
          handle: `orca-${A}`,
          worktree: worktrees[A] ?? null,
          branch: `bolt/${A}`,
        }),
        runEntry(B, {
          handle: `orca-${B}`,
          worktree: worktrees[B] ?? null,
          branch: `bolt/${B}`,
        }),
      ],
    });

    const outcome = await cleanup(env);

    expect(outcome.exitCode).toBe(3);
    const result = resultAny<CleanupResult>(outcome);
    expect(result.kept).toContainEqual({
      ...item(B, "worktree", env.worktrees[B] ?? ""),
      reason: "running",
    });
    expect(
      result.kept
        .filter((entry) => entry.bolt === B)
        .map((entry) => entry.reason),
    ).not.toContain("unmerged");
    expect(result.removed.filter((entry) => entry.bolt === B)).toEqual([]);
    expect(existsSync(env.worktrees[B] ?? "")).toBe(true);
    expect(boltBranches(env.repo)).toEqual([`bolt/${B}`]);
    expect(env.orca.stopped).toEqual([`orca-${A}`]);
    expect(
      readRunStateFile(env.repo).runs.map((entry) => entry.status),
    ).toEqual(["cleaned", "running"]);
  });

  it("loop-state-resume#EC-5 a run that has not ended is never removed, also before its handle is set", async () => {
    const env = cleanupEnv({
      runs: (worktrees) => [
        finishedRun(A, {
          handle: `orca-${A}`,
          worktree: worktrees[A] ?? null,
          branch: `bolt/${A}`,
        }),
        runEntry(B, {
          backend: "subagent",
          status: "starting",
          handle: null,
          worktree: worktrees[B] ?? null,
          branch: `bolt/${B}`,
        }),
      ],
    });

    const outcome = await cleanup(env);

    expect(outcome.exitCode).toBe(3);
    const result = resultAny<CleanupResult>(outcome);
    expect(
      result.kept.filter((entry) => entry.bolt === B).length,
    ).toBeGreaterThan(0);
    expect(
      result.kept
        .filter((entry) => entry.bolt === B)
        .map((entry) => entry.reason),
    ).toEqual(
      result.kept.filter((entry) => entry.bolt === B).map(() => "running"),
    );
    expect(existsSync(env.worktrees[B] ?? "")).toBe(true);
    expect(boltBranches(env.repo)).toEqual([`bolt/${B}`]);
  });
});
