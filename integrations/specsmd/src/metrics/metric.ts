// EN: Constructors of metric records.
// RU: Конструкторы записей метрик.
import type { Metric, MetricSource, MetricValue } from "./types.js";

// EN: Rounds a ratio to four decimals so that equal histories give equal text.
// RU: Округляет отношение до четырех знаков, чтобы равные истории давали равный текст.
export function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function okMetric(
  name: string,
  value: Exclude<MetricValue, null>,
  unit: string,
  source: MetricSource,
): Metric {
  return { name, value, unit, source, status: "ok", reason: null };
}

export function unavailableMetric(
  name: string,
  unit: string,
  source: MetricSource,
  reason: string,
): Metric {
  return { name, value: null, unit, source, status: "unavailable", reason };
}
