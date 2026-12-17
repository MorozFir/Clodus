// EN: Comparison report: metrics of one intent against the baseline aggregate and the targets, JSON and markdown renderings.
// RU: Отчет сравнения: метрики одного интента относительно агрегата базы и целей, представления JSON и markdown.
import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import { UsageError } from "../../shared/errors.js";
import {
  REPORT_SCHEMA,
  type AggregateEntry,
  type ComparisonEntry,
  type ComparisonReport,
  type Metric,
  type MetricSet,
  type TargetOperator,
  type TargetSpec,
  type Verdict,
} from "../types.js";
import { numericOf } from "./baseline.js";

export interface ComparisonOptions {
  /** EN: ISO 8601 UTC. RU: ISO 8601 UTC. */
  readonly generatedAt: string;
  /** EN: Command line recorded in the report header. RU: Командная строка, записываемая в заголовок отчета. */
  readonly command: string;
  /** EN: Lines of the Notes section written by the caller. RU: Строки раздела Notes, заданные вызывающим. */
  readonly notes?: readonly string[];
}

const OPERATORS: readonly TargetOperator[] = ["<", "<=", "=", ">="];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const nullableNumber = (value: unknown): value is number | null =>
  value === null || (typeof value === "number" && Number.isFinite(value));

async function readFileOf(path: string, label: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new UsageError(
      `${label} file ${path} cannot be read: ${code === "ENOENT" ? "file not found" : String(code)}`,
    );
  }
}

/**
 * EN: Reads `baseline.json`; a missing file, invalid JSON, another `schema` or `kind` is a usage error naming the file.
 * RU: Читает `baseline.json`; отсутствующий файл, неверный JSON, иные `schema` или `kind` - ошибка использования с именем файла.
 */
export async function loadBaseline(
  path: string,
): Promise<readonly AggregateEntry[]> {
  const text = await readFileOf(path, "baseline");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new UsageError(`baseline file ${path} is not valid JSON`);
  }
  if (!isRecord(data) || data["schema"] !== REPORT_SCHEMA) {
    throw new UsageError(
      `baseline file ${path} does not have schema ${REPORT_SCHEMA}`,
    );
  }
  if (data["kind"] !== "baseline") {
    throw new UsageError(`baseline file ${path} does not have kind baseline`);
  }
  const aggregate = data["aggregate"];
  if (!Array.isArray(aggregate)) {
    throw new UsageError(`baseline file ${path} has no aggregate list`);
  }
  return aggregate.map((item: unknown): AggregateEntry => {
    if (
      !isRecord(item) ||
      typeof item["name"] !== "string" ||
      !nullableNumber(item["min"]) ||
      !nullableNumber(item["median"]) ||
      !nullableNumber(item["max"])
    ) {
      throw new UsageError(
        `baseline file ${path} has a malformed aggregate entry`,
      );
    }
    return {
      name: item["name"],
      unit: typeof item["unit"] === "string" ? item["unit"] : "",
      sets: typeof item["sets"] === "number" ? item["sets"] : 0,
      min: item["min"],
      median: item["median"],
      max: item["max"],
    };
  });
}

/**
 * EN: Reads `targets.yaml`; an unknown operator, a non-numeric value or a repeated metric is a usage error naming the file.
 * RU: Читает `targets.yaml`; неизвестный оператор, нечисловое значение или повтор метрики - ошибка использования с именем файла.
 */
export async function loadTargets(
  path: string,
): Promise<ReadonlyMap<string, TargetSpec>> {
  const text = await readFileOf(path, "targets");
  let data: unknown;
  try {
    data = parse(text);
  } catch {
    throw new UsageError(`targets file ${path} is not valid YAML`);
  }
  const list = isRecord(data) ? data["targets"] : undefined;
  if (!Array.isArray(list)) {
    throw new UsageError(`targets file ${path} has no targets list`);
  }
  const targets = new Map<string, TargetSpec>();
  for (const item of list as unknown[]) {
    if (!isRecord(item) || typeof item["metric"] !== "string") {
      throw new UsageError(`targets file ${path} has an entry without metric`);
    }
    const metric = item["metric"];
    const operator = item["operator"];
    if (!OPERATORS.includes(operator as TargetOperator)) {
      throw new UsageError(
        `targets file ${path}: metric ${metric} has unknown operator ${JSON.stringify(operator)}`,
      );
    }
    const value = item["value"];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new UsageError(
        `targets file ${path}: metric ${metric} has a non-numeric value`,
      );
    }
    if (targets.has(metric)) {
      throw new UsageError(
        `targets file ${path}: metric ${metric} is given more than once`,
      );
    }
    targets.set(metric, {
      operator: operator as TargetOperator,
      value,
      unit: typeof item["unit"] === "string" ? item["unit"] : null,
    });
  }
  return targets;
}

// EN: Numeric equality uses the stored value, no rounding.
// RU: Числовое равенство использует хранимое значение, без округления.
function satisfies(result: number, target: TargetSpec): boolean {
  switch (target.operator) {
    case "<":
      return result < target.value;
    case "<=":
      return result <= target.value;
    case "=":
      return result === target.value;
    case ">=":
      return result >= target.value;
  }
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

// EN: Result of one metric: its number, or the reason it has none.
// RU: Результат одной метрики: ее число либо причина его отсутствия.
function resultOf(
  metric: Metric | undefined,
): { value: number } | { reason: string } {
  if (metric === undefined) {
    return { reason: "metric absent from the result" };
  }
  if (metric.status === "unavailable") {
    return { reason: metric.reason ?? "unavailable" };
  }
  const value = numericOf(metric);
  return typeof value === "number"
    ? { value }
    : { reason: "metric has no single numeric value" };
}

/**
 * EN: Compares the metric set with the baseline aggregate and the targets; one entry per metric of the aggregate or of the
 * EN: targets. `targets` is empty when `--targets` is not given, every available metric is then `no-target`.
 * RU: Сравнивает набор метрик с агрегатом базы и целями; по одной записи на метрику агрегата или целей. Без `--targets`
 * RU: `targets` пуст, и каждая доступная метрика получает `no-target`.
 */
export function buildComparisonReport(
  set: MetricSet,
  aggregate: readonly AggregateEntry[],
  targets: ReadonlyMap<string, TargetSpec>,
  options: ComparisonOptions,
): ComparisonReport {
  const names = [
    ...new Set([...aggregate.map((entry) => entry.name), ...targets.keys()]),
  ];
  const comparison = names.flatMap((name): ComparisonEntry[] => {
    const entry = aggregate.find((item) => item.name === name);
    const metric = set.metrics.find((item) => item.name === name);
    const target = targets.get(name) ?? null;
    // EN: An `ok` metric without a single number (a count per kind or level) has nothing to compare; "Other metrics" shows it.
    // RU: Метрика `ok` без единого числа (счетчик по видам или уровням) сравнению не подлежит; ее показывает "Other metrics".
    if (
      target === null &&
      metric?.status === "ok" &&
      numericOf(metric) === "other"
    ) {
      return [];
    }
    const baseline = entry?.median ?? null;
    const result = resultOf(metric);
    const common = {
      metric: name,
      unit: metric?.unit ?? entry?.unit ?? target?.unit ?? "",
      baseline,
      baseline_min: entry?.min ?? null,
      baseline_max: entry?.max ?? null,
      target,
    };
    if ("reason" in result) {
      return [
        {
          ...common,
          result: null,
          delta: null,
          verdict: "unavailable",
          reason:
            metric === undefined && entry === undefined
              ? "metric absent from the baseline and from the result"
              : result.reason,
        },
      ];
    }
    const verdict: Verdict =
      target === null
        ? "no-target"
        : satisfies(result.value, target)
          ? "met"
          : "not-met";
    return [
      {
        ...common,
        result: result.value,
        delta: baseline === null ? null : round4(result.value - baseline),
        verdict,
        reason: null,
      },
    ];
  });
  const withTarget = comparison.filter((item) => item.target !== null);
  const incomplete = set.metrics
    .filter((metric) => metric.name === "exec.excluded_bolts")
    .flatMap((metric) =>
      Array.isArray(metric.value)
        ? (metric.value as readonly { bolt: string; reason: string }[])
        : [],
    )
    .map(
      (item) => `Bolt ${item.bolt} is excluded from the waves: ${item.reason}`,
    );
  return {
    schema: REPORT_SCHEMA,
    kind: "comparison",
    generated_at: options.generatedAt,
    command: options.command,
    intent: set.intent ?? "",
    set,
    comparison,
    summary: {
      met: withTarget.filter((item) => item.verdict === "met").length,
      total: withTarget.length,
    },
    notes: [...incomplete, ...(options.notes ?? [])],
  };
}

/**
 * EN: Text of `final.json`, deterministic for the same report.
 * RU: Текст `final.json`, детерминированный для одного и того же отчета.
 */
export function renderComparisonJson(report: ComparisonReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

const cell = (text: string): string => text.replaceAll("|", "\\|");
const row = (cells: readonly string[]): string => `| ${cells.join(" | ")} |`;
const show = (value: number | null): string =>
  value === null ? "n/a" : String(value);

function baselineCell(entry: ComparisonEntry): string {
  return entry.baseline === null
    ? "n/a"
    : `${String(entry.baseline)} (${show(entry.baseline_min)} / ${show(entry.baseline_max)})`;
}

function targetCell(target: TargetSpec | null): string {
  return target === null
    ? "-"
    : cell(
        `${target.operator} ${String(target.value)}${target.unit === null ? "" : ` ${target.unit}`}`,
      );
}

/**
 * EN: Text of `final.md`: metric table, summary line, "Unavailable metrics", "Other metrics" and "Notes".
 * RU: Текст `final.md`: таблица метрик, итоговая строка, "Unavailable metrics", "Other metrics" и "Notes".
 */
export function renderComparisonMarkdown(report: ComparisonReport): string {
  const lines = [
    `# Comparison report: ${report.intent}`,
    "",
    `- Schema: \`${report.schema}\``,
    `- Generated: ${report.generated_at}`,
    `- Command: \`${report.command}\``,
    "- Baseline: median of the baseline aggregate, with min / max in brackets; Delta = Result - Baseline median",
    "",
    "## Metrics",
    "",
    row(["Metric", "Baseline", "Result", "Delta", "Target", "Verdict"]),
    row(["---", "---", "---", "---", "---", "---"]),
  ];
  for (const entry of report.comparison) {
    lines.push(
      row([
        `\`${entry.metric}\``,
        baselineCell(entry),
        show(entry.result),
        show(entry.delta),
        targetCell(entry.target),
        entry.verdict,
      ]),
    );
  }
  lines.push(
    "",
    `${String(report.summary.met)}/${String(report.summary.total)} targets met`,
    "",
    "## Unavailable metrics",
    "",
  );
  const unavailable = report.comparison
    .filter((entry) => entry.verdict === "unavailable")
    .map((entry) => `- ${entry.metric} - ${String(entry.reason)}`);
  lines.push(...(unavailable.length === 0 ? ["None."] : unavailable));
  lines.push("", "## Other metrics", "");
  const distributions = report.set.metrics
    .filter(
      (metric) =>
        metric.status === "ok" &&
        typeof metric.value === "object" &&
        metric.value !== null &&
        !Array.isArray(metric.value) &&
        !("p50" in metric.value),
    )
    .map((metric) => `- \`${metric.name}\`: ${JSON.stringify(metric.value)}`);
  lines.push(...(distributions.length === 0 ? ["None."] : distributions));
  lines.push("", "## Notes", "");
  lines.push(
    ...(report.notes.length === 0
      ? ["None."]
      : report.notes.map((note) => `- ${note}`)),
  );
  return `${lines.join("\n")}\n`;
}
