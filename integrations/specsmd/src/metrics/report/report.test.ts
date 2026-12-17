// EN: `aidlc-metrics report`: baseline files, aggregate, markdown sections, refusals and deterministic output.
// RU: `aidlc-metrics report`: файлы базового отчета, агрегат, разделы markdown, отказы и детерминированный вывод.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import type { BaselineReport, Metric, MetricSet } from "../types.js";
import {
  FIXED_NOW,
  FX_EXEC,
  FX_INTENT,
  FX_LEGACY,
  cleanupTempDirs,
  gitSync,
  makeFixtureRepo,
  makeTempDir,
  runJson,
  runMetrics,
  withoutGeneratedAt,
  writeFiles,
} from "../test-helpers.js";
import { buildBaselineReport } from "./baseline.js";

afterEach(cleanupTempDirs);

const OUT_DIR = "memory-bank/intents/fx-host-0000eeee/metrics";
const OUT_MD = `${OUT_DIR}/baseline.md`;
const OUT_JSON = `${OUT_DIR}/baseline.json`;
const INTENTS = [FX_INTENT, FX_LEGACY, FX_EXEC] as const;

// EN: Source metrics of the six NFR "Process" rows.
// RU: Исходные метрики шести строк NFR "Process".
const TARGET_METRICS = [
  "git.branches",
  "git.merge_commits_per_bolt",
  "git.record_commits_per_integration",
  "git.branch_name_max_length",
  "exec.parallel_speedup",
  "questions.latency_shown_s",
];

const reportArgs = (intents: readonly string[], out = OUT_MD): string[] => [
  "report",
  ...intents.flatMap((intent) => ["--intent", intent]),
  "--out",
  out,
];

const readJson = (root: string): BaselineReport =>
  JSON.parse(readFileSync(join(root, OUT_JSON), "utf8")) as BaselineReport;

const readMd = (root: string): string =>
  readFileSync(join(root, OUT_MD), "utf8");

// EN: Cells of a markdown table row, trimmed and without backticks; `null` for a line that is not a row.
// RU: Ячейки строки таблицы markdown без краевых пробелов и обратных кавычек; `null` для строки вне таблицы.
function cellsOf(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || /^\|[\s:|-]+\|$/.exec(trimmed) !== null) {
    return null;
  }
  return trimmed
    .slice(1, trimmed.endsWith("|") ? -1 : undefined)
    .split("|")
    .map((cell) => cell.replaceAll("`", "").trim());
}

// EN: Lines of the section whose heading contains `title`, up to the next heading.
// RU: Строки раздела, заголовок которого содержит `title`, до следующего заголовка.
function sectionLines(markdown: string, title: string): string[] {
  const lines = markdown.split("\n");
  const start = lines.findIndex(
    (line) => line.startsWith("#") && line.includes(title),
  );
  expect(start, `section ${title}`).toBeGreaterThanOrEqual(0);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("#"));
  return end === -1 ? rest : rest.slice(0, end);
}

// EN: Header and rows of the metric table: the table whose header names every intent and an aggregate column.
// RU: Заголовок и строки таблицы метрик: таблица, заголовок которой называет все интенты и столбец агрегата.
function metricTable(
  markdown: string,
  intents: readonly string[],
): { header: string[]; rows: string[][] } {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => {
    const cells = cellsOf(line);
    return (
      cells !== null &&
      intents.every((intent) => cells.includes(intent)) &&
      cells.some((cell) => /aggregate/i.exec(cell) !== null)
    );
  });
  expect(start, "metric table header").toBeGreaterThanOrEqual(0);
  const header = cellsOf(lines[start] ?? "") ?? [];
  const rows: string[][] = [];
  for (const line of lines.slice(start + 1)) {
    if (!line.trim().startsWith("|")) {
      break;
    }
    const cells = cellsOf(line);
    if (cells !== null) {
      rows.push(cells);
    }
  }
  return { header, rows };
}

const metricNames = (sets: readonly MetricSet[]): string[] => [
  ...new Set(sets.flatMap((set) => set.metrics.map((metric) => metric.name))),
];

describe("aidlc-metrics report files", () => {
  it("exits 0 and writes baseline.md and baseline.json, creating the directory and nothing else", async () => {
    const { root } = makeFixtureRepo();
    expect(existsSync(join(root, OUT_DIR))).toBe(false);

    const run = await runMetrics(root, reportArgs(INTENTS));

    expect(run.code, run.stderr).toBe(0);
    expect(existsSync(join(root, OUT_MD))).toBe(true);
    expect(existsSync(join(root, OUT_JSON))).toBe(true);
    expect(
      gitSync(root, "status", "--porcelain", "--untracked-files=all")
        .split("\n")
        .sort(),
    ).toEqual([`?? ${OUT_JSON}`, `?? ${OUT_MD}`]);
  });

  it("writes baseline.json with the schema, one metric set per intent in the given order and the aggregate", async () => {
    const { root } = makeFixtureRepo();
    const order = [FX_LEGACY, FX_EXEC, FX_INTENT];

    const run = await runMetrics(root, reportArgs(order));

    expect(run.code, run.stderr).toBe(0);
    const report = readJson(root);
    expect(report.schema).toBe("aidlc-metrics-report/v1");
    expect(report.kind).toBe("baseline");
    expect(Date.parse(report.generated_at)).toBe(FIXED_NOW.getTime());
    expect(report.sets.map((set) => set.intent)).toEqual(order);
    for (const [index, intent] of order.entries()) {
      const single = await runJson(root, ["intent", intent]);
      expect(withoutGeneratedAt(report.sets[index]), intent).toEqual(
        withoutGeneratedAt(single),
      );
    }
    const aggregateOf = (name: string): unknown =>
      report.aggregate.find((entry) => entry.name === name) ??
      expect.fail(`aggregate of ${name} is missing`);
    expect(aggregateOf("git.merge_commits")).toMatchObject({
      min: 0,
      median: 6,
      max: 7,
    });
    expect(aggregateOf("git.record_commits")).toMatchObject({
      min: 0,
      median: 0,
      max: 3,
    });
    expect(aggregateOf("git.worktrees")).toMatchObject({
      min: 4,
      median: 4,
      max: 4,
    });
  });

  it("overwrites an existing baseline.md and baseline.json", async () => {
    const { root } = makeFixtureRepo();
    writeFiles(root, {
      [OUT_MD]: "stale report\n",
      [OUT_JSON]: '{"stale":true}\n',
    });

    const run = await runMetrics(root, reportArgs(INTENTS));

    expect(run.code, run.stderr).toBe(0);
    expect(readMd(root)).not.toContain("stale report");
    expect(readJson(root).schema).toBe("aidlc-metrics-report/v1");
  });
});

describe("aidlc-metrics report aggregate", () => {
  it("takes min, median and max of a numeric metric over the ok sets only", () => {
    const metric = (value: number | null): Metric =>
      value === null
        ? {
            name: "git.worktrees",
            value: null,
            unit: "count",
            source: "git-events",
            status: "unavailable",
            reason: "no git block",
          }
        : {
            name: "git.worktrees",
            value,
            unit: "count",
            source: "git-events",
            status: "ok",
            reason: null,
          };
    const set = (intent: string, value: number | null): MetricSet => ({
      schema: "aidlc-metrics/v1",
      intent,
      range: null,
      generated_at: "2026-10-19T12:00:00Z",
      metrics: [metric(value)],
    });

    const report = buildBaselineReport(
      [set("i-1", 5), set("i-2", null), set("i-3", 1), set("i-4", 3)],
      { generatedAt: "2026-10-19T12:00:00Z", command: "aidlc-metrics report" },
    );

    expect(report.sets.map((item) => item.intent)).toEqual([
      "i-1",
      "i-2",
      "i-3",
      "i-4",
    ]);
    expect(
      report.aggregate.find((entry) => entry.name === "git.worktrees"),
    ).toMatchObject({ min: 1, median: 3, max: 5 });
  });
});

describe("aidlc-metrics report markdown", () => {
  it("has a metric table with one row per metric, one column per intent, an aggregate column and n/a for unavailable metrics", async () => {
    const { root } = makeFixtureRepo();

    const run = await runMetrics(root, reportArgs(INTENTS));

    expect(run.code, run.stderr).toBe(0);
    const report = readJson(root);
    const { header, rows } = metricTable(readMd(root), INTENTS);
    const names = metricNames(report.sets);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      const matching = rows.filter((cells) => cells[0] === name);
      expect(matching, name).toHaveLength(1);
      const cells = matching[0] ?? [];
      for (const set of report.sets) {
        const column = header.indexOf(set.intent ?? "");
        const metric = set.metrics.find((item) => item.name === name);
        const label = `${name} of ${String(set.intent)}`;
        if (metric?.status === "unavailable") {
          expect(cells[column], label).toBe("n/a");
        } else if (
          typeof metric?.value === "number" &&
          Number.isInteger(metric.value)
        ) {
          expect(cells[column], label).toBe(String(metric.value));
        }
      }
    }
  });

  it("lists every unavailable metric as intent, metric and reason in the section Unavailable metrics", async () => {
    const { root } = makeFixtureRepo();

    const run = await runMetrics(root, reportArgs(INTENTS));

    expect(run.code, run.stderr).toBe(0);
    const report = readJson(root);
    const section = sectionLines(readMd(root), "Unavailable metrics")
      .map((line) => line.replaceAll("`", ""))
      .join("\n");
    let listed = 0;
    for (const set of report.sets) {
      for (const metric of set.metrics) {
        if (metric.status === "unavailable") {
          listed += 1;
          expect(section).toContain(
            `${String(set.intent)}: ${metric.name} - ${String(metric.reason)}`,
          );
        }
      }
    }
    expect(listed).toBeGreaterThan(0);
  });

  it("proposes one target row per NFR Process metric with the baseline aggregate and the source metric", async () => {
    const { root } = makeFixtureRepo();

    const run = await runMetrics(root, reportArgs(INTENTS));

    expect(run.code, run.stderr).toBe(0);
    const rows = sectionLines(readMd(root), "Proposed targets")
      .map(cellsOf)
      .filter((cells): cells is string[] => cells !== null);
    for (const name of TARGET_METRICS) {
      const matching = rows.filter((cells) => cells.includes(name));
      expect(matching, name).toHaveLength(1);
      const cells = matching[0] ?? [];
      expect(
        cells.filter((cell) => cell !== "").length,
        name,
      ).toBeGreaterThanOrEqual(4);
    }
  });

  it("shows n/a as aggregate and no baseline as target for a metric unavailable in every set", async () => {
    const { root } = makeFixtureRepo();

    const run = await runMetrics(root, reportArgs(INTENTS));

    expect(run.code, run.stderr).toBe(0);
    const report = readJson(root);
    const name = "questions.latency_shown_s";
    for (const set of report.sets) {
      expect(
        set.metrics.find((metric) => metric.name === name)?.status,
        String(set.intent),
      ).toBe("unavailable");
    }
    const markdown = readMd(root);
    const { header, rows } = metricTable(markdown, INTENTS);
    const aggregateColumn = header.findIndex(
      (cell) => /aggregate/i.exec(cell) !== null,
    );
    const row = rows.find((cells) => cells[0] === name) ?? [];
    expect(row[aggregateColumn]).toBe("n/a");
    const target =
      sectionLines(markdown, "Proposed targets")
        .map(cellsOf)
        .find((cells) => cells?.includes(name) === true) ?? [];
    expect(target.join(" | ")).toContain("no baseline");
  });
});

describe("aidlc-metrics report refusals", () => {
  it("exits 3 naming an unknown intent and writes no file", async () => {
    const { root } = makeFixtureRepo();

    const run = await runMetrics(
      root,
      reportArgs([FX_INTENT, "fx-unknown-0000ffff"]),
    );

    expect(run.code).toBe(3);
    expect(run.stderr).toContain("fx-unknown-0000ffff");
    expect(existsSync(join(root, OUT_MD))).toBe(false);
    expect(existsSync(join(root, OUT_JSON))).toBe(false);
  });

  it("exits 2 without an intent option or without an out option", async () => {
    const { root } = makeFixtureRepo();
    const cases: readonly (readonly string[])[] = [
      ["report", "--out", OUT_MD],
      ["report", "--intent", FX_INTENT],
    ];
    for (const argv of cases) {
      const run = await runMetrics(root, argv);

      expect(run.code, argv.join(" ")).toBe(2);
      expect(existsSync(join(root, OUT_MD)), argv.join(" ")).toBe(false);
    }
  });

  it("exits 2 naming an intent passed twice", async () => {
    const { root } = makeFixtureRepo();

    const run = await runMetrics(
      root,
      reportArgs([FX_INTENT, FX_LEGACY, FX_INTENT]),
    );

    expect(run.code).toBe(2);
    expect(run.stderr).toContain(FX_INTENT);
    expect(existsSync(join(root, OUT_MD))).toBe(false);
  });

  it("exits 2 for an out path outside the repository work tree", async () => {
    const { root } = makeFixtureRepo();
    const outside = makeTempDir("aidlc-metrics-outside-");
    const cases = [join(outside, "baseline.md"), "../escaped/baseline.md"];
    for (const out of cases) {
      const run = await runMetrics(root, reportArgs(INTENTS, out));

      expect(run.code, out).toBe(2);
    }
    expect(existsSync(join(outside, "baseline.md"))).toBe(false);
    expect(existsSync(join(outside, "baseline.json"))).toBe(false);
    expect(existsSync(join(root, "..", "escaped"))).toBe(false);
  });

  it("exits 2 for an out path without the md suffix", async () => {
    const { root } = makeFixtureRepo();
    const cases = [`${OUT_DIR}/baseline.txt`, `${OUT_DIR}/baseline`];
    for (const out of cases) {
      const run = await runMetrics(root, reportArgs(INTENTS, out));

      expect(run.code, out).toBe(2);
    }
    expect(existsSync(join(root, OUT_DIR))).toBe(false);
  });
});

describe("aidlc-metrics report determinism", () => {
  it("writes the same baseline.json except generated_at when run twice on the same history", async () => {
    const { root } = makeFixtureRepo();

    const first = await runMetrics(root, reportArgs(INTENTS), FIXED_NOW);
    const firstJson = readFileSync(join(root, OUT_JSON), "utf8");
    const second = await runMetrics(
      root,
      reportArgs(INTENTS),
      new Date("2026-11-02T08:30:15.000Z"),
    );
    const secondJson = readFileSync(join(root, OUT_JSON), "utf8");

    expect(first.code, first.stderr).toBe(0);
    expect(second.code, second.stderr).toBe(0);
    const strip = (textValue: string): string =>
      JSON.stringify(withoutGeneratedAt(JSON.parse(textValue)));
    expect(strip(secondJson)).toBe(strip(firstJson));
    expect(
      secondJson.replace(/"generated_at":\s*"[^"]*"/g, '"generated_at":""'),
    ).toBe(
      firstJson.replace(/"generated_at":\s*"[^"]*"/g, '"generated_at":""'),
    );
  });

  it("property: two runs with any intent order and any clocks give the same baseline.json without generated_at", async () => {
    const { root } = makeFixtureRepo();
    const instant = fc.date({
      min: new Date("2026-01-01T00:00:00.000Z"),
      max: new Date("2027-12-31T23:59:59.000Z"),
      noInvalidDate: true,
    });

    await fc.assert(
      fc.asyncProperty(
        fc.shuffledSubarray([...INTENTS], { minLength: 1 }),
        instant,
        instant,
        async (intents, firstNow, secondNow) => {
          const first = await runMetrics(root, reportArgs(intents), firstNow);
          const firstJson = readFileSync(join(root, OUT_JSON), "utf8");
          const second = await runMetrics(root, reportArgs(intents), secondNow);
          const secondJson = readFileSync(join(root, OUT_JSON), "utf8");

          expect(first.code, first.stderr).toBe(0);
          expect(second.code, second.stderr).toBe(0);
          const parsed = JSON.parse(secondJson) as BaselineReport;
          expect(parsed.sets.map((set) => set.intent)).toEqual(intents);
          expect(
            secondJson.replace(
              /"generated_at":\s*"[^"]*"/g,
              '"generated_at":""',
            ),
          ).toBe(
            firstJson.replace(
              /"generated_at":\s*"[^"]*"/g,
              '"generated_at":""',
            ),
          );
        },
      ),
      { numRuns: 5, includeErrorInReport: true },
    );
  });
});

describe("aidlc-metrics report proposed targets", () => {
  it("shows in each proposed target row the aggregate of its source metric, a target and the metric name", async () => {
    const { root } = makeFixtureRepo();

    const run = await runMetrics(root, reportArgs(INTENTS));

    expect(run.code, run.stderr).toBe(0);
    const report = readJson(root);
    const tables = sectionLines(readMd(root), "Proposed targets")
      .map(cellsOf)
      .filter((cells): cells is string[] => cells !== null);
    // EN: Columns are found by their header, not by position.
    // RU: Столбцы находятся по заголовку, а не по позиции.
    const header = tables[0] ?? [];
    const baselineColumn = header.findIndex((cell) => /baseline/i.test(cell));
    const targetColumn = header.findIndex((cell) => /target/i.test(cell));
    const metricColumn = header.findIndex((cell) => /metric/i.test(cell));
    expect(baselineColumn, "baseline column").toBeGreaterThanOrEqual(0);
    expect(targetColumn, "target column").toBeGreaterThanOrEqual(0);
    expect(metricColumn, "metric column").toBeGreaterThanOrEqual(0);
    const rows = tables.slice(1);
    expect(rows).toHaveLength(TARGET_METRICS.length);
    expect(rows.map((cells) => cells[metricColumn]).sort()).toEqual(
      [...TARGET_METRICS].sort(),
    );
    for (const name of TARGET_METRICS) {
      const cells = rows.find((item) => item[metricColumn] === name) ?? [];
      const entry = report.aggregate.find((item) => item.name === name);
      const available =
        entry !== undefined &&
        entry.sets > 0 &&
        entry.min !== null &&
        entry.median !== null &&
        entry.max !== null;
      if (name === "questions.latency_shown_s") {
        expect(available, name).toBe(false);
      } else {
        expect(available, `${name} has a baseline in the fixture`).toBe(true);
      }
      if (available) {
        expect(cells[baselineColumn], name).toContain(
          `${String(entry.min)} / ${String(entry.median)} / ${String(entry.max)}`,
        );
        expect(cells[targetColumn], name).not.toBe("");
        expect(cells[targetColumn], name).not.toBe("no baseline");
        expect(cells[targetColumn], name).not.toBe("n/a");
      } else {
        expect(cells[baselineColumn], name).toBe("n/a");
        expect(cells[targetColumn], name).toBe("no baseline");
      }
    }
  });

  it("records in baseline.json one target per NFR Process metric whose baseline is the aggregate entry of that metric", async () => {
    const { root } = makeFixtureRepo();

    const run = await runMetrics(root, reportArgs(INTENTS));

    expect(run.code, run.stderr).toBe(0);
    const report = readJson(root);
    expect(report.targets.map((target) => target.metric).sort()).toEqual(
      [...TARGET_METRICS].sort(),
    );
    for (const target of report.targets) {
      const entry = report.aggregate.find(
        (item) => item.name === target.metric,
      );
      expect(target.requirement, target.metric).not.toBe("");
      if (entry !== undefined && entry.sets > 0) {
        expect(target.baseline, target.metric).toEqual(entry);
        expect(target.target, target.metric).not.toBe("no baseline");
      } else {
        expect(target.baseline, target.metric).toBeNull();
        expect(target.target, target.metric).toBe("no baseline");
      }
    }
  });
});
