// EN: Baseline report: aggregate of metric sets, proposed NFR "Process" targets, JSON and markdown renderings.
// RU: Базовый отчет: агрегат наборов метрик, предлагаемые цели NFR "Process", представления JSON и markdown.
import {
  REPORT_SCHEMA,
  type AggregateEntry,
  type BaselineReport,
  type Metric,
  type MetricSet,
  type ProposedTarget,
} from "../types.js";

export interface BaselineOptions {
  /** EN: ISO 8601 UTC. RU: ISO 8601 UTC. */
  readonly generatedAt: string;
  /** EN: Command line recorded in the report header. RU: Командная строка, записываемая в заголовок отчета. */
  readonly command: string;
}

// EN: The rows of NFR "Process" in `requirements.md`: requirement, source metric and the proposed target.
// RU: Строки NFR "Process" из `requirements.md`: требование, исходная метрика и предлагаемая цель.
const PROCESS_ROWS: readonly {
  requirement: string;
  metric: string;
  target: string;
}[] = [
  {
    requirement: "Branches per intent",
    metric: "git.branches",
    target: "1 host branch + concurrent bolt branches only",
  },
  {
    requirement: "Merge overhead (merge commits per isolated bolt)",
    metric: "git.merge_commits_per_bolt",
    target: "= 1",
  },
  {
    requirement: "Record commits (per integration besides the merge)",
    metric: "git.record_commits_per_integration",
    target: "= 0",
  },
  {
    requirement: "Branch name length (max characters)",
    metric: "git.branch_name_max_length",
    target: "< 60",
  },
  {
    requirement: "Parallel speedup (wave wall time / sum of bolt times)",
    metric: "exec.parallel_speedup",
    target: "< 1 for waves of >= 2 bolts",
  },
  {
    requirement: "Question latency (asked -> shown in coordinator terminal)",
    metric: "questions.latency_shown_s",
    target: "< 60 s while the coordinator is active",
  },
];

// EN: Number a metric contributes to the aggregate: its value, or the median `p50` of a latency summary.
// RU: Число, которое метрика вносит в агрегат: ее значение либо медиана `p50` сводки задержек.
export function numericOf(metric: Metric): number | null | "other" {
  const value = metric.value;
  if (typeof value === "number") {
    return value;
  }
  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "p50" in value &&
    typeof value.p50 === "number"
  ) {
    return value.p50;
  }
  return "other";
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function medianOf(sorted: readonly number[]): number {
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle] ?? 0;
  return sorted.length % 2 === 1
    ? high
    : round4(((sorted[middle - 1] ?? 0) + high) / 2);
}

function aggregateOf(sets: readonly MetricSet[]): AggregateEntry[] {
  const names = [
    ...new Set(sets.flatMap((set) => set.metrics.map((metric) => metric.name))),
  ];
  const entries: AggregateEntry[] = [];
  for (const name of names) {
    const metrics = sets.flatMap((set) =>
      set.metrics.filter((metric) => metric.name === name),
    );
    const ok = metrics.filter((metric) => metric.status === "ok");
    const values = ok.map(numericOf);
    if (values.includes("other")) {
      continue;
    }
    const numbers = values
      .filter((value): value is number => typeof value === "number")
      .sort((a, b) => a - b);
    entries.push({
      name,
      unit: metrics[0]?.unit ?? "",
      sets: numbers.length,
      min: numbers[0] ?? null,
      median: numbers.length === 0 ? null : medianOf(numbers),
      max: numbers.at(-1) ?? null,
    });
  }
  return entries;
}

function targetsOf(aggregate: readonly AggregateEntry[]): ProposedTarget[] {
  return PROCESS_ROWS.map((row) => {
    const entry = aggregate.find((item) => item.name === row.metric);
    const baseline = entry === undefined || entry.sets === 0 ? null : entry;
    return {
      requirement: row.requirement,
      metric: row.metric,
      baseline,
      target: baseline === null ? "no baseline" : row.target,
    };
  });
}

/**
 * EN: Builds the report of the sets in the given order with `min`, `median`, `max` per numeric metric over `ok` sets.
 * RU: Строит отчет по наборам в заданном порядке с `min`, `median`, `max` каждой числовой метрики по наборам `ok`.
 */
export function buildBaselineReport(
  sets: readonly MetricSet[],
  options: BaselineOptions,
): BaselineReport {
  const aggregate = aggregateOf(sets);
  return {
    schema: REPORT_SCHEMA,
    kind: "baseline",
    generated_at: options.generatedAt,
    command: options.command,
    sets,
    aggregate,
    targets: targetsOf(aggregate),
  };
}

/**
 * EN: Text of `baseline.json`, deterministic for the same report.
 * RU: Текст `baseline.json`, детерминированный для одного и того же отчета.
 */
export function renderBaselineJson(report: BaselineReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

const cell = (text: string): string => text.replaceAll("|", "\\|");

function valueCell(metric: Metric | undefined): string {
  if (metric === undefined) {
    return "-";
  }
  if (metric.status === "unavailable") {
    return "n/a";
  }
  return typeof metric.value === "number"
    ? String(metric.value)
    : cell(JSON.stringify(metric.value));
}

function aggregateCell(entry: AggregateEntry | undefined): string {
  if (entry === undefined) {
    return "-";
  }
  if (entry.min === null || entry.median === null || entry.max === null) {
    return "n/a";
  }
  return `${String(entry.min)} / ${String(entry.median)} / ${String(entry.max)}`;
}

const row = (cells: readonly string[]): string => `| ${cells.join(" | ")} |`;

/**
 * EN: Text of `baseline.md`: metric table, "Unavailable metrics" and "Proposed targets".
 * RU: Текст `baseline.md`: таблица метрик, "Unavailable metrics" и "Proposed targets".
 */
export function renderBaselineMarkdown(report: BaselineReport): string {
  const intents = report.sets.map((set) => set.intent ?? "(range)");
  const names = [
    ...new Set(
      report.sets.flatMap((set) => set.metrics.map((metric) => metric.name)),
    ),
  ];
  const lines = [
    "# Baseline report",
    "",
    `- Schema: \`${report.schema}\``,
    `- Generated: ${report.generated_at}`,
    `- Command: \`${report.command}\``,
    "- Aggregate: min / median / max over the intents where the metric is available; a latency summary contributes its p50",
    "",
    "## Metrics",
    "",
    row(["Metric", ...intents, "Aggregate"]),
    row(["---", ...intents.map(() => "---"), "---"]),
  ];
  for (const name of names) {
    lines.push(
      row([
        `\`${name}\``,
        ...report.sets.map((set) =>
          valueCell(set.metrics.find((metric) => metric.name === name)),
        ),
        aggregateCell(report.aggregate.find((entry) => entry.name === name)),
      ]),
    );
  }
  lines.push("", "## Unavailable metrics", "");
  const unavailable = report.sets.flatMap((set) =>
    set.metrics
      .filter((metric) => metric.status === "unavailable")
      .map(
        (metric) =>
          `- ${String(set.intent)}: ${metric.name} - ${String(metric.reason)}`,
      ),
  );
  lines.push(...(unavailable.length === 0 ? ["None."] : unavailable));
  lines.push(
    "",
    "## Proposed targets",
    "",
    row([
      "Requirement",
      "Baseline aggregate",
      "Proposed target",
      "Source metric",
    ]),
    row(["---", "---", "---", "---"]),
  );
  for (const target of report.targets) {
    const baseline =
      target.baseline === null
        ? "n/a"
        : `${aggregateCell(target.baseline)} (${target.baseline.unit}, n=${String(target.baseline.sets)})`;
    lines.push(
      row([
        target.requirement,
        baseline,
        cell(target.target),
        `\`${target.metric}\``,
      ]),
    );
  }
  return `${lines.join("\n")}\n`;
}
