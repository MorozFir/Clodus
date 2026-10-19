// EN: Baseline report: aggregate of metric sets, proposed NFR "Process" targets, JSON and markdown renderings.
// RU: Базовый отчет: агрегат наборов метрик, предлагаемые цели NFR "Process", представления JSON и markdown.
import {
  NotImplementedError,
  type BaselineReport,
  type MetricSet,
} from "../types.js";

export interface BaselineOptions {
  /** EN: ISO 8601 UTC. RU: ISO 8601 UTC. */
  readonly generatedAt: string;
  /** EN: Command line recorded in the report header. RU: Командная строка, записываемая в заголовок отчета. */
  readonly command: string;
}

/**
 * EN: Builds the report of the sets in the given order with `min`, `median`, `max` per numeric metric over `ok` sets.
 * RU: Строит отчет по наборам в заданном порядке с `min`, `median`, `max` каждой числовой метрики по наборам `ok`.
 */
export function buildBaselineReport(
  sets: readonly MetricSet[],
  options: BaselineOptions,
): BaselineReport {
  throw new NotImplementedError(
    `buildBaselineReport ${String(sets.length)} ${options.generatedAt}`,
  );
}

/**
 * EN: Text of `baseline.json`, deterministic for the same report.
 * RU: Текст `baseline.json`, детерминированный для одного и того же отчета.
 */
export function renderBaselineJson(report: BaselineReport): string {
  throw new NotImplementedError(`renderBaselineJson ${report.kind}`);
}

/**
 * EN: Text of `baseline.md`: metric table, "Unavailable metrics" and "Proposed targets".
 * RU: Текст `baseline.md`: таблица метрик, "Unavailable metrics" и "Proposed targets".
 */
export function renderBaselineMarkdown(report: BaselineReport): string {
  throw new NotImplementedError(`renderBaselineMarkdown ${report.kind}`);
}
