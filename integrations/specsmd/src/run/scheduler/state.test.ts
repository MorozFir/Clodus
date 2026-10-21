// EN: Loop state `run-state.json`: run entries, atomic writes under the lock, the published schema, restart
// EN: classification with resume hints, resume of a lost run, corrupted files and progress times per run.
// RU: Состояние цикла `run-state.json`: записи запусков, атомарная запись под блокировкой, опубликованная схема,
// RU: классификация после перезапуска с подсказками продолжения, продолжение потерянного запуска, поврежденные файлы и
// RU: времена прогресса по запускам.
import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  realpathSync,
} from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { checkSchema } from "../../gate/tests/test-helpers.js";
import { withLock } from "../../shared/fs-atomic.js";
import {
  cleanupTempDirs,
  makeTempDir,
  PACKAGE_ROOT,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  markFinished,
  readRunState,
  recordRun,
  resumeRun,
  runStateLockDir,
  setHandle,
  type NewRun,
} from "./state.js";
import {
  A,
  addBoltWorktree,
  B,
  C,
  commitWork,
  D,
  errorOf,
  fakePorts,
  finishedRun,
  INTENT,
  makeIntentRoot,
  makeTopicRepo,
  manualClock,
  NOW,
  readRunStateFile,
  resultOf,
  run,
  runEntry,
  runStateFile,
  SIMPLE,
  VERIFIED,
  writeRunState,
  type StateView,
} from "./test-helpers.js";
import { DEFAULT_LIMITS } from "./limits.js";
import type { ClassifiedRun, RunState } from "./types.js";

afterEach(cleanupTempDirs);

const RELATIVE_STATE = `memory-bank/intents/${INTENT}/run-state.json`;

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

function newRun(bolt: string, overrides: Partial<NewRun> = {}): NewRun {
  return {
    bolt,
    backend: "orca",
    rule: "R2",
    model: "fixture-model",
    effort: "high",
    worktree: `/work/${bolt}`,
    branch: `bolt/${bolt}`,
    limits: { ...DEFAULT_LIMITS, max_parallel_bolts: 3 },
    ...overrides,
  };
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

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

describe("loop-state-resume run entries", () => {
  it("loop-state-resume#AC-1 recordRun appends a starting run with the limits snapshot", async () => {
    const root = makeIntentRoot({ [A]: {} });

    const recorded = await recordRun(root, INTENT, newRun(A), {
      now: () => new Date(NOW),
    });

    const state = readRunStateFile(root);
    expect(state.schema).toBe("aidlc-run-state/v1");
    expect(state.intent).toBe(INTENT);
    expect(recorded.index).toBe(0);
    expect(state.runs).toHaveLength(1);
    expect(state.runs[0]).toMatchObject({
      bolt: A,
      backend: "orca",
      rule: "R2",
      model: "fixture-model",
      effort: "high",
      worktree: `/work/${A}`,
      branch: `bolt/${A}`,
      handle: null,
      status: "starting",
      started: NOW,
      ended: null,
      limits: { ...DEFAULT_LIMITS, max_parallel_bolts: 3 },
      notes: [],
    });
    expect(state.runs[0]?.resumes).toBeUndefined();
    expect(recorded.run).toEqual(state.runs[0]);
  });

  it("loop-state-resume#AC-1 setHandle marks the run running and markFinished ends it", async () => {
    const root = makeIntentRoot({ [A]: {}, [B]: {} });
    const clock = manualClock();
    await recordRun(root, INTENT, newRun(A), { now: clock.now });
    await recordRun(root, INTENT, newRun(B, { backend: "subagent" }), {
      now: clock.now,
    });

    clock.advance(30);
    const handled = await setHandle(root, INTENT, A, "dispatch-17", {
      now: clock.now,
    });
    await setHandle(root, INTENT, B, "agent-3", { now: clock.now });
    const finishedAt = clock.advance(600);
    const finished = await markFinished(root, INTENT, A, "finished", {
      now: clock.now,
    });
    const failedAt = clock.advance(60);
    await markFinished(root, INTENT, B, "failed", { now: clock.now });

    const runs = readRunStateFile(root).runs;
    expect(handled.index).toBe(0);
    expect(handled.run).toMatchObject({
      handle: "dispatch-17",
      status: "running",
    });
    expect(finished.index).toBe(0);
    expect(runs[0]).toMatchObject({
      bolt: A,
      handle: "dispatch-17",
      status: "finished",
      started: NOW,
      ended: finishedAt,
    });
    expect(runs[1]).toMatchObject({
      bolt: B,
      handle: "agent-3",
      status: "failed",
      started: NOW,
      ended: failedAt,
    });
  });

  it("loop-state-resume#AC-1 setHandle and markFinished refuse a bolt without an open run", async () => {
    const root = makeIntentRoot({ [A]: {} });
    writeRunState(root, [finishedRun(A)]);
    const before = readFileSync(runStateFile(root), "utf8");

    const handle = await rejection(setHandle(root, INTENT, A, "dispatch-1"));
    const finish = await rejection(markFinished(root, INTENT, B, "finished"));

    expect(handle).toMatchObject({ exitCode: 3 });
    expect(finish).toMatchObject({ exitCode: 3 });
    expect(readFileSync(runStateFile(root), "utf8")).toBe(before);
  });

  it("loop-state-resume#AC-1 concurrent writes keep every run and leave no temporary file", async () => {
    const root = makeIntentRoot({});
    const bolts = Array.from({ length: 8 }, (_, index) => `w-${String(index)}`);

    const recorded = await Promise.all(
      bolts.map((bolt) => recordRun(root, INTENT, newRun(bolt))),
    );

    const state = readRunStateFile(root);
    expect(state.runs.map((entry) => entry.bolt).sort()).toEqual(
      [...bolts].sort(),
    );
    expect(recorded.map((item) => item.index).sort((x, y) => x - y)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7,
    ]);
    for (const item of recorded) {
      expect(state.runs[item.index]?.bolt).toBe(item.run.bolt);
    }
    const leftovers = readdirSync(dirname(runStateFile(root))).filter((name) =>
      name.endsWith(".tmp"),
    );
    expect(leftovers).toEqual([]);
  });

  it("loop-state-resume#EC-2 a held lock makes a writer wait or fail with the lock timeout", async () => {
    const root = makeIntentRoot({});
    const lockDir = runStateLockDir(root, INTENT);
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const holding = withLock(lockDir, () => held);
    for (
      let attempt = 0;
      attempt < 100 && !existsSync(join(lockDir, ".lock"));
      attempt += 1
    ) {
      await sleep(10);
    }

    const timedOut = await rejection(
      recordRun(root, INTENT, newRun(A), { lockTimeoutMs: 150 }),
    );
    const fileAfterTimeout = existsSync(runStateFile(root));
    const waiting = recordRun(root, INTENT, newRun(B), { lockTimeoutMs: 5000 });
    await sleep(100);
    const fileWhileWaiting = existsSync(runStateFile(root));
    release();
    await holding;
    const recorded = await waiting;

    expect(timedOut).toMatchObject({ code: "lock-timeout" });
    expect(fileAfterTimeout).toBe(false);
    expect(fileWhileWaiting).toBe(false);
    expect(recorded.index).toBe(0);
    expect(readRunStateFile(root).runs.map((entry) => entry.bolt)).toEqual([B]);
  });
});

// EN: Read inside the tests so that an incomplete schema fails an assertion, not the import.
// RU: Читается внутри тестов, чтобы неполная схема роняла проверку, а не импорт.
function loadSchema(): Record<string, unknown> {
  return JSON.parse(
    readFileSync(
      join(PACKAGE_ROOT, "src", "schema", "run-state.schema.json"),
      "utf8",
    ),
  ) as Record<string, unknown>;
}

function resolveNode(
  root: Record<string, unknown>,
  value: unknown,
): Record<string, unknown> {
  const item = (value ?? {}) as Record<string, unknown>;
  if (typeof item["$ref"] !== "string") {
    return item;
  }
  let target: unknown = root;
  for (const part of item["$ref"].replace(/^#\//, "").split("/")) {
    target = (target as Record<string, unknown>)[part];
  }
  return resolveNode(root, target);
}

const RUN_KEYS = [
  "bolt",
  "backend",
  "rule",
  "model",
  "effort",
  "worktree",
  "branch",
  "handle",
  "status",
  "started",
  "ended",
  "limits",
];

describe("loop-state-resume schema", () => {
  it("loop-state-resume#AC-1 the published schema describes the run entries", () => {
    const schema = loadSchema();
    const properties = (schema["properties"] ?? {}) as Record<string, unknown>;
    const runs = resolveNode(schema, properties["runs"]);
    const item = resolveNode(schema, runs["items"]);
    const itemProperties = (item["properties"] ?? {}) as Record<
      string,
      unknown
    >;
    const status = resolveNode(schema, itemProperties["status"]);

    expect(String(schema["$schema"])).toContain("json-schema.org");
    expect(resolveNode(schema, properties["schema"])["const"]).toBe(
      "aidlc-run-state/v1",
    );
    expect(schema["required"]).toEqual(
      expect.arrayContaining(["schema", "intent", "runs"]),
    );
    expect(item["required"]).toEqual(expect.arrayContaining(RUN_KEYS));
    expect([...((status["enum"] ?? []) as string[])].sort()).toEqual([
      "cleaned",
      "failed",
      "finished",
      "integrated",
      "running",
      "starting",
    ]);

    const valid: RunState = {
      schema: "aidlc-run-state/v1",
      intent: INTENT,
      runs: [runEntry(A), finishedRun(B, { resumes: 0 })],
    };
    expect(checkSchema(schema, valid)).toEqual([]);
    expect(
      checkSchema(schema, {
        ...valid,
        runs: [{ ...runEntry(A), status: "lost" }],
      }),
    ).not.toEqual([]);
    expect(
      checkSchema(schema, {
        ...valid,
        runs: [{ ...runEntry(A), bolt: undefined }],
      }),
    ).not.toEqual([]);
  });

  it("loop-state-resume#AC-1 any sequence of writes keeps one entry per run in call order and matches the schema", async () => {
    type Kind = "record" | "handle" | "finish" | "fail";
    const opsArb = fc.array(
      fc.record({
        kind: fc.constantFrom<Kind>("record", "handle", "finish", "fail"),
        bolt: fc.integer({ min: 0, max: 2 }),
      }),
      { minLength: 1, maxLength: 10 },
    );
    await fc.assert(
      fc.asyncProperty(opsArb, async (ops) => {
        const schema = loadSchema();
        const root = realpathSync(makeTempDir("aidlc-scheduler-prop-"));
        const model: {
          bolt: string;
          status: string;
          handle: string | null;
          open: boolean;
        }[] = [];
        for (const [step, op] of ops.entries()) {
          const bolt = `s-${String(op.bolt)}`;
          const latest = model.filter((entry) => entry.bolt === bolt).at(-1);
          let kind: Kind = op.kind;
          if (latest === undefined || !latest.open) {
            kind = "record";
          } else if (kind === "record") {
            kind = latest.status === "starting" ? "handle" : "finish";
          } else if (kind === "handle" && latest.status !== "starting") {
            kind = "finish";
          }
          if (kind === "record") {
            await recordRun(root, INTENT, newRun(bolt));
            model.push({ bolt, status: "starting", handle: null, open: true });
          } else if (kind === "handle" && latest !== undefined) {
            await setHandle(root, INTENT, bolt, `h-${String(step)}`);
            latest.status = "running";
            latest.handle = `h-${String(step)}`;
          } else if (latest !== undefined) {
            await markFinished(
              root,
              INTENT,
              bolt,
              kind === "fail" ? "failed" : "finished",
            );
            latest.status = kind === "fail" ? "failed" : "finished";
            latest.open = false;
          }
          const written = JSON.parse(
            readFileSync(runStateFile(root), "utf8"),
          ) as RunState;
          expect(checkSchema(schema, written)).toEqual([]);
          expect(
            written.runs.map((entry) => [
              entry.bolt,
              entry.status,
              entry.handle,
            ]),
          ).toEqual(
            model.map((entry) => [entry.bolt, entry.status, entry.handle]),
          );
        }
      }),
      { numRuns: 30, includeErrorInReport: true },
    );
  });
});

describe("loop-state-resume restart", () => {
  function restartRoot(): string {
    const root = makeIntentRoot({
      [A]: { type: VERIFIED, status: "in-progress" },
      [B]: { type: VERIFIED, status: "in-progress" },
      [C]: { type: SIMPLE, status: "in-progress", stage: "implement" },
      [D]: { status: "in-progress" },
    });
    writeRunState(root, [
      runEntry(A, { backend: "orca", handle: "orca-a" }),
      runEntry(B, { backend: "subagent", handle: "agent-b" }),
      runEntry(C, { backend: "orca", handle: "orca-c" }),
      finishedRun(D, { backend: "orca", handle: "orca-d" }),
    ]);
    return root;
  }

  it("loop-state-resume#AC-3 after a restart orca runs follow their worker and subagent runs are lost with a resume hint", async () => {
    const root = restartRoot();

    const view = await stateOf(
      root,
      fakePorts({ workers: { "orca-a": "alive", "orca-c": "dead" } }).ports,
    );

    expect(view.runs).toHaveLength(4);
    expect(runOf(view, 0)).toMatchObject({
      bolt: A,
      status: "running",
      recorded_status: "running",
      resume_hint: null,
    });
    const subagent = runOf(view, 1);
    expect(subagent).toMatchObject({ bolt: B, status: "lost" });
    expect(subagent.resume_hint).toContain(`aidlc-gate status --bolt ${B}`);
    expect(subagent.resume_hint).toContain(`aidlc-run start ${B} --resume`);
    const dead = runOf(view, 2);
    expect(dead).toMatchObject({ bolt: C, status: "lost" });
    expect(dead.resume_hint).toContain("implement");
    expect(dead.resume_hint).toContain(`aidlc-run start ${C} --resume`);
    expect(dead.resume_hint).not.toContain("aidlc-gate status");
    expect(runOf(view, 3)).toMatchObject({
      bolt: D,
      status: "finished",
      resume_hint: null,
    });
  });

  it("loop-state-resume#EC-3 an unreachable Orca reports orca runs unknown with probe notes", async () => {
    const root = restartRoot();

    const view = await stateOf(
      root,
      fakePorts({ workers: { "orca-a": "unknown", "orca-c": "unknown" } })
        .ports,
    );

    for (const index of [0, 2]) {
      const entry = runOf(view, index);
      expect(entry.status, String(index)).toBe("unknown");
      expect(entry.probe_notes.length, String(index)).toBeGreaterThan(0);
    }
    expect(runOf(view, 1).status).toBe("lost");
  });

  it("loop-state-resume#AC-3 restart classification is idempotent and leaves the state file unchanged", async () => {
    const root = restartRoot();
    const before = readFileSync(runStateFile(root), "utf8");
    const ports = fakePorts({ workers: { "orca-a": "alive" } }).ports;

    const first = await run(
      root,
      ["state", "--intent", INTENT, "--json"],
      ports,
    );
    const second = await run(
      root,
      ["state", "--intent", INTENT, "--json"],
      ports,
    );

    expect(first.exitCode).toBe(0);
    expect(second.stdout).toBe(first.stdout);
    expect(readFileSync(runStateFile(root), "utf8")).toBe(before);
  });

  it("loop-state-resume#AC-3 state reports last commit, last phase change and last progress per run", async () => {
    const repo = makeTopicRepo({ [A]: {}, [B]: {} });
    const phaseState = (bolt: string): Record<string, string> => ({
      [`memory-bank/bolts/${bolt}/verification/state.json`]: JSON.stringify({
        schema: "aidlc-loop-state/v1",
        bolt,
        phase: "test-authoring",
        updated: "2026-10-20T12:40:00Z",
        history: [
          { at: "2026-10-20T12:05:00Z", event: "init", to: "planning" },
          {
            at: "2026-10-20T12:20:00Z",
            event: "phase",
            from: "planning",
            to: "test-authoring",
          },
          { at: "2026-10-20T12:40:00Z", event: "heartbeat" },
        ],
      }),
    });
    const early = addBoltWorktree(repo, A);
    commitWork(early, A, "2026-10-20T12:10:00Z");
    writeFiles(early, phaseState(A));
    const late = addBoltWorktree(repo, B);
    commitWork(late, B, "2026-10-20T12:50:00Z");
    writeFiles(late, phaseState(B));
    writeRunState(repo, [
      runEntry(A, { worktree: early, branch: `bolt/${A}`, handle: "orca-a" }),
      runEntry(B, { worktree: late, branch: `bolt/${B}`, handle: "orca-b" }),
    ]);

    const view = await stateOf(
      repo,
      fakePorts({ workers: { "orca-a": "alive", "orca-b": "alive" } }).ports,
    );

    const times = (entry: ClassifiedRun): (number | null)[] =>
      [entry.last_commit, entry.last_phase_change, entry.last_progress].map(
        (value) => (value === null ? null : Date.parse(value)),
      );
    expect(times(runOf(view, 0))).toEqual([
      Date.parse("2026-10-20T12:10:00Z"),
      Date.parse("2026-10-20T12:20:00Z"),
      Date.parse("2026-10-20T12:20:00Z"),
    ]);
    expect(times(runOf(view, 1))).toEqual([
      Date.parse("2026-10-20T12:50:00Z"),
      Date.parse("2026-10-20T12:20:00Z"),
      Date.parse("2026-10-20T12:50:00Z"),
    ]);
  });
});

describe("loop-state-resume resume", () => {
  function lostRoot(): { root: string; worktree: string } {
    const root = makeIntentRoot({ [A]: {}, [B]: {} });
    const worktree = realpathSync(makeTempDir("aidlc-scheduler-wt-"));
    writeRunState(root, [
      finishedRun(A),
      runEntry(B, {
        backend: "subagent",
        handle: "agent-1",
        worktree,
        branch: `bolt/${B}`,
      }),
    ]);
    return { root, worktree };
  }

  it("loop-state-resume#AC-4 resumeRun reuses the worktree and the branch and links the previous run", async () => {
    const { root, worktree } = lostRoot();

    const resumed = await resumeRun(
      root,
      INTENT,
      B,
      {
        backend: "orca",
        rule: "R1",
        model: "fixture-model-2",
        effort: null,
        limits: DEFAULT_LIMITS,
      },
      { now: () => new Date("2026-10-20T14:00:00Z") },
    );

    const runs = readRunStateFile(root).runs;
    expect(resumed.index).toBe(2);
    expect(runs).toHaveLength(3);
    expect(runs[2]).toMatchObject({
      bolt: B,
      backend: "orca",
      rule: "R1",
      model: "fixture-model-2",
      worktree,
      branch: `bolt/${B}`,
      handle: null,
      status: "starting",
      started: "2026-10-20T14:00:00Z",
      ended: null,
      resumes: 1,
    });
    expect(resumed.run).toEqual(runs[2]);
  });

  it("loop-state-resume#AC-4 resumeRun is refused when the recorded worktree is gone or the bolt has no run", async () => {
    const { root, worktree } = lostRoot();
    rmSync(worktree, { recursive: true, force: true });
    const before = readFileSync(runStateFile(root), "utf8");
    const resume = {
      backend: "orca" as const,
      rule: "R1",
      model: "fixture-model",
      effort: null,
      limits: DEFAULT_LIMITS,
    };

    const gone = await rejection(resumeRun(root, INTENT, B, resume));
    const none = await rejection(resumeRun(root, INTENT, C, resume));

    expect(gone).toMatchObject({ exitCode: 3 });
    expect((gone as Error).message).toContain(worktree);
    expect(none).toMatchObject({ exitCode: 3 });
    expect(readFileSync(runStateFile(root), "utf8")).toBe(before);
  });
});

describe("loop-state-resume corrupted state", () => {
  it("loop-state-resume#EC-1 a corrupted state file exits 5 naming the file and is not overwritten", async () => {
    const root = makeIntentRoot({ [A]: {} });
    const file = runStateFile(root);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '{"schema": "aidlc-run-state/v1", "runs": [');

    const read = await rejection(readRunState(root, INTENT));
    const write = await rejection(recordRun(root, INTENT, newRun(A)));
    const state = errorOf(
      await run(root, ["state", "--intent", INTENT, "--json"]),
      5,
    );
    const next = errorOf(
      await run(root, ["next", "--intent", INTENT, "--json"]),
      5,
    );

    expect(read).toMatchObject({ exitCode: 5 });
    expect((read as Error).message).toContain(RELATIVE_STATE);
    expect(write).toMatchObject({ exitCode: 5 });
    expect(state.message).toContain(RELATIVE_STATE);
    expect(next.message).toContain(RELATIVE_STATE);
    expect(readFileSync(file, "utf8")).toBe(
      '{"schema": "aidlc-run-state/v1", "runs": [',
    );
  });

  it("loop-state-resume#EC-1 a state file of the wrong shape exits 5", async () => {
    const root = makeIntentRoot({ [A]: {} });
    const shapes: readonly unknown[] = [
      [],
      { schema: "aidlc-run-state/v2", intent: INTENT, runs: [] },
      { schema: "aidlc-run-state/v1", intent: INTENT, runs: "none" },
      { schema: "aidlc-run-state/v1", intent: INTENT, runs: [{ bolt: A }] },
      {
        schema: "aidlc-run-state/v1",
        intent: INTENT,
        runs: [{ ...runEntry(A), bolt: "../escape" }],
      },
    ];
    for (const shape of shapes) {
      const file = runStateFile(root);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(shape));

      const read = await rejection(readRunState(root, INTENT));

      expect(read, JSON.stringify(shape)).toMatchObject({ exitCode: 5 });
      expect((read as Error).message).toContain(RELATIVE_STATE);
    }
  });
});
