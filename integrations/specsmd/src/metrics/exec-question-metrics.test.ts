// EN: Execution, run record and question metrics of `aidlc-metrics intent` on fixture repositories.
// RU: Метрики выполнения, записей запусков и вопросов команды `aidlc-metrics intent` на репозиториях-фикстурах.
import { afterEach, describe, expect, it } from "vitest";
import type { ExcludedBolt, LatencySummary } from "./types.js";
import {
  FX_EXEC_A,
  FX_EXEC_B,
  FX_EXEC_C,
  FX_GAMMA,
  FX_OTHER,
  boltMd,
  boltPath,
  cleanupTempDirs,
  decisionLine,
  execIntentFiles,
  intentPath,
  makeMinimalRepo,
  metricOf,
  nonZero,
  okValue,
  questionLine,
  requirementsMd,
  runJson,
  runMetrics,
  runRecordLine,
  type ExecBoltSpec,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const EXEC_INTENT = "fx-exec-0000dddd";
const STORY_BOLTS: readonly ExecBoltSpec[] = [
  { id: FX_EXEC_A, started: "10:00", completed: "12:00" },
  { id: FX_EXEC_B, started: "11:00", completed: "13:00" },
  { id: FX_EXEC_C, started: "14:00", completed: "15:00" },
];

const execRepo = (bolts: readonly ExecBoltSpec[]): string =>
  makeMinimalRepo(execIntentFiles(EXEC_INTENT, bolts));

const unavailable = (
  metrics: Parameters<typeof metricOf>[0],
  name: string,
): string | null => {
  const metric = metricOf(metrics, name);
  expect(metric.status, name).toBe("unavailable");
  expect(metric.value, name).toBeNull();
  return metric.reason;
};

describe("aidlc-metrics execution metrics", () => {
  it("reports bolts, maximum concurrency and the two waves of the story fixture", async () => {
    const root = execRepo(STORY_BOLTS);

    const set = await runJson(root, ["intent", EXEC_INTENT]);

    expect(okValue(set.metrics, "exec.bolts")).toBe(3);
    expect(okValue(set.metrics, "exec.max_concurrent_bolts")).toBe(2);
    expect(okValue(set.metrics, "exec.waves")).toBe(2);
    expect(okValue(set.metrics, "exec.waves_detail")).toMatchObject([
      {
        bolts: [FX_EXEC_A, FX_EXEC_B],
        wall_s: 10800,
        sum_s: 14400,
        speedup: 0.75,
      },
      { bolts: [FX_EXEC_C], wall_s: 3600, sum_s: 3600, speedup: 1 },
    ]);
  });

  it("reports the parallel speedup as a ratio over waves of at least 2 bolts", async () => {
    const root = execRepo(STORY_BOLTS);

    const set = await runJson(root, ["intent", EXEC_INTENT]);

    expect(okValue(set.metrics, "exec.parallel_speedup")).toBe(0.75);
    expect(metricOf(set.metrics, "exec.parallel_speedup").unit).toBe("ratio");
  });

  it("marks the parallel speedup unavailable without a wave of at least 2 bolts", async () => {
    const root = execRepo([
      { id: FX_EXEC_A, started: "10:00", completed: "11:00" },
      { id: FX_EXEC_B, started: "12:00", completed: "13:00" },
    ]);

    const set = await runJson(root, ["intent", EXEC_INTENT]);

    expect(unavailable(set.metrics, "exec.parallel_speedup")).toBe(
      "no wave with at least 2 bolts",
    );
  });

  it("excludes bolts with a missing time or a status other than complete and still measures the others", async () => {
    const missingCompleted = "fx-exec-d-0000dddd";
    const notComplete = "fx-exec-e-0000dddd";
    const missingStarted = "fx-exec-f-0000dddd";
    const root = execRepo([
      ...STORY_BOLTS,
      { id: missingCompleted, started: "10:30", completed: null },
      {
        id: notComplete,
        started: "14:30",
        completed: "16:00",
        status: "in-progress",
      },
      { id: missingStarted, started: null, completed: "14:45" },
    ]);

    const set = await runJson(root, ["intent", EXEC_INTENT]);

    const excluded = okValue(
      set.metrics,
      "exec.excluded_bolts",
    ) as readonly ExcludedBolt[];
    const reasonOf = (bolt: string): string =>
      excluded.find((item) => item.bolt === bolt)?.reason ??
      expect.fail(`${bolt} is not excluded`);
    expect(excluded.map((item) => item.bolt).sort()).toEqual(
      [missingCompleted, notComplete, missingStarted].sort(),
    );
    expect(reasonOf(missingCompleted)).toContain("completed");
    expect(reasonOf(missingStarted)).toContain("started");
    expect(reasonOf(notComplete)).toContain("status");
    expect(okValue(set.metrics, "exec.waves_detail")).toMatchObject([
      { bolts: [FX_EXEC_A, FX_EXEC_B], wall_s: 10800, sum_s: 14400 },
      { bolts: [FX_EXEC_C], wall_s: 3600, sum_s: 3600 },
    ]);
    expect(okValue(set.metrics, "exec.max_concurrent_bolts")).toBe(2);
    expect(okValue(set.metrics, "exec.parallel_speedup")).toBe(0.75);
  });

  it("excludes a bolt completed before it started", async () => {
    const inverted = "fx-exec-g-0000dddd";
    const root = execRepo([
      ...STORY_BOLTS,
      { id: inverted, started: "16:00", completed: "15:30" },
    ]);

    const set = await runJson(root, ["intent", EXEC_INTENT]);

    const excluded = okValue(
      set.metrics,
      "exec.excluded_bolts",
    ) as readonly ExcludedBolt[];
    expect(excluded).toHaveLength(1);
    expect(excluded[0]?.bolt).toBe(inverted);
    expect(excluded[0]?.reason).toContain("completed before started");
    expect(okValue(set.metrics, "exec.waves")).toBe(2);
  });

  it("puts two bolts that only touch into separate waves", async () => {
    const root = execRepo([
      { id: FX_EXEC_A, started: "10:00", completed: "12:00" },
      { id: FX_EXEC_B, started: "12:00", completed: "13:00" },
    ]);

    const set = await runJson(root, ["intent", EXEC_INTENT]);

    expect(okValue(set.metrics, "exec.waves")).toBe(2);
    expect(okValue(set.metrics, "exec.max_concurrent_bolts")).toBe(1);
    expect(okValue(set.metrics, "exec.waves_detail")).toMatchObject([
      { bolts: [FX_EXEC_A], wall_s: 7200, sum_s: 7200, speedup: 1 },
      { bolts: [FX_EXEC_B], wall_s: 3600, sum_s: 3600, speedup: 1 },
    ]);
  });

  it("reports concurrency 1 and an unavailable speedup for a single bolt intent", async () => {
    const root = execRepo([
      { id: FX_EXEC_A, started: "10:00", completed: "12:00" },
    ]);

    const set = await runJson(root, ["intent", EXEC_INTENT]);

    expect(okValue(set.metrics, "exec.max_concurrent_bolts")).toBe(1);
    expect(unavailable(set.metrics, "exec.parallel_speedup")).toBe(
      "no wave with at least 2 bolts",
    );
  });
});

const RUNS_INTENT = "fx-runs-0000ffff";
const RUNS_A = "fx-runs-a-0000ffff";
const RUNS_B = "fx-runs-b-0000ffff";

// EN: Two bolts of the intent, one bolt of another intent, run record files of bolts and of the intent.
// RU: Два болта интента, один болт другого интента, файлы записей запусков болтов и интента.
function runsFiles(intentLines: readonly string[]): Record<string, string> {
  const lines = (items: readonly string[]): string => `${items.join("\n")}\n`;
  return {
    [intentPath(RUNS_INTENT, "requirements.md")]: requirementsMd(
      RUNS_INTENT,
      null,
    ),
    [boltPath(RUNS_A)]: boltMd({
      id: RUNS_A,
      unit: "fx-runs",
      intent: RUNS_INTENT,
    }),
    [boltPath(RUNS_B)]: boltMd({
      id: RUNS_B,
      unit: "fx-runs",
      intent: RUNS_INTENT,
    }),
    [intentPath(FX_OTHER, "requirements.md")]: requirementsMd(FX_OTHER, null),
    [boltPath(FX_GAMMA)]: boltMd({
      id: FX_GAMMA,
      unit: "fx-misc",
      intent: FX_OTHER,
    }),
    [boltPath(RUNS_A, "model-runs.jsonl")]: lines([
      runRecordLine({ bolt: RUNS_A }, "subagent"),
      runRecordLine({ bolt: RUNS_A }, "subagent"),
      runRecordLine({ bolt: RUNS_A }, "orca"),
    ]),
    [boltPath(RUNS_B, "model-runs.jsonl")]: lines([
      runRecordLine({ bolt: RUNS_B }, "session"),
      '{"ts":"2026-10-11T10:00:00Z","stage":',
    ]),
    [boltPath(FX_GAMMA, "model-runs.jsonl")]: lines([
      runRecordLine({ bolt: FX_GAMMA }, "orca"),
      runRecordLine({ bolt: FX_GAMMA }, "orca"),
    ]),
    [intentPath(RUNS_INTENT, "model-runs.jsonl")]: lines(intentLines),
  };
}

describe("aidlc-metrics run record metrics", () => {
  it("counts the run records of the intent per executor and the skipped malformed lines", async () => {
    const root = makeMinimalRepo(
      runsFiles([runRecordLine({ intent: RUNS_INTENT }, "subagent")]),
    );

    const set = await runJson(root, ["intent", RUNS_INTENT]);

    expect(nonZero(okValue(set.metrics, "exec.runs_by_executor"))).toEqual({
      orca: 1,
      subagent: 3,
      session: 1,
    });
    expect(okValue(set.metrics, "exec.runs_skipped_lines")).toBe(1);
  });

  it("marks runs by executor unavailable without any run record file", async () => {
    const root = makeMinimalRepo(execIntentFiles(EXEC_INTENT, STORY_BOLTS));

    const set = await runJson(root, ["intent", EXEC_INTENT]);

    expect(unavailable(set.metrics, "exec.runs_by_executor")).toBe(
      "no run records",
    );
  });

  it("ignores a run record of a bolt of another intent in the intent-level file", async () => {
    const root = makeMinimalRepo(
      runsFiles([
        runRecordLine({ intent: RUNS_INTENT }, "subagent"),
        runRecordLine({ bolt: FX_GAMMA }, "orca"),
        runRecordLine({ bolt: FX_GAMMA }, "session"),
      ]),
    );

    const set = await runJson(root, ["intent", RUNS_INTENT]);

    expect(nonZero(okValue(set.metrics, "exec.runs_by_executor"))).toEqual({
      orca: 1,
      subagent: 3,
      session: 1,
    });
  });
});

const Q_INTENT = "fx-q-0000abcd";
const Q_BOLT = "fx-q-a-0000abcd";
const QUESTION_METRICS = [
  "questions.count_by_kind",
  "questions.latency_shown_s",
  "questions.latency_answered_s",
  "questions.worker_idle_s",
  "decisions.human_by_level",
];

// EN: Three answered questions: shown after 30, 10, 50 s and answered after 90, 60, 120 s.
// RU: Три отвеченных вопроса: показаны через 30, 10, 50 с и отвечены через 90, 60, 120 с.
const ANSWERED = [
  questionLine({
    id: "q-00000001",
    kind: "checkpoint",
    asked_at: "2026-10-11T10:00:00Z",
    shown_at: "2026-10-11T10:00:30Z",
    answered_at: "2026-10-11T10:01:30Z",
  }),
  questionLine({
    id: "q-00000002",
    kind: "checkpoint",
    asked_at: "2026-10-11T11:00:00Z",
    shown_at: "2026-10-11T11:00:10Z",
    answered_at: "2026-10-11T11:01:00Z",
  }),
  questionLine({
    id: "q-00000003",
    kind: "procedural",
    asked_at: "2026-10-11T12:00:00Z",
    shown_at: "2026-10-11T12:00:50Z",
    answered_at: "2026-10-11T12:02:00Z",
  }),
];

function questionsRepo(eventLines: readonly string[] | null): string {
  const files: Record<string, string> = {
    [intentPath(Q_INTENT, "requirements.md")]: requirementsMd(Q_INTENT, null),
    [boltPath(Q_BOLT)]: boltMd({ id: Q_BOLT, unit: "fx-q", intent: Q_INTENT }),
  };
  if (eventLines !== null) {
    files[intentPath(Q_INTENT, "events.jsonl")] =
      eventLines.length === 0 ? "" : `${eventLines.join("\n")}\n`;
  }
  return makeMinimalRepo(files);
}

describe("aidlc-metrics question metrics", () => {
  it("marks every question metric unavailable without an event log and exits 0", async () => {
    const root = questionsRepo(null);

    const run = await runMetrics(root, ["intent", Q_INTENT, "--json"]);

    expect(run.code, run.stderr).toBe(0);
    const set = JSON.parse(run.stdout) as Awaited<ReturnType<typeof runJson>>;
    for (const name of QUESTION_METRICS) {
      expect(unavailable(set.metrics, name), name).toBe(
        `event log memory-bank/intents/${Q_INTENT}/events.jsonl not found`,
      );
    }
  });

  it("reports counts by kind, latency p50 and max, and worker idle time of answered questions", async () => {
    const root = questionsRepo(ANSWERED);

    const set = await runJson(root, ["intent", Q_INTENT]);

    expect(okValue(set.metrics, "questions.count_by_kind")).toEqual({
      checkpoint: 2,
      procedural: 1,
    });
    expect(
      okValue(set.metrics, "questions.latency_shown_s") as LatencySummary,
    ).toMatchObject({ p50: 30, max: 50 });
    expect(
      okValue(set.metrics, "questions.latency_answered_s") as LatencySummary,
    ).toMatchObject({ p50: 90, max: 120 });
    expect(okValue(set.metrics, "questions.worker_idle_s")).toBe(270);
    expect(okValue(set.metrics, "questions.pending")).toBe(0);
  });

  it("counts a question without answered_at as pending and leaves it out of the latencies", async () => {
    const root = questionsRepo([
      ...ANSWERED,
      questionLine({
        id: "q-00000004",
        kind: "checkpoint",
        asked_at: "2026-10-11T13:00:00Z",
        shown_at: "2026-10-11T13:16:40Z",
      }),
    ]);

    const set = await runJson(root, ["intent", Q_INTENT]);

    expect(okValue(set.metrics, "questions.pending")).toBe(1);
    expect(
      okValue(set.metrics, "questions.latency_shown_s") as LatencySummary,
    ).toMatchObject({ p50: 30, max: 50 });
    expect(
      okValue(set.metrics, "questions.latency_answered_s") as LatencySummary,
    ).toMatchObject({ p50: 90, max: 120 });
    expect(okValue(set.metrics, "questions.worker_idle_s")).toBe(270);
  });

  it("counts human and coordinator decisions per autonomy level", async () => {
    const root = questionsRepo([
      decisionLine("d-00000001", "human", "supervised"),
      decisionLine("d-00000002", "human", "supervised"),
      decisionLine("d-00000003", "human", "assisted"),
      decisionLine("d-00000004", "coordinator", "assisted"),
      decisionLine("d-00000005", "coordinator", "autonomous"),
      decisionLine("d-00000006", "coordinator", "autonomous"),
      decisionLine("d-00000007", "human", "autonomous"),
    ]);

    const set = await runJson(root, ["intent", Q_INTENT]);

    expect(nonZero(okValue(set.metrics, "decisions.human_by_level"))).toEqual({
      supervised: 2,
      assisted: 1,
      autonomous: 1,
    });
    expect(
      nonZero(okValue(set.metrics, "decisions.coordinator_by_level")),
    ).toEqual({ assisted: 1, autonomous: 2 });
  });

  it("skips a line that is not JSON and a record of unknown type, counts them and exits 0", async () => {
    const root = questionsRepo([
      ANSWERED[0] ?? "",
      '{"v":1,"type":"question","id":"q-0000',
      JSON.stringify({ v: 1, type: "mystery", id: "x-00000001" }),
    ]);

    const run = await runMetrics(root, ["intent", Q_INTENT, "--json"]);

    expect(run.code, run.stderr).toBe(0);
    const set = JSON.parse(run.stdout) as Awaited<ReturnType<typeof runJson>>;
    expect(okValue(set.metrics, "questions.skipped_lines")).toBe(2);
    expect(okValue(set.metrics, "questions.count_by_kind")).toEqual({
      checkpoint: 1,
    });
  });

  it("reports zero counts and unavailable latencies for an empty event log", async () => {
    const root = questionsRepo([]);

    const set = await runJson(root, ["intent", Q_INTENT]);

    const counts = okValue(set.metrics, "questions.count_by_kind");
    expect(nonZero(counts)).toEqual({});
    expect(okValue(set.metrics, "questions.pending")).toBe(0);
    for (const name of [
      "questions.latency_shown_s",
      "questions.latency_answered_s",
    ]) {
      expect(unavailable(set.metrics, name), name).toBe(
        "no answered questions",
      );
    }
  });

  it("uses a question without shown_at for the answered latency only", async () => {
    const root = questionsRepo([
      ...ANSWERED,
      questionLine({
        id: "q-00000005",
        kind: "procedural",
        asked_at: "2026-10-11T14:00:00Z",
        answered_at: "2026-10-11T14:10:00Z",
      }),
    ]);

    const set = await runJson(root, ["intent", Q_INTENT]);

    expect(
      okValue(set.metrics, "questions.latency_shown_s") as LatencySummary,
    ).toMatchObject({ p50: 30, max: 50 });
    expect(
      (okValue(set.metrics, "questions.latency_answered_s") as LatencySummary)
        .max,
    ).toBe(600);
    expect(okValue(set.metrics, "questions.worker_idle_s")).toBe(870);
  });
});

describe("aidlc-metrics run record paths", () => {
  it("does not read a run record file outside memory-bank/bolts through a bolt id with parent segments", async () => {
    // EN: Bolt document whose frontmatter id climbs from memory-bank/bolts to the root of the work tree.
    // RU: Документ болта, идентификатор которого во frontmatter поднимается из memory-bank/bolts в корень рабочего дерева.
    const intent = "fx-trav-0000abcd";
    const bolt = "fx-trav-a-0000abcd";
    const crafted = "../../outside";
    const root = makeMinimalRepo({
      [intentPath(intent, "requirements.md")]: requirementsMd(intent, null),
      [boltPath(bolt)]: boltMd({ id: bolt, unit: "fx-trav", intent }),
      [boltPath(bolt, "model-runs.jsonl")]:
        `${runRecordLine({ bolt }, "subagent")}\n`,
      [boltPath("fx-trav-crafted")]: boltMd({
        id: crafted,
        unit: "fx-trav",
        intent,
      }),
      "outside/model-runs.jsonl": [
        runRecordLine({ intent }, "orca"),
        runRecordLine({ intent }, "orca"),
        "not a run record",
        "",
      ].join("\n"),
    });

    const set = await runJson(root, ["intent", intent]);

    expect(nonZero(okValue(set.metrics, "exec.runs_by_executor"))).toEqual({
      subagent: 1,
    });
    expect(okValue(set.metrics, "exec.runs_skipped_lines")).toBe(0);
  });
});
