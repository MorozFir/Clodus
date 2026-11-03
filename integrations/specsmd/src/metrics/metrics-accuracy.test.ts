// EN: Accuracy of `aidlc-metrics`: reader errors are reported, times without an offset are UTC, shallow clones are a
// EN: named limit, merge subjects name their branch, symlinked inputs are refused, durations are whole seconds, bolts
// EN: are addressed by their directory, worktree spellings are compared resolved, and the plain table shows the JSON
// EN: values.
// RU: Точность `aidlc-metrics`: ошибки чтения сообщаются, времена без смещения - UTC, поверхностный клон - названное
// RU: ограничение, темы слияний называют свою ветку, символические ссылки на входы отклоняются, длительности - целые
// RU: секунды, болты адресуются по каталогу, написания рабочих каталогов сравниваются разрешенными, а обычная таблица
// RU: показывает значения JSON.
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eventLogMetrics } from "./question-metrics.js";
import {
  FX_INTENT,
  boltMd,
  boltPath,
  cleanupTempDirs,
  commitChange,
  gitSync,
  intentPath,
  makeFixtureRepo,
  makeMinimalRepo,
  makeTempDir,
  mergeNoFf,
  metricOf,
  okValue,
  questionLine,
  requirementsMd,
  runJson,
  runMetrics,
  runRecordLine,
  writeFiles,
} from "./test-helpers.js";
import type { LatencySummary, Metric, WaveDetail } from "./types.js";

afterEach(cleanupTempDirs);

const ACC_INTENT = "fx-acc-0000eeee";
const ACC_BOLT = "fx-acc-a-0000eeee";

// EN: Intent without `git:` block and one complete bolt of 10:00-12:00 UTC on 2026-10-11.
// RU: Интент без блока `git:` и один завершенный болт 10:00-12:00 UTC 2026-10-11.
function accuracyFiles(
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    [intentPath(ACC_INTENT, "requirements.md")]: requirementsMd(
      ACC_INTENT,
      null,
    ),
    [boltPath(ACC_BOLT)]: boltMd({
      id: ACC_BOLT,
      unit: "fx-acc",
      intent: ACC_INTENT,
      started: "2026-10-11T10:00:00Z",
      completed: "2026-10-11T12:00:00Z",
    }),
    ...extra,
  };
}

const eventLog = (lines: readonly string[]): string => `${lines.join("\n")}\n`;

// EN: Runs `aidlc-metrics intent` with and without `--json` and requires exit 3, an empty stdout and every fragment in
// EN: stderr.
// RU: Запускает `aidlc-metrics intent` с `--json` и без него и требует код 3, пустой stdout и каждый фрагмент в stderr.
async function expectRefused(
  root: string,
  intent: string,
  fragments: readonly (string | RegExp)[],
): Promise<void> {
  for (const json of [false, true]) {
    const argv = ["intent", intent, ...(json ? ["--json"] : [])];
    const label = argv.join(" ");

    const run = await runMetrics(root, argv);

    expect(run.code, `${label}: ${run.stderr}`).toBe(3);
    expect(run.stdout, label).toBe("");
    for (const fragment of fragments) {
      if (typeof fragment === "string") {
        expect(run.stderr, label).toContain(fragment);
      } else {
        expect(run.stderr, label).toMatch(fragment);
      }
    }
  }
}

describe("metrics accuracy: reader errors are reported", () => {
  it("refuses an intent whose directory cannot be inspected with exit 3 naming the path and the cause, not as missing", async () => {
    // EN: The intent directory is a symbolic link to itself: stat fails with ELOOP, the entry exists.
    // RU: Каталог интента - символическая ссылка на себя: stat завершается ELOOP, запись существует.
    const intent = "fx-loop-0000eeee";
    const root = makeMinimalRepo(accuracyFiles());
    symlinkSync(intent, join(root, "memory-bank", "intents", intent));

    await expectRefused(root, intent, [
      `memory-bank/intents/${intent}`,
      /ELOOP|symbolic link|symlink/i,
    ]);
    const run = await runMetrics(root, ["intent", intent]);
    expect(run.stderr).not.toContain("does not exist");
  });

  it("refuses an event log that cannot be read with exit 3 naming the path and the cause", async () => {
    // EN: `events.jsonl` is a directory: reading it fails with EISDIR.
    // RU: `events.jsonl` - каталог: чтение завершается EISDIR.
    const root = makeMinimalRepo(accuracyFiles());
    mkdirSync(join(root, intentPath(ACC_INTENT, "events.jsonl")));

    await expectRefused(root, ACC_INTENT, [
      intentPath(ACC_INTENT, "events.jsonl"),
      /EISDIR|directory/i,
    ]);
  });

  it("refuses a bolt document with unparseable frontmatter with exit 3 naming the file", async () => {
    const broken = "fx-acc-broken-0000eeee";
    const root = makeMinimalRepo(
      accuracyFiles({
        [boltPath(broken)]: [
          "---",
          `id: ${broken}`,
          `intent: ${ACC_INTENT}`,
          "status: [complete",
          "---",
          "",
          "# Bolt",
          "",
        ].join("\n"),
      }),
    );

    await expectRefused(root, ACC_INTENT, [boltPath(broken)]);
  });

  it("refuses a requirements document with unparseable frontmatter with exit 3 naming the file", async () => {
    const root = makeMinimalRepo(
      accuracyFiles({
        [intentPath(ACC_INTENT, "requirements.md")]: [
          "---",
          `intent: ${ACC_INTENT}`,
          "git: {topic_branch: fx/acc",
          "---",
          "",
          "# Requirements",
          "",
        ].join("\n"),
      }),
    );

    await expectRefused(root, ACC_INTENT, [
      intentPath(ACC_INTENT, "requirements.md"),
    ]);
  });

  it("counts a question with inverted times in questions.skipped_lines and leaves it out of the latencies", async () => {
    const root = makeMinimalRepo(
      accuracyFiles({
        [intentPath(ACC_INTENT, "events.jsonl")]: eventLog([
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
            shown_at: "2026-10-11T10:59:00Z",
            answered_at: "2026-10-11T10:58:00Z",
          }),
        ]),
      }),
    );

    const set = await runJson(root, ["intent", ACC_INTENT]);

    expect(okValue(set.metrics, "questions.skipped_lines")).toBe(1);
    expect(
      okValue(set.metrics, "questions.latency_shown_s") as LatencySummary,
    ).toEqual({ p50: 30, max: 30 });
    expect(
      okValue(set.metrics, "questions.latency_answered_s") as LatencySummary,
    ).toEqual({ p50: 90, max: 90 });
    expect(okValue(set.metrics, "questions.worker_idle_s")).toBe(90);
  });

  it("counts a question with an unparseable time in questions.skipped_lines and leaves it out of the latencies", async () => {
    const root = makeMinimalRepo(
      accuracyFiles({
        [intentPath(ACC_INTENT, "events.jsonl")]: eventLog([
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
            asked_at: "yesterday morning",
            shown_at: "2026-10-11T11:00:30Z",
            answered_at: "2026-10-11T11:01:30Z",
          }),
        ]),
      }),
    );

    const set = await runJson(root, ["intent", ACC_INTENT]);

    expect(okValue(set.metrics, "questions.skipped_lines")).toBe(1);
    expect(
      okValue(set.metrics, "questions.latency_answered_s") as LatencySummary,
    ).toEqual({ p50: 90, max: 90 });
    expect(okValue(set.metrics, "questions.worker_idle_s")).toBe(90);
  });
});

describe("metrics accuracy: times without an offset are UTC", () => {
  // EN: A zone east of UTC without daylight saving: a time read as local is 9 hours off.
  // RU: Пояс восточнее UTC без летнего времени: время, прочитанное как местное, смещено на 9 часов.
  const zone = "Asia/Tokyo";
  let saved: string | undefined;

  beforeEach(() => {
    saved = process.env["TZ"];
    process.env["TZ"] = zone;
  });

  afterEach(() => {
    if (saved === undefined) {
      delete process.env["TZ"];
    } else {
      process.env["TZ"] = saved;
    }
  });

  it("reads bolt started and completed without an offset as UTC", async () => {
    expect(new Date(Date.UTC(2026, 9, 11)).getTimezoneOffset()).toBe(-540);
    const root = makeMinimalRepo(
      accuracyFiles({
        [boltPath(ACC_BOLT)]: boltMd({
          id: ACC_BOLT,
          unit: "fx-acc",
          intent: ACC_INTENT,
          started: "2026-10-11T10:00:00",
          completed: '"2026-10-11T12:00:00Z"',
        }),
      }),
    );

    const set = await runJson(root, ["intent", ACC_INTENT]);

    expect(okValue(set.metrics, "exec.bolts")).toBe(1);
    expect(okValue(set.metrics, "exec.waves_detail")).toEqual([
      { bolts: [ACC_BOLT], wall_s: 7200, sum_s: 7200, speedup: 1 },
    ]);
  });

  it("reads question times without an offset as UTC", async () => {
    const root = makeMinimalRepo(
      accuracyFiles({
        [intentPath(ACC_INTENT, "events.jsonl")]: eventLog([
          questionLine({
            id: "q-00000001",
            kind: "checkpoint",
            asked_at: "2026-10-11T10:00:00",
            shown_at: "2026-10-11T10:00:30Z",
            answered_at: "2026-10-11T10:01:30Z",
          }),
        ]),
      }),
    );

    const set = await runJson(root, ["intent", ACC_INTENT]);

    expect(
      okValue(set.metrics, "questions.latency_shown_s") as LatencySummary,
    ).toEqual({ p50: 30, max: 30 });
    expect(
      okValue(set.metrics, "questions.latency_answered_s") as LatencySummary,
    ).toEqual({ p50: 90, max: 90 });
    expect(okValue(set.metrics, "questions.skipped_lines")).toBe(0);
  });

  it("property: a frontmatter time without an offset is the same instant as the same text with the suffix Z", async () => {
    // EN: `started` is written without an offset, `completed` one hour later with `Z`; the bolt lasts exactly one hour
    // EN: only when `started` is the instant of its text with `Z`.
    // RU: `started` записан без смещения, `completed` на час позже с `Z`; болт длится ровно час, только если `started` -
    // RU: момент его текста с `Z`.
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 86_400 * 365 }),
        fc.boolean(),
        fc.boolean(),
        async (seconds, millis, quoted) => {
          const start = Date.UTC(2026, 0, 1) + seconds * 1000;
          const iso = new Date(start).toISOString();
          const local = millis ? iso.slice(0, -1) : iso.slice(0, 19);
          const root = makeMinimalRepo(
            accuracyFiles({
              [boltPath(ACC_BOLT)]: boltMd({
                id: ACC_BOLT,
                unit: "fx-acc",
                intent: ACC_INTENT,
                started: quoted ? `"${local}"` : local,
                completed: new Date(start + 3_600_000).toISOString(),
              }),
            }),
          );

          const set = await runJson(root, ["intent", ACC_INTENT]);

          expect(okValue(set.metrics, "exec.waves_detail")).toEqual([
            { bolts: [ACC_BOLT], wall_s: 3600, sum_s: 3600, speedup: 1 },
          ]);
        },
      ),
      { numRuns: 25, includeErrorInReport: true },
    );
  });
});

describe("metrics accuracy: shallow clone", () => {
  // EN: Origin: `dev` c0-c1-c2-c3-c4 and `side` c1-s1-s2; the clone has depth 2 on both branches, so c3 and s1 are
  // EN: shallow commits.
  // RU: Источник: `dev` c0-c1-c2-c3-c4 и `side` c1-s1-s2; клон имеет глубину 2 на обеих ветках, поэтому c3 и s1 -
  // RU: поверхностные коммиты.
  function shallowClone(): string {
    const origin = makeMinimalRepo({});
    commitChange(origin, "feat(base): add c1");
    gitSync(origin, "branch", "side");
    commitChange(origin, "feat(base): add c2");
    commitChange(origin, "feat(base): add c3");
    commitChange(origin, "feat(base): add c4");
    gitSync(origin, "checkout", "-q", "side");
    commitChange(origin, "feat(side): add s1");
    commitChange(origin, "feat(side): add s2");
    gitSync(origin, "checkout", "-q", "dev");
    const parent = makeTempDir("aidlc-metrics-shallow-range-");
    gitSync(
      parent,
      "clone",
      "-q",
      "--depth",
      "2",
      "--no-single-branch",
      `file://${origin}`,
      "clone",
    );
    return join(parent, "clone");
  }

  it("measures a range of a shallow clone that does not reach a shallow commit and refuses one that does naming the shallow clone", async () => {
    const clone = shallowClone();
    const range = "origin/side..dev";

    const set = await runJson(clone, ["range", "dev~1..dev"]);

    expect(set.range).toBe("dev~1..dev");
    expect(okValue(set.metrics, "git.merge_commits")).toBe(0);
    for (const json of [false, true]) {
      const argv = ["range", range, ...(json ? ["--json"] : [])];

      const run = await runMetrics(clone, argv);

      expect(run.code, `${argv.join(" ")}: ${run.stderr}`).toBe(3);
      expect(run.stdout).toBe("");
      expect(run.stderr).toMatch(/shallow/i);
      expect(run.stderr).toContain(range);
    }
  });
});

describe("metrics accuracy: merge subjects name their branch", () => {
  it("counts the branch of integrate <branch> with as mentioned and not the placeholder topic", async () => {
    // EN: The intent declares only `fx/acc`; two scoped merges name `feature/fx-side` and the placeholder `topic`.
    // RU: Интент объявляет только `fx/acc`; два слияния с областью называют `feature/fx-side` и заполнитель `topic`.
    const root = makeMinimalRepo({
      [intentPath(ACC_INTENT, "requirements.md")]: requirementsMd(ACC_INTENT, {
        topic_branch: "fx/acc",
        base_branch: "dev",
        topic_worktree: "/work/fx-acc",
        inception_branch: null,
        operations_branch: null,
      }),
    });
    gitSync(root, "checkout", "-q", "-b", "feature/fx-side");
    commitChange(root, "feat(side): add the side change");
    gitSync(root, "checkout", "-q", "dev");
    mergeNoFf(
      root,
      "feature/fx-side",
      `merge(${ACC_INTENT}): integrate feature/fx-side with dev`,
    );
    gitSync(root, "checkout", "-q", "-b", "fx-acc-scratch");
    commitChange(root, "feat(side): add the scratch change");
    gitSync(root, "checkout", "-q", "dev");
    mergeNoFf(
      root,
      "fx-acc-scratch",
      `merge(${ACC_INTENT}): integrate topic with dev`,
    );

    const set = await runJson(root, ["intent", ACC_INTENT]);

    expect(okValue(set.metrics, "git.merge_commits.sync")).toBe(2);
    expect(okValue(set.metrics, "git.branches")).toBe(2);
    expect(okValue(set.metrics, "git.branch_name_max_length")).toBe(
      "feature/fx-side".length,
    );
  });
});

describe("metrics accuracy: symlinked inputs are refused", () => {
  it("refuses a symlinked bolt document, event log and run record with exit 3 naming the path", async () => {
    const outside = makeTempDir("aidlc-metrics-outside-");
    const target = (name: string, content: string): string => {
      const path = join(outside, name);
      writeFileSync(path, content);
      return path;
    };
    const cases: readonly { name: string; path: string; content: string }[] = [
      {
        name: "bolt document",
        path: boltPath(ACC_BOLT),
        content: boltMd({
          id: ACC_BOLT,
          unit: "fx-acc",
          intent: ACC_INTENT,
          started: "2026-10-11T10:00:00Z",
          completed: "2026-10-11T12:00:00Z",
        }),
      },
      {
        name: "event log",
        path: intentPath(ACC_INTENT, "events.jsonl"),
        content: eventLog([
          questionLine({
            id: "q-00000001",
            kind: "checkpoint",
            asked_at: "2026-10-11T10:00:00Z",
          }),
        ]),
      },
      {
        name: "run record of a bolt",
        path: boltPath(ACC_BOLT, "model-runs.jsonl"),
        content: `${runRecordLine({ bolt: ACC_BOLT }, "subagent")}\n`,
      },
      {
        name: "run record of the intent",
        path: intentPath(ACC_INTENT, "model-runs.jsonl"),
        content: `${runRecordLine({ intent: ACC_INTENT }, "orca")}\n`,
      },
    ];
    for (const item of cases) {
      const files = Object.fromEntries(
        Object.entries(accuracyFiles()).filter(([path]) => path !== item.path),
      );
      const root = makeMinimalRepo(files);
      mkdirSync(dirname(join(root, item.path)), { recursive: true });
      symlinkSync(
        target(`${item.name.replaceAll(" ", "-")}.txt`, item.content),
        join(root, item.path),
      );

      for (const json of [false, true]) {
        const argv = ["intent", ACC_INTENT, ...(json ? ["--json"] : [])];
        const label = `${item.name} ${argv.join(" ")}`;

        const run = await runMetrics(root, argv);

        expect(run.code, `${label}: ${run.stderr}`).toBe(3);
        expect(run.stdout, label).toBe("");
        expect(run.stderr, label).toContain(item.path);
      }
    }
  });
});

describe("metrics accuracy: durations are whole seconds", () => {
  it("reports latency and worker idle time in whole seconds rounded", async () => {
    // EN: Shown after 10.4 s and 5.6 s, answered after 90.6 s and 30.3 s.
    // RU: Показаны через 10,4 с и 5,6 с, отвечены через 90,6 с и 30,3 с.
    const root = makeMinimalRepo(
      accuracyFiles({
        [intentPath(ACC_INTENT, "events.jsonl")]: eventLog([
          questionLine({
            id: "q-00000001",
            kind: "checkpoint",
            asked_at: "2026-10-11T10:00:00.000Z",
            shown_at: "2026-10-11T10:00:10.400Z",
            answered_at: "2026-10-11T10:01:30.600Z",
          }),
          questionLine({
            id: "q-00000002",
            kind: "checkpoint",
            asked_at: "2026-10-11T11:00:00.000Z",
            shown_at: "2026-10-11T11:00:05.600Z",
            answered_at: "2026-10-11T11:00:30.300Z",
          }),
        ]),
      }),
    );

    const set = await runJson(root, ["intent", ACC_INTENT]);

    expect(
      okValue(set.metrics, "questions.latency_shown_s") as LatencySummary,
    ).toEqual({ p50: 6, max: 10 });
    expect(
      okValue(set.metrics, "questions.latency_answered_s") as LatencySummary,
    ).toEqual({ p50: 30, max: 91 });
    expect(okValue(set.metrics, "questions.worker_idle_s")).toBe(121);
  });

  it("property: every reported duration is a whole number of seconds", async () => {
    const question = fc.record({
      asked: fc.integer({ min: 0, max: 86_400_000 }),
      toShown: fc.integer({ min: 0, max: 600_000 }),
      toAnswered: fc.integer({ min: 0, max: 600_000 }),
    });
    await fc.assert(
      fc.asyncProperty(
        fc.array(question, { minLength: 1, maxLength: 6 }),
        async (questions) => {
          const base = Date.UTC(2026, 9, 11);
          const iso = (ms: number): string => new Date(base + ms).toISOString();
          const root = makeTempDir("aidlc-metrics-whole-");
          writeFiles(root, {
            [intentPath(ACC_INTENT, "events.jsonl")]: eventLog(
              questions.map((item, index) =>
                questionLine({
                  id: `q-${index.toString(16).padStart(8, "0")}`,
                  kind: "checkpoint",
                  asked_at: iso(item.asked),
                  shown_at: iso(item.asked + item.toShown),
                  answered_at: iso(item.asked + item.toShown + item.toAnswered),
                }),
              ),
            ),
          });

          const metrics = await eventLogMetrics(root, ACC_INTENT);

          for (const name of [
            "questions.latency_shown_s",
            "questions.latency_answered_s",
          ]) {
            const summary = okValue(metrics, name) as LatencySummary;
            expect(Number.isInteger(summary.p50), name).toBe(true);
            expect(Number.isInteger(summary.max), name).toBe(true);
          }
          expect(
            Number.isInteger(okValue(metrics, "questions.worker_idle_s")),
          ).toBe(true);
        },
      ),
      { numRuns: 50, includeErrorInReport: true },
    );
  });
});

describe("metrics accuracy: bolts are addressed by their directory", () => {
  it("reads run records and waves of a bolt by its directory name when the frontmatter id differs", async () => {
    const directory = "fx-acc-dir-0000eeee";
    const withDefault = accuracyFiles({
      [boltPath(directory)]: boltMd({
        id: "fx-acc-renamed-0000eeee",
        unit: "fx-acc",
        intent: ACC_INTENT,
        started: "2026-10-11T10:00:00Z",
        completed: "2026-10-11T12:00:00Z",
      }),
      [boltPath(directory, "model-runs.jsonl")]:
        `${runRecordLine({ bolt: directory }, "subagent")}\n`,
    });
    const files = Object.fromEntries(
      Object.entries(withDefault).filter(
        ([path]) => path !== boltPath(ACC_BOLT),
      ),
    );
    const root = makeMinimalRepo(files);

    const set = await runJson(root, ["intent", ACC_INTENT]);

    expect(okValue(set.metrics, "exec.runs_by_executor")).toEqual({
      orca: 0,
      subagent: 1,
      session: 0,
    });
    expect(
      (okValue(set.metrics, "exec.waves_detail") as WaveDetail[]).map(
        (wave) => wave.bolts,
      ),
    ).toEqual([[directory]]);
  });
});

describe("metrics accuracy: worktree spellings", () => {
  it("counts a relative and an absolute spelling of one worktree once", async () => {
    const root = makeMinimalRepo({});
    const absolute = join(dirname(realpathSync(root)), "fx-acc-topic-wt");
    writeFiles(root, {
      [intentPath(ACC_INTENT, "requirements.md")]: requirementsMd(ACC_INTENT, {
        topic_branch: "fx/acc",
        base_branch: "dev",
        topic_worktree: "../fx-acc-topic-wt",
        inception_branch: null,
        operations_branch: null,
      }),
      [boltPath(ACC_BOLT)]: boltMd({
        id: ACC_BOLT,
        unit: "fx-acc",
        intent: ACC_INTENT,
        started: "2026-10-11T10:00:00Z",
        completed: "2026-10-11T12:00:00Z",
        git: { branch: "fx/acc", worktree: absolute },
      }),
    });

    const set = await runJson(root, ["intent", ACC_INTENT]);

    expect(okValue(set.metrics, "git.worktrees")).toBe(1);
  });
});

// EN: Value cell of the row of `metric` in the plain table, cut at the column offsets of the header.
// RU: Ячейка значения строки метрики `metric` в обычной таблице, вырезанная по смещениям столбцов заголовка.
function valueCell(lines: readonly string[], metric: Metric): string {
  const header = lines.find((line) =>
    /^Name\s+Value\s+Unit\s+Status/.test(line),
  );
  if (header === undefined) {
    return expect.fail("table header is missing");
  }
  const from = header.indexOf("Value");
  const to = header.indexOf("Unit");
  const rows = lines.filter((line) => line.startsWith(`${metric.name} `));
  expect(rows, metric.name).toHaveLength(1);
  return (rows[0] ?? "").slice(from, to).trim();
}

describe("metrics accuracy: plain table", () => {
  it("prints in the value column of the plain table exactly the JSON value of every metric, summaries and lists included", async () => {
    const { root } = makeFixtureRepo();
    writeFiles(root, {
      [intentPath(FX_INTENT, "events.jsonl")]: eventLog([
        questionLine({
          id: "q-00000001",
          kind: "checkpoint",
          asked_at: "2026-10-11T10:00:00Z",
          shown_at: "2026-10-11T10:00:30Z",
          answered_at: "2026-10-11T10:01:30Z",
        }),
        questionLine({
          id: "q-00000002",
          kind: "procedural",
          asked_at: "2026-10-11T11:00:00Z",
        }),
      ]),
    });
    const set = await runJson(root, ["intent", FX_INTENT]);
    const ok = set.metrics.filter((metric) => metric.status === "ok");
    // EN: Every value kind is present as an ok metric: number, counts, latency summary and list.
    // RU: Каждый вид значения есть среди метрик ok: число, счетчики, сводка задержки и список.
    expect(ok.some((metric) => typeof metric.value === "number")).toBe(true);
    expect(ok.some((metric) => Array.isArray(metric.value))).toBe(true);
    expect(metricOf(set.metrics, "questions.count_by_kind").status).toBe("ok");
    expect(metricOf(set.metrics, "questions.latency_answered_s").status).toBe(
      "ok",
    );

    const run = await runMetrics(root, ["intent", FX_INTENT]);

    expect(run.code, run.stderr).toBe(0);
    const lines = run.stdout.split("\n");
    for (const metric of set.metrics) {
      const cell = valueCell(lines, metric);
      if (metric.value === null) {
        expect(cell, metric.name).toBe("n/a");
      } else {
        expect(JSON.parse(cell) as unknown, metric.name).toEqual(metric.value);
      }
    }
  });
});
