// EN: Shapes of the process metrics: one metric record, the metric set of an intent or a range, and the baseline report.
// RU: Формы метрик процесса: запись одной метрики, набор метрик интента или диапазона и базовый отчет.

export const METRICS_SCHEMA = "aidlc-metrics/v1";
export const REPORT_SCHEMA = "aidlc-metrics-report/v1";

export type MetricStatus = "ok" | "unavailable";

// EN: Input a metric is computed from.
// RU: Источник, из которого вычисляется метрика.
export type MetricSource =
  | "git-log"
  | "bolt-frontmatter"
  | "git-events"
  | "git-block"
  | "run-records"
  | "event-log";

// EN: Median and maximum of a latency in whole seconds.
// RU: Медиана и максимум задержки в целых секундах.
export interface LatencySummary {
  readonly p50: number;
  readonly max: number;
}

// EN: One wave: a connected component of bolts whose `[started, completed]` intervals overlap.
// RU: Одна волна: связная компонента болтов, интервалы `[started, completed]` которых пересекаются.
export interface WaveDetail {
  /** EN: Bolt ids in the order of `started`. RU: Идентификаторы болтов в порядке `started`. */
  readonly bolts: readonly string[];
  /** EN: Latest `completed` minus earliest `started`, seconds. RU: Последний `completed` минус первый `started`, секунды. */
  readonly wall_s: number;
  /** EN: Sum of the bolt durations, seconds. RU: Сумма длительностей болтов, секунды. */
  readonly sum_s: number;
  /** EN: `wall_s / sum_s`. RU: `wall_s / sum_s`. */
  readonly speedup: number;
}

// EN: A bolt left out of the waves and the reason (missing field, status, inverted interval).
// RU: Болт, исключенный из волн, и причина (нет поля, статус, перевернутый интервал).
export interface ExcludedBolt {
  readonly bolt: string;
  readonly reason: string;
}

export type MetricValue =
  | number
  | Readonly<Record<string, number>>
  | LatencySummary
  | readonly WaveDetail[]
  | readonly ExcludedBolt[]
  | null;

// EN: One metric; an unavailable metric has `value: null` and a non-empty `reason`.
// RU: Одна метрика; у недоступной метрики `value: null` и непустая причина `reason`.
export interface Metric {
  readonly name: string;
  readonly value: MetricValue;
  readonly unit: string;
  readonly source: MetricSource;
  readonly status: MetricStatus;
  readonly reason: string | null;
}

// EN: Metrics of one intent inside a range result.
// RU: Метрики одного интента внутри результата по диапазону.
export interface IntentAttribution {
  readonly metrics: readonly Metric[];
}

// EN: Output of `aidlc-metrics intent --json` and `aidlc-metrics range --json`.
// RU: Вывод `aidlc-metrics intent --json` и `aidlc-metrics range --json`.
export interface MetricSet {
  readonly schema: typeof METRICS_SCHEMA;
  /** EN: Intent id, or `null` for a range. RU: Идентификатор интента или `null` для диапазона. */
  readonly intent: string | null;
  /** EN: `<from>..<to>` as given, or `null` for an intent. RU: `<from>..<to>` как задано или `null` для интента. */
  readonly range: string | null;
  /** EN: ISO 8601 UTC. RU: ISO 8601 UTC. */
  readonly generated_at: string;
  readonly metrics: readonly Metric[];
  /** EN: Range only: metrics per attributed intent. RU: Только для диапазона: метрики по каждому интенту. */
  readonly by_intent?: Readonly<Record<string, IntentAttribution>>;
}

// EN: Minimum, median and maximum of one numeric metric over the sets where it is `ok`; `null` when no set has it.
// RU: Минимум, медиана и максимум одной числовой метрики по наборам, где она `ok`; `null`, если ни в одном ее нет.
export interface AggregateEntry {
  readonly name: string;
  readonly unit: string;
  /** EN: Number of sets with the metric `ok`. RU: Число наборов, где метрика `ok`. */
  readonly sets: number;
  readonly min: number | null;
  readonly median: number | null;
  readonly max: number | null;
}

// EN: One proposed target of NFR "Process".
// RU: Одна предлагаемая цель NFR "Process".
export interface ProposedTarget {
  readonly requirement: string;
  /** EN: Source metric name. RU: Имя исходной метрики. */
  readonly metric: string;
  /** EN: Aggregate of the source metric, `null` without a baseline. RU: Агрегат исходной метрики, `null` без базы. */
  readonly baseline: AggregateEntry | null;
  readonly target: string;
}

// EN: Content of `baseline.json`.
// RU: Содержимое `baseline.json`.
export interface BaselineReport {
  readonly schema: typeof REPORT_SCHEMA;
  readonly kind: "baseline";
  readonly generated_at: string;
  /** EN: Command line that reproduces the report. RU: Командная строка, воспроизводящая отчет. */
  readonly command: string;
  readonly sets: readonly MetricSet[];
  readonly aggregate: readonly AggregateEntry[];
  readonly targets: readonly ProposedTarget[];
}

/**
 * EN: Raised by a body that is not implemented yet.
 * RU: Выбрасывается телом, которое еще не реализовано.
 */
export class NotImplementedError extends Error {
  constructor(message = "not implemented") {
    super(message);
    this.name = "NotImplementedError";
  }
}
