// EN: Plain text rendering of metric sets: one table row per metric.
// RU: Текстовое представление наборов метрик: одна строка таблицы на метрику.
import type { Metric, MetricSet } from "../types.js";

const HEADER = ["Name", "Value", "Unit", "Status", "Reason"] as const;

function valueText(metric: Metric): string {
  if (metric.value === null) {
    return "n/a";
  }
  return typeof metric.value === "number"
    ? String(metric.value)
    : JSON.stringify(metric.value);
}

/**
 * EN: Table with the columns name, value, unit, status and reason, one row per metric.
 * RU: Таблица со столбцами name, value, unit, status и reason, по строке на метрику.
 */
export function renderMetricTable(metrics: readonly Metric[]): string {
  const rows = metrics.map((metric) => [
    metric.name,
    valueText(metric),
    metric.unit,
    metric.status,
    metric.reason ?? "",
  ]);
  const widths = HEADER.map((title, index) =>
    Math.max(title.length, ...rows.map((cells) => cells[index]?.length ?? 0)),
  );
  const line = (cells: readonly string[]): string =>
    cells
      .map((text, index) => text.padEnd(widths[index] ?? 0))
      .join("  ")
      .trimEnd();
  return [line(HEADER), ...rows.map(line)].join("\n");
}

/**
 * EN: Text of an intent or range result; a range lists its attributed intents after the totals.
 * RU: Текст результата по интенту или диапазону; диапазон перечисляет отнесенные интенты после итогов.
 */
export function renderSet(set: MetricSet): string {
  const title =
    set.intent === null ? `range ${String(set.range)}` : `intent ${set.intent}`;
  const parts = [
    `${title} (${set.schema}, generated ${set.generated_at})`,
    "",
    renderMetricTable(set.metrics),
  ];
  for (const [intent, attribution] of Object.entries(set.by_intent ?? {})) {
    parts.push(
      "",
      `attributed to intent ${intent}`,
      "",
      renderMetricTable(attribution.metrics),
    );
  }
  return parts.join("\n");
}
