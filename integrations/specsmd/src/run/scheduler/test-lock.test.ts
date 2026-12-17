// EN: Test-run lock in the common git directory: two worktrees serialize their runs, a dead holder is taken over, and
// EN: vitest receives `--maxWorkers=<tests.max_workers>`.
// RU: Блокировка тестовых запусков в общем каталоге git: два worktree сериализуют свои запуски, мертвый владелец
// RU: вытесняется, а vitest получает `--maxWorkers=<tests.max_workers>`.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_LIMITS } from "./limits.js";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
} from "../../shared/test-helpers.js";
import {
  testRunLockPath,
  testWorkersArg,
  withTestRunLock,
} from "./test-lock.js";
import { A, addBoltWorktree, B, makeTopicRepo } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

function commonDirOf(worktree: string): string {
  return gitSync(
    worktree,
    "rev-parse",
    "--path-format=absolute",
    "--git-common-dir",
  );
}

interface Interval {
  readonly start: number;
  readonly end: number;
  readonly lockSeen: boolean;
}

describe("execution-limits test-run lock", () => {
  it("execution-limits#AC-7 test runs of two worktrees are serialized by a lock in the common git directory", async () => {
    const repo = makeTopicRepo({ [A]: {}, [B]: {} });
    const first = addBoltWorktree(repo, A);
    const second = addBoltWorktree(repo, B);
    const commonDir = commonDirOf(first);
    expect(commonDirOf(second)).toBe(commonDir);
    const lockPath = join(commonDir, "aidlc", "test-run.lock");

    const body = async (): Promise<Interval> => {
      const start = Date.now();
      const lockSeen = existsSync(lockPath);
      await sleep(200);
      return { start, end: Date.now(), lockSeen };
    };
    const [left, right] = await Promise.all([
      withTestRunLock(
        commonDirOf(first),
        { maxParallelRuns: 1, pollMs: 10, timeoutMs: 5000 },
        body,
      ),
      withTestRunLock(
        commonDirOf(second),
        { maxParallelRuns: 1, pollMs: 10, timeoutMs: 5000 },
        body,
      ),
    ]);

    expect(testRunLockPath(commonDir)).toBe(lockPath);
    expect(left.value.lockSeen && right.value.lockSeen).toBe(true);
    const disjoint =
      left.value.end <= right.value.start ||
      right.value.end <= left.value.start;
    expect(disjoint).toBe(true);
    expect([left.waited, right.waited].sort()).toEqual([false, true]);
    const waiting = left.waited ? left : right;
    expect(waiting.waitMs).toBeGreaterThan(0);
  });

  it("execution-limits#AC-7 vitest receives the worker count of tests.max_workers", () => {
    expect(testWorkersArg(DEFAULT_LIMITS)).toBe("--maxWorkers=2");
    expect(
      testWorkersArg({
        ...DEFAULT_LIMITS,
        tests: { max_parallel_runs: 1, max_workers: 3 },
      }),
    ).toBe("--maxWorkers=3");
  });

  it("execution-limits#EC-2 the lock of a dead holder is taken over", async () => {
    const commonDir = makeTempDir("aidlc-scheduler-common-");
    const lockDir = join(commonDir, "aidlc", "test-run.lock");
    mkdirSync(lockDir, { recursive: true });
    const dead = spawnSync(process.execPath, ["-e", ""]).pid;
    writeFileSync(
      join(lockDir, ".lock"),
      JSON.stringify({
        pid: dead,
        createdAt: new Date().toISOString(),
        token: "dead-holder",
      }),
    );

    const result = await withTestRunLock(
      commonDir,
      { maxParallelRuns: 1, pollMs: 10, timeoutMs: 2000 },
      () => "ran",
    );

    expect(result.value).toBe("ran");
    expect(existsSync(join(lockDir, ".lock"))).toBe(false);
  });

  it("execution-limits#EC-2 the lock of a live holder is not taken over", async () => {
    const commonDir = makeTempDir("aidlc-scheduler-common-");
    const lockDir = join(commonDir, "aidlc", "test-run.lock");
    mkdirSync(lockDir, { recursive: true });
    writeFileSync(
      join(lockDir, ".lock"),
      JSON.stringify({
        pid: process.pid,
        createdAt: new Date().toISOString(),
        token: "live-holder",
      }),
    );
    let ran = false;

    await expect(
      withTestRunLock(
        commonDir,
        { maxParallelRuns: 1, pollMs: 10, timeoutMs: 200 },
        () => {
          ran = true;
        },
      ),
    ).rejects.toMatchObject({ code: "lock-timeout" });
    expect(ran).toBe(false);
  });
});
