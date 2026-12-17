// EN: Committed baseline of intent parallelisation-44ef99e2: files, intent order, observed values and sections.
// RU: Закоммиченный базовый отчет интента parallelisation-44ef99e2: файлы, порядок интентов, наблюдаемые значения и разделы.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPOSITORY_ROOT } from "../../shared/test-helpers.js";
import { metricOf, okValue } from "../test-helpers.js";
import type { BaselineReport } from "../types.js";

const METRICS_DIR = join(
  REPOSITORY_ROOT,
  "memory-bank",
  "intents",
  "parallelisation-44ef99e2",
  "metrics",
);
const BASELINE_JSON = join(METRICS_DIR, "baseline.json");
const BASELINE_MD = join(METRICS_DIR, "baseline.md");
const BASELINE_INTENTS = [
  "gate-round-budget-0d16ae8f",
  "gate-stability-scope-e4146226",
  "git-workflow-followups-ba4ddd98",
  "model-selection",
  "researcher-agent",
];
const LEGACY_INTENTS = ["model-selection", "researcher-agent"];
const TARGET_METRICS = [
  "git.branches",
  "git.merge_commits_per_bolt",
  "git.record_commits_per_integration",
  "git.branch_name_max_length",
  "exec.parallel_speedup",
  "questions.latency_shown_s",
];

// EN: Parsed `baseline.json`; the test fails with an assertion when the file is absent.
// RU: Разобранный `baseline.json`; при отсутствии файла тест падает на утверждении.
function committedReport(): BaselineReport {
  expect(existsSync(BASELINE_JSON), BASELINE_JSON).toBe(true);
  return JSON.parse(readFileSync(BASELINE_JSON, "utf8")) as BaselineReport;
}

function committedMarkdown(): string {
  expect(existsSync(BASELINE_MD), BASELINE_MD).toBe(true);
  return readFileSync(BASELINE_MD, "utf8").replaceAll("`", "");
}

function setOf(report: BaselineReport, intent: string) {
  return (
    report.sets.find((set) => set.intent === intent) ??
    expect.fail(`set of ${intent} is missing`)
  );
}

describe("committed baseline of parallelisation-44ef99e2", () => {
  it("has baseline.md and baseline.json with one set per baseline intent in the requested order", () => {
    const report = committedReport();
    committedMarkdown();

    expect(report.schema).toBe("aidlc-metrics-report/v1");
    expect(report.kind).toBe("baseline");
    expect(typeof report.generated_at).toBe("string");
    expect(report.sets.map((set) => set.intent)).toEqual(BASELINE_INTENTS);
    for (const set of report.sets) {
      expect(set.schema, String(set.intent)).toBe("aidlc-metrics/v1");
    }
    expect(report.aggregate.length).toBeGreaterThan(0);
  });

  it("reports the observed git values of gate-round-budget-0d16ae8f", () => {
    const set = setOf(committedReport(), "gate-round-budget-0d16ae8f");

    const expected: Record<string, number> = {
      "git.merge_commits": 7,
      "git.merge_commits.integrate": 3,
      "git.merge_commits.sync": 3,
      "git.merge_commits.pr": 1,
      "git.record_commits": 3,
      "git.branches": 4,
      "git.worktrees": 4,
    };
    for (const [name, value] of Object.entries(expected)) {
      expect(okValue(set.metrics, name), name).toBe(value);
    }
  });

  it("lists the worktrees of the legacy intents and the question metrics as unavailable with reasons", () => {
    const report = committedReport();
    const markdown = committedMarkdown();

    expect(markdown).toContain("Unavailable metrics");
    for (const intent of LEGACY_INTENTS) {
      const worktrees = metricOf(
        setOf(report, intent).metrics,
        "git.worktrees",
      );
      expect(worktrees.status, intent).toBe("unavailable");
      expect(markdown).toContain(
        `${intent}: git.worktrees - ${String(worktrees.reason)}`,
      );
    }
    for (const intent of BASELINE_INTENTS) {
      const latency = metricOf(
        setOf(report, intent).metrics,
        "questions.latency_shown_s",
      );
      expect(latency.status, intent).toBe("unavailable");
      expect(latency.reason, intent).toBe(
        `event log memory-bank/intents/${intent}/events.jsonl not found`,
      );
    }
  });

  it("proposes a target for each NFR Process metric", () => {
    const markdown = committedMarkdown();

    const start = markdown.indexOf("Proposed targets");
    expect(start).toBeGreaterThanOrEqual(0);
    const section = markdown.slice(start);
    for (const name of TARGET_METRICS) {
      expect(section, name).toContain(name);
    }
  });
});
