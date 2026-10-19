// EN: Metric set of an intent or of a range of history: git, execution and question metrics.
// RU: Набор метрик интента или диапазона истории: метрики git, выполнения и вопросов.
import { NotImplementedError, type MetricSet } from "./types.js";

export interface BuildOptions {
  /** EN: Root of the work tree. RU: Корень рабочего дерева. */
  readonly root: string;
  /** EN: Starting revision of the history, default `HEAD`. RU: Начальная ревизия истории, по умолчанию `HEAD`. */
  readonly ref?: string;
  readonly now: () => Date;
}

/**
 * EN: Metric set of one intent; an intent without `memory-bank/intents/<id>/` is refused with exit 3.
 * RU: Набор метрик одного интента; интент без `memory-bank/intents/<id>/` отклоняется с кодом 3.
 */
export function buildIntentMetrics(
  intent: string,
  options: BuildOptions,
): Promise<MetricSet> {
  throw new NotImplementedError(`buildIntentMetrics ${intent} ${options.root}`);
}

/**
 * EN: Metric set of the commits of `<from>..<to>`, attributed per intent; an unresolved revision is refused with exit 3.
 * RU: Набор метрик коммитов `<from>..<to>` с отнесением к интентам; неразрешимая ревизия отклоняется с кодом 3.
 */
export function buildRangeMetrics(
  range: string,
  options: BuildOptions,
): Promise<MetricSet> {
  throw new NotImplementedError(`buildRangeMetrics ${range} ${options.root}`);
}
