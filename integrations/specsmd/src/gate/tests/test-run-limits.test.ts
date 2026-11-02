// EN: Tests of story gate-test-run-limits (AC-1, AC-2, AC-3): the gate test runs take the shared test-run lock of the
// EN: git common directory, carry the worker limit of `memory-bank/execution.yaml` and log the reclaim of a stale lock.
// RU: Тесты истории gate-test-run-limits (AC-1, AC-2, AC-3): тестовые запуски gate берут общую блокировку тестовых
// RU: запусков в общем каталоге git, передают лимит воркеров из `memory-bank/execution.yaml` и пишут в журнал перехват
// RU: устаревшей блокировки.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import { runRedGate } from "./red.js";
import { runStep } from "./run-step.js";
import { runTestCommand } from "./run-tests.js";
import { makeEffective, makeProfile } from "./test-helpers.js";
import {
  loadRunLimits,
  reclaimedSlots,
  withGateTestRun,
  withWorkers,
} from "./test-run-limits.js";

afterEach(() => {
  vi.restoreAllMocks();
  cleanupTempDirs();
});

const NODE = process.execPath;
const PROBE = join(
  PACKAGE_ROOT,
  "testdata",
  "verification-gate-limits-93c27685",
  "probe.mjs",
);

interface ProbeRecord {
  readonly start: number;
  readonly end: number;
  readonly seen: readonly (number | null)[];
  readonly extra: readonly string[];
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

// EN: `memory-bank/execution.yaml` with the two test-run keys.
// RU: `memory-bank/execution.yaml` с двумя ключами тестовых запусков.
function executionYaml(runs: number, workers: number): string {
  return `schema: aidlc-execution/v1\ntests:\n  max_parallel_runs: ${String(runs)}\n  max_workers: ${String(workers)}\n`;
}

function commonDirOf(cwd: string): string {
  return gitSync(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir");
}

// EN: Slot lock directory `n` of a common directory: `test-run.lock`, then `test-run.lock-<n>`.
// RU: Каталог блокировки слота `n` общего каталога: `test-run.lock`, затем `test-run.lock-<n>`.
function slotDir(commonDir: string, slot: number): string {
  const first = join(commonDir, "aidlc", "test-run.lock");
  return slot === 0 ? first : `${first}-${String(slot)}`;
}

function addWorktree(repo: string, branch: string): string {
  const path = join(makeTempDir("aidlc-wt-"), "wt");
  gitSync(repo, "worktree", "add", "-q", "-b", branch, path);
  return path;
}

function probeCommand(
  record: string,
  locks: readonly string[],
  durationMs: number,
  extra: readonly string[] = [],
): string[] {
  return [
    NODE,
    PROBE,
    record,
    JSON.stringify(locks),
    String(durationMs),
    ...extra,
  ];
}

function readRecords(record: string): ProbeRecord[] {
  if (!existsSync(record)) {
    return [];
  }
  return readFileSync(record, "utf8")
    .trim()
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as ProbeRecord);
}

// EN: Collects what the code under test writes to stderr (directly or through console.error / console.warn).
// RU: Собирает то, что тестируемый код пишет в stderr (напрямую или через console.error / console.warn).
function captureStderr(): () => string {
  const chunks: string[] = [];
  vi.spyOn(process.stderr, "write").mockImplementation(((chunk: unknown) => {
    chunks.push(String(chunk));
    return true;
  }) as typeof process.stderr.write);
  const collect = (...args: unknown[]): void => {
    chunks.push(`${args.map(String).join(" ")}\n`);
  };
  vi.spyOn(console, "error").mockImplementation(collect);
  vi.spyOn(console, "warn").mockImplementation(collect);
  return () => chunks.join("");
}

// EN: A pid of a process that has already exited.
// RU: pid процесса, который уже завершился.
function deadPid(): number {
  const child = spawnSync(NODE, ["-e", "0"]);
  expect(child.status).toBe(0);
  return child.pid as number;
}

function writeLockRecord(dir: string, content: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, ".lock"), content);
}

function lockRecord(pid: number): string {
  return JSON.stringify({
    pid,
    createdAt: new Date().toISOString(),
    token: `held-by-${String(pid)}`,
  });
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

describe("gate-test-run-limits#AC-1 test runs take the shared test-run lock", () => {
  it("two concurrent runTestCommand calls from two worktrees with max_parallel_runs 1 never overlap and hold the slot of the git common directory", async () => {
    // EN: Arrange: one repository, two worktrees sharing the common directory.
    // RU: Подготовка: один репозиторий, два worktree с общим каталогом.
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(1, 2),
    });
    const first = addWorktree(repo, "bolt/first");
    const second = addWorktree(repo, "bolt/second");
    const commonDir = commonDirOf(repo);
    const record = join(makeTempDir(), "record.jsonl");
    const command = probeCommand(record, [slotDir(commonDir, 0)], 300);
    const stderr = captureStderr();

    // EN: Act. RU: Действие.
    await Promise.all([
      runTestCommand({ cwd: first, config: makeEffective(), command }),
      runTestCommand({ cwd: second, config: makeEffective(), command }),
    ]);

    // EN: Assert: the runs are disjoint, each held slot 0, and the wait is reported.
    // RU: Проверка: запуски не пересекаются, каждый держал слот 0, ожидание сообщено.
    const records = readRecords(record);
    expect(records).toHaveLength(2);
    const [left, right] = records as [ProbeRecord, ProbeRecord];
    expect(left.end <= right.start || right.end <= left.start).toBe(true);
    expect(records.map((item) => item.seen)).toEqual([
      [process.pid],
      [process.pid],
    ]);
    expect(stderr()).toMatch(/test run waited \d+ ms for a slot/);
  });

  it("with max_parallel_runs 2 two concurrent runs execute at once, each while both slots are held", async () => {
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(2, 2),
    });
    const commonDir = commonDirOf(repo);
    const record = join(makeTempDir(), "record.jsonl");
    const command = probeCommand(
      record,
      [slotDir(commonDir, 0), slotDir(commonDir, 1)],
      800,
    );
    captureStderr();

    await Promise.all([
      runTestCommand({ cwd: repo, config: makeEffective(), command }),
      runTestCommand({ cwd: repo, config: makeEffective(), command }),
    ]);

    const records = readRecords(record);
    expect(records).toHaveLength(2);
    const [left, right] = records as [ProbeRecord, ProbeRecord];
    expect(left.start < right.end && right.start < left.end).toBe(true);
    expect(records.map((item) => item.seen)).toEqual([
      [process.pid, process.pid],
      [process.pid, process.pid],
    ]);
  });

  it("the red gate runs its test command under the test-run lock", async () => {
    const plan =
      '# Test plan\n\n```yaml aidlc-traceability\nschema: aidlc-traceability/v1\ncriteria:\n  "s#AC-1": { tests: ["src/x.test.ts::splits"] }\n```\n';
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(1, 2),
      "memory-bank/bolts/b1/vc-02-test-plan.md": plan,
    });
    const commonDir = commonDirOf(repo);
    const record = join(makeTempDir(), "record.jsonl");
    const config = makeEffective({
      profile_config: makeProfile({
        commands: {
          ...makeProfile().commands,
          test: probeCommand(record, [slotDir(commonDir, 0)], 100),
        },
      }),
    });
    captureStderr();

    await runRedGate({
      cwd: repo,
      bolt: "b1",
      round: 1,
      attempt: 1,
      config,
      testPlanPath: "memory-bank/bolts/b1/vc-02-test-plan.md",
      gatesDir: "memory-bank/bolts/b1/verification/gates",
      now: () => new Date("2026-11-03T10:00:00.000Z"),
    });

    expect(readRecords(record).map((item) => item.seen)).toEqual([
      [process.pid],
    ]);
  });

  it("the coverage step runs under the test-run lock when testRun is set", async () => {
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(1, 2),
    });
    const commonDir = commonDirOf(repo);
    const record = join(makeTempDir(), "record.jsonl");
    // EN: The option is passed through a variable: `testRun` is a new field of the step options.
    // RU: Параметр передается через переменную: `testRun` - новое поле параметров шага.
    const options = {
      cwd: repo,
      command: probeCommand(record, [slotDir(commonDir, 0)], 100),
      read: "lcov" as const,
      testRun: true,
    };
    captureStderr();

    const step = await runStep(options);

    expect(step.exitStatus).toBe(0);
    expect(readRecords(record).map((item) => item.seen)).toEqual([
      [process.pid],
    ]);
  });

  it("withGateTestRun returns the value of the run without a wait when a slot is free", async () => {
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(1, 2),
    });
    captureStderr();

    const result = await withGateTestRun(repo, () => Promise.resolve(42), {
      pollMs: 10,
      timeoutMs: 5000,
    });

    expect(result).toEqual({
      value: 42,
      waited: false,
      waitMs: expect.any(Number) as number,
      reclaimed: [],
    });
  });

  it("a slot held past the lock timeout is a configuration error with exit 5", async () => {
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(1, 2),
    });
    writeLockRecord(slotDir(commonDirOf(repo), 0), lockRecord(process.pid));
    captureStderr();
    let ran = false;

    await expect(
      withGateTestRun(
        repo,
        () => {
          ran = true;
          return Promise.resolve(0);
        },
        { pollMs: 20, timeoutMs: 200 },
      ),
    ).rejects.toMatchObject({ exitCode: GATE_EXIT.CONFIG });
    expect(ran).toBe(false);
  });

  it(
    "property: for any max_parallel_runs n and any number of concurrent runs at most n run at the same time",
    async () => {
      captureStderr();
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 3 }),
          fc.integer({ min: 1, max: 5 }),
          async (slots, runs) => {
            const repo = makeRepo({
              "memory-bank/execution.yaml": executionYaml(slots, 2),
            });
            let active = 0;
            let peak = 0;
            const body = async (): Promise<number> => {
              active += 1;
              peak = Math.max(peak, active);
              await sleep(15);
              active -= 1;
              return 1;
            };
            const results = await Promise.all(
              Array.from({ length: runs }, () =>
                withGateTestRun(repo, body, { pollMs: 5, timeoutMs: 20_000 }),
              ),
            );
            expect(results.map((item) => item.value)).toEqual(
              Array.from({ length: runs }, () => 1),
            );
            expect(peak).toBeLessThanOrEqual(slots);
          },
        ),
        { numRuns: 15, includeErrorInReport: true },
      );
    },
    60_000,
  );
});

describe("gate-test-run-limits#AC-2 the worker limit reaches --maxWorkers", () => {
  it("loadRunLimits reads tests.max_parallel_runs and tests.max_workers with the defaults 1 and 2", async () => {
    const cases: readonly {
      readonly file: string | null;
      readonly expected: { maxParallelRuns: number; maxWorkers: number };
    }[] = [
      { file: null, expected: { maxParallelRuns: 1, maxWorkers: 2 } },
      {
        file: executionYaml(3, 5),
        expected: { maxParallelRuns: 3, maxWorkers: 5 },
      },
      {
        file: "schema: aidlc-execution/v1\ntests:\n  max_workers: 4\n",
        expected: { maxParallelRuns: 1, maxWorkers: 4 },
      },
      {
        file: "schema: aidlc-execution/v1\ntests:\n  max_parallel_runs: 2\n",
        expected: { maxParallelRuns: 2, maxWorkers: 2 },
      },
    ];
    for (const { file, expected } of cases) {
      const root = makeTempDir();
      if (file !== null) {
        mkdirSync(join(root, "memory-bank"), { recursive: true });
        writeFileSync(join(root, "memory-bank", "execution.yaml"), file);
      }
      expect(await loadRunLimits(root)).toEqual(expected);
    }
  });

  it("loadRunLimits rejects an invalid execution.yaml with exit 5", async () => {
    const root = makeTempDir();
    mkdirSync(join(root, "memory-bank"), { recursive: true });
    writeFileSync(
      join(root, "memory-bank", "execution.yaml"),
      "schema: aidlc-execution/v1\ntests:\n  max_workers: 0\n",
    );

    await expect(loadRunLimits(root)).rejects.toMatchObject({
      exitCode: GATE_EXIT.CONFIG,
    });
  });

  it("withWorkers appends --maxWorkers to a vitest command only, and keeps a worker option of the profile", () => {
    const limits = { maxParallelRuns: 1, maxWorkers: 3 };
    const cases: readonly {
      readonly command: readonly string[];
      readonly expected: readonly string[];
    }[] = [
      {
        command: ["npx", "vitest", "run", "--reporter=json"],
        expected: ["npx", "vitest", "run", "--reporter=json", "--maxWorkers=3"],
      },
      {
        command: ["npx", "vitest", "run", "--coverage", "--coverage.reporter=lcov"],
        expected: [
          "npx",
          "vitest",
          "run",
          "--coverage",
          "--coverage.reporter=lcov",
          "--maxWorkers=3",
        ],
      },
      {
        command: ["npx", "vitest", "run", "--maxWorkers=1"],
        expected: ["npx", "vitest", "run", "--maxWorkers=1"],
      },
      {
        command: ["npx", "vitest", "run", "--maxWorkers", "1"],
        expected: ["npx", "vitest", "run", "--maxWorkers", "1"],
      },
      {
        command: ["npx", "vitest", "run", "--max-workers=1"],
        expected: ["npx", "vitest", "run", "--max-workers=1"],
      },
      {
        command: ["npx", "vitest", "run", "--poolOptions.threads.maxThreads=1"],
        expected: ["npx", "vitest", "run", "--poolOptions.threads.maxThreads=1"],
      },
      {
        command: ["go", "test", "-json", "-race", "./..."],
        expected: ["go", "test", "-json", "-race", "./..."],
      },
      {
        command: ["go", "test", "-coverprofile", "{out}", "./..."],
        expected: ["go", "test", "-coverprofile", "{out}", "./..."],
      },
    ];
    for (const { command, expected } of cases) {
      expect(withWorkers(command, limits)).toEqual(expected);
    }
  });

  it("runTestCommand passes --maxWorkers of execution.yaml to a vitest command and returns it in argv", async () => {
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(1, 3),
    });
    const record = join(makeTempDir(), "record.jsonl");
    const command = probeCommand(record, [], 0, ["vitest", "run"]);
    captureStderr();

    const run = await runTestCommand({
      cwd: repo,
      config: makeEffective(),
      command,
    });

    expect(run.argv).toEqual([...command, "--maxWorkers=3"]);
    expect(readRecords(record).map((item) => item.extra)).toEqual([
      ["vitest", "run", "--maxWorkers=3"],
    ]);
  });

  it("the coverage step passes --maxWorkers of execution.yaml to a vitest command", async () => {
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(1, 4),
    });
    const record = join(makeTempDir(), "record.jsonl");
    const options = {
      cwd: repo,
      command: probeCommand(record, [], 0, ["vitest", "run", "--coverage"]),
      read: "lcov" as const,
      testRun: true,
    };
    captureStderr();

    await runStep(options);

    expect(readRecords(record).map((item) => item.extra)).toEqual([
      ["vitest", "run", "--coverage", "--maxWorkers=4"],
    ]);
  });
});

describe("gate-test-run-limits#AC-3 a stale lock of a dead process is reclaimed and logged", () => {
  it("a run reclaims the slot lock of a dead pid, proceeds under the lock and logs the path and the pid", async () => {
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(1, 2),
    });
    const slot = slotDir(commonDirOf(repo), 0);
    const dead = deadPid();
    writeLockRecord(slot, lockRecord(dead));
    const record = join(makeTempDir(), "record.jsonl");
    const stderr = captureStderr();

    await runTestCommand({
      cwd: repo,
      config: makeEffective(),
      command: probeCommand(record, [slot], 100),
    });

    expect(readRecords(record).map((item) => item.seen)).toEqual([
      [process.pid],
    ]);
    expect(stderr()).toMatch(
      new RegExp(
        `test-run lock ${escapeRegex(slot)}(/\\.lock)? reclaimed \\(holder pid ${String(dead)} is not running\\)`,
      ),
    );
  });

  it("reclaimedSlots reports a dead holder and an unreadable record and leaves the lock files unchanged", async () => {
    const commonDir = makeTempDir();
    const dead = deadPid();
    const deadText = lockRecord(dead);
    const liveText = lockRecord(process.pid);
    writeLockRecord(slotDir(commonDir, 0), deadText);
    writeLockRecord(slotDir(commonDir, 1), "not a lock record");
    writeLockRecord(slotDir(commonDir, 2), liveText);

    const found = await reclaimedSlots(commonDir, 3);

    expect(
      [...found].sort((a, b) => a.path.localeCompare(b.path)),
    ).toEqual([
      { path: slotDir(commonDir, 0), pid: dead },
      { path: slotDir(commonDir, 1), pid: null },
    ]);
    expect(readFileSync(join(slotDir(commonDir, 0), ".lock"), "utf8")).toBe(
      deadText,
    );
    expect(readFileSync(join(slotDir(commonDir, 1), ".lock"), "utf8")).toBe(
      "not a lock record",
    );
    expect(readFileSync(join(slotDir(commonDir, 2), ".lock"), "utf8")).toBe(
      liveText,
    );
  });

  it("reclaimedSlots does not report a live holder or a free slot", async () => {
    const commonDir = makeTempDir();
    writeLockRecord(slotDir(commonDir, 0), lockRecord(process.pid));

    expect(await reclaimedSlots(commonDir, 2)).toEqual([]);
  });

  it("withGateTestRun reports the reclaimed slot lock in its result", async () => {
    const repo = makeRepo({
      "memory-bank/execution.yaml": executionYaml(1, 2),
    });
    const slot = slotDir(commonDirOf(repo), 0);
    const dead = deadPid();
    writeLockRecord(slot, lockRecord(dead));
    captureStderr();

    const result = await withGateTestRun(repo, () => Promise.resolve("ran"), {
      pollMs: 10,
      timeoutMs: 5000,
    });

    expect(result.value).toBe("ran");
    expect(result.reclaimed).toEqual([{ path: slot, pid: dead }]);
  });
});
