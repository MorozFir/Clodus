// EN: `aidlc-metrics report --baseline`: verdict rules, comparison files, refusals and the `Bolt:` trailer.
// RU: `aidlc-metrics report --baseline`: правила вердиктов, файлы сравнения, отказы и трейлер `Bolt:`.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type {
  AggregateEntry,
  ComparisonReport,
  Metric,
  MetricSet,
  TargetSpec,
} from "../types.js";
import {
  FX_INTENT,
  FX_LEGACY,
  boltMd,
  boltPath,
  cleanupTempDirs,
  gitSync,
  intentPath,
  makeFixtureRepo,
  makeMinimalRepo,
  requirementsMd,
  runJson,
  runMetrics,
  writeFiles,
} from "../test-helpers.js";
import {
  buildComparisonReport,
  renderComparisonMarkdown,
} from "./comparison.js";

afterEach(cleanupTempDirs);

const DIR = "memory-bank/intents/fx-host-0000eeee/metrics";
const BASELINE = `${DIR}/baseline.json`;
const TARGETS = `${DIR}/targets.yaml`;
const FINAL_MD = `${DIR}/final.md`;
const FINAL_JSON = `${DIR}/final.json`;

const metric = (name: string, value: number | null, reason?: string): Metric =>
  value === null
    ? {
        name,
        value: null,
        unit: "ratio",
        source: "git-log",
        status: "unavailable",
        reason: reason ?? "no data",
      }
    : {
        name,
        value,
        unit: "ratio",
        source: "git-log",
        status: "ok",
        reason: null,
      };

const setOf = (...metrics: Metric[]): MetricSet => ({
  schema: "aidlc-metrics/v1",
  intent: "x-0000aaaa",
  range: null,
  generated_at: "2026-10-19T12:00:00.000Z",
  metrics,
});

const aggregate = (name: string, median: number | null): AggregateEntry => ({
  name,
  unit: "ratio",
  sets: median === null ? 0 : 3,
  min: median === null ? null : median - 1,
  median,
  max: median === null ? null : median + 1,
});

const target = (
  operator: TargetSpec["operator"],
  value: number,
): TargetSpec => ({ operator, value, unit: null });

const OPTIONS = { generatedAt: "2026-10-19T12:00:00.000Z", command: "c" };

describe("comparison verdicts", () => {
  it("gives met for an equality target that holds and not-met for a speedup target that does not", () => {
    const report = buildComparisonReport(
      setOf(
        metric("git.record_commits_per_integration", 0),
        metric("exec.parallel_speedup", 1.2),
      ),
      [],
      new Map([
        ["git.record_commits_per_integration", target("=", 0)],
        ["exec.parallel_speedup", target("<", 1)],
      ]),
      OPTIONS,
    );
    const verdicts = Object.fromEntries(
      report.comparison.map((entry) => [entry.metric, entry.verdict]),
    );
    expect(verdicts).toEqual({
      "git.record_commits_per_integration": "met",
      "exec.parallel_speedup": "not-met",
    });
    expect(report.summary).toEqual({ met: 1, total: 2 });
  });

  it.each([
    ["<", 59, 60, "met"],
    ["<", 60, 60, "not-met"],
    ["<=", 60, 60, "met"],
    ["<=", 61, 60, "not-met"],
    [">=", 60, 60, "met"],
    [">=", 59, 60, "not-met"],
    ["=", 0.2667, 0.2667, "met"],
    ["=", 0.2668, 0.2667, "not-met"],
  ] as const)(
    "operator %s: result %s against %s is %s",
    (operator, result, value, verdict) => {
      const report = buildComparisonReport(
        setOf(metric("m", result)),
        [],
        new Map([["m", target(operator, value)]]),
        OPTIONS,
      );
      expect(report.comparison[0]?.verdict).toBe(verdict);
    },
  );

  it("copies the reason of an unavailable result and keeps the verdict unavailable with or without a target", () => {
    const report = buildComparisonReport(
      setOf(metric("a", null, "no answered questions"), metric("b", null)),
      [aggregate("a", 4)],
      new Map([["b", target("<", 60)]]),
      OPTIONS,
    );
    expect(report.comparison).toMatchObject([
      {
        metric: "a",
        baseline: 4,
        result: null,
        delta: null,
        verdict: "unavailable",
        reason: "no answered questions",
      },
      { metric: "b", result: null, verdict: "unavailable", reason: "no data" },
    ]);
    expect(report.summary).toEqual({ met: 0, total: 1 });
  });

  it("computes the delta from the baseline median, leaves it null without a baseline and marks no-target", () => {
    const report = buildComparisonReport(
      setOf(metric("a", 3), metric("b", 5)),
      [aggregate("a", 10), aggregate("b", null)],
      new Map(),
      OPTIONS,
    );
    expect(report.comparison).toMatchObject([
      { metric: "a", baseline: 10, result: 3, delta: -7, verdict: "no-target" },
      {
        metric: "b",
        baseline: null,
        result: 5,
        delta: null,
        verdict: "no-target",
      },
    ]);
  });

  it("makes a target for a metric absent from both sides an unavailable entry with null baseline and result", () => {
    const report = buildComparisonReport(
      setOf(),
      [],
      new Map([["ghost", target("=", 1)]]),
      OPTIONS,
    );
    expect(report.comparison).toMatchObject([
      {
        metric: "ghost",
        baseline: null,
        result: null,
        verdict: "unavailable",
      },
    ]);
  });

  it("leaves an ok metric without a single number out of the table and lists it under Other metrics", () => {
    const counts: Metric = {
      name: "decisions.human_by_level",
      value: { supervised: 0, assisted: 1, autonomous: 2 },
      unit: "count",
      source: "event-log",
      status: "ok",
      reason: null,
    };
    const report = buildComparisonReport(
      setOf(counts),
      [aggregate("decisions.human_by_level", null)],
      new Map(),
      OPTIONS,
    );
    expect(report.comparison).toEqual([]);
    expect(renderComparisonMarkdown(report)).toContain(
      '- `decisions.human_by_level`: {"supervised":0,"assisted":1,"autonomous":2}',
    );
  });

  it("renders the table columns, the summary line, the unavailable section and the notes", () => {
    const report = buildComparisonReport(
      setOf(metric("a", 1), metric("b", null, "no data")),
      [aggregate("a", 2)],
      new Map([
        ["a", target("<", 5)],
        ["b", target("<", 5)],
      ]),
      { ...OPTIONS, notes: ["old branch names"] },
    );
    const markdown = renderComparisonMarkdown(report);
    expect(markdown).toContain(
      "| Metric | Baseline | Result | Delta | Target | Verdict |",
    );
    expect(markdown).toContain("1/2 targets met");
    expect(markdown).toMatch(/## Unavailable metrics\n\n- b - no data/);
    expect(markdown).toMatch(/## Notes\n\n- old branch names/);
  });
});

async function baselineRepo(): Promise<string> {
  const { root } = makeFixtureRepo();
  const run = await runMetrics(root, [
    "report",
    "--intent",
    FX_LEGACY,
    "--intent",
    FX_INTENT,
    "--out",
    `${DIR}/baseline.md`,
  ]);
  expect(run.code, run.stderr).toBe(0);
  return root;
}

const compareArgs = (...extra: string[]): string[] => [
  "report",
  "--intent",
  FX_INTENT,
  "--baseline",
  BASELINE,
  ...extra,
  "--out",
  FINAL_MD,
];

describe("aidlc-metrics report --baseline", () => {
  it("writes final.md and final.json of kind comparison, one entry per aggregate metric, all no-target without --targets", async () => {
    const root = await baselineRepo();
    const baseline = JSON.parse(readFileSync(join(root, BASELINE), "utf8")) as {
      aggregate: { name: string }[];
    };

    const run = await runMetrics(root, compareArgs());

    expect(run.code, run.stderr).toBe(0);
    const report = JSON.parse(
      readFileSync(join(root, FINAL_JSON), "utf8"),
    ) as ComparisonReport;
    expect(report.schema).toBe("aidlc-metrics-report/v1");
    expect(report.kind).toBe("comparison");
    const names = baseline.aggregate.map((entry) => entry.name);
    expect(report.comparison.length).toBeGreaterThan(0);
    for (const entry of report.comparison) {
      expect(names).toContain(entry.metric);
    }
    for (const entry of report.comparison) {
      expect(["no-target", "unavailable"]).toContain(entry.verdict);
    }
    const markdown = readFileSync(join(root, FINAL_MD), "utf8");
    expect(markdown).toContain("0/0 targets met");
  });

  it("applies targets.yaml and reports the verdicts and the summary", async () => {
    const root = await baselineRepo();
    writeFiles(root, {
      [TARGETS]: [
        "targets:",
        "  - metric: git.record_commits",
        '    operator: "<"',
        "    value: 1",
        "  - metric: git.merge_commits",
        '    operator: "<"',
        "    value: 1",
        "",
      ].join("\n"),
    });
    const single = await runJson(root, ["intent", FX_INTENT]);
    const merges = single.metrics.find(
      (item) => item.name === "git.merge_commits",
    );

    const run = await runMetrics(root, compareArgs("--targets", TARGETS));

    expect(run.code, run.stderr).toBe(0);
    const report = JSON.parse(
      readFileSync(join(root, FINAL_JSON), "utf8"),
    ) as ComparisonReport;
    const verdict = (name: string): string | undefined =>
      report.comparison.find((entry) => entry.metric === name)?.verdict;
    expect(verdict("git.merge_commits")).toBe("not-met");
    expect(
      report.comparison.find((e) => e.metric === "git.merge_commits")?.result,
    ).toBe(merges?.value);
    expect(verdict("git.record_commits")).toBe("not-met");
    expect(report.summary.total).toBe(2);
    expect(readFileSync(join(root, FINAL_MD), "utf8")).toContain(
      `${String(report.summary.met)}/2 targets met`,
    );
  });

  it("includes the lines of --notes in the Notes section", async () => {
    const root = await baselineRepo();
    writeFiles(root, { [`${DIR}/notes.md`]: "- first note\n\nsecond note\n" });

    const run = await runMetrics(
      root,
      compareArgs("--notes", `${DIR}/notes.md`),
    );

    expect(run.code, run.stderr).toBe(0);
    const markdown = readFileSync(join(root, FINAL_MD), "utf8");
    expect(markdown).toMatch(/## Notes\n\n- first note\n- second note/);
  });

  it.each([
    ["a missing baseline", () => undefined, "baseline.json"],
    [
      "a baseline with another schema",
      () => '{"schema":"other/v1","kind":"baseline","aggregate":[]}',
      "baseline.json",
    ],
    [
      "a baseline of another kind",
      () =>
        '{"schema":"aidlc-metrics-report/v1","kind":"comparison","aggregate":[]}',
      "baseline.json",
    ],
  ])(
    "exits 2 naming the file and writes nothing for %s",
    async (_name, content, file) => {
      const root = makeFixtureRepo().root;
      const text = content();
      if (text !== undefined) {
        writeFiles(root, { [BASELINE]: text });
      }

      const run = await runMetrics(root, compareArgs());

      expect(run.code).toBe(2);
      expect(run.stderr).toContain(file);
      expect(existsSync(join(root, FINAL_MD))).toBe(false);
      expect(existsSync(join(root, FINAL_JSON))).toBe(false);
    },
  );

  it("exits 2 naming targets.yaml and the metric for an unknown operator, and writes nothing", async () => {
    const root = await baselineRepo();
    writeFiles(root, {
      [TARGETS]:
        'targets:\n  - metric: git.branches\n    operator: "~"\n    value: 1\n',
    });

    const run = await runMetrics(root, compareArgs("--targets", TARGETS));

    expect(run.code).toBe(2);
    expect(run.stderr).toContain("targets.yaml");
    expect(run.stderr).toContain("git.branches");
    expect(existsSync(join(root, FINAL_MD))).toBe(false);
  });

  it("exits 2 for --targets without --baseline and for several intents with --baseline", async () => {
    const root = await baselineRepo();
    const withoutBaseline = await runMetrics(root, [
      "report",
      "--intent",
      FX_INTENT,
      "--targets",
      TARGETS,
      "--out",
      FINAL_MD,
    ]);
    const several = await runMetrics(root, [
      ...compareArgs(),
      "--intent",
      FX_LEGACY,
    ]);
    expect(withoutBaseline.code).toBe(2);
    expect(several.code).toBe(2);
  });
});

describe("integration by the Bolt trailer", () => {
  it("counts a merge whose subject is not scoped as an integration of the bolt named by its trailer", () => {
    const intent = "tr-intent-0000aaaa";
    const bolt = "tr-unit-one-0000aaaa";
    const root = makeMinimalRepo({
      [intentPath(intent, "requirements.md")]: requirementsMd(intent, null),
      [boltPath(bolt)]: boltMd({
        id: bolt,
        unit: "tr-unit",
        intent,
        git: { branch: `bolt/${bolt}` },
      }),
    });
    gitSync(root, "checkout", "-q", "-b", `bolt/${bolt}`);
    writeFiles(root, { "bolt.txt": "work\n" });
    gitSync(root, "add", "-A");
    gitSync(root, "commit", "-q", "-m", "feat: work");
    gitSync(root, "checkout", "-q", "dev");
    gitSync(
      root,
      "merge",
      "--no-ff",
      "-q",
      "-m",
      `Integrate ${bolt}\n\nBolt: ${bolt}`,
      `bolt/${bolt}`,
    );

    return runJson(root, ["intent", intent]).then((set) => {
      const value = (name: string): unknown =>
        set.metrics.find((item) => item.name === name)?.value;
      expect(value("git.merge_commits.integrate")).toBe(1);
      expect(value("git.merge_commits_per_bolt")).toBe(1);
    });
  });
});
