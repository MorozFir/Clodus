// EN: Metric set of an intent or of a range of history: git, execution and question metrics.
// RU: Набор метрик интента или диапазона истории: метрики git, выполнения и вопросов.
import type { Stats } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { UsageError } from "../shared/errors.js";
import { MetricsRefusalError } from "./errors.js";
import { runRecordMetrics, waveMetrics } from "./exec-metrics.js";
import {
  attributeCommits,
  commitMetrics,
  countAttributions,
  layoutMetrics,
} from "./git-metrics.js";
import { readLog, resolveCommit } from "./git-history.js";
import {
  listIntentIds,
  readAllBolts,
  readIntent,
  type IntentDoc,
} from "./intent-data.js";
import { eventLogMetrics } from "./question-metrics.js";
import {
  METRICS_SCHEMA,
  type IntentAttribution,
  type MetricSet,
} from "./types.js";

export interface BuildOptions {
  /** EN: Root of the work tree. RU: Корень рабочего дерева. */
  readonly root: string;
  /** EN: Starting revision of the history, default `HEAD`. RU: Начальная ревизия истории, по умолчанию `HEAD`. */
  readonly ref?: string;
  readonly now: () => Date;
}

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * EN: Requires the directory `memory-bank/intents/<id>/`; a missing one is refused with exit 3 naming the id.
 * RU: Требует каталог `memory-bank/intents/<id>/`; отсутствующий отклоняется с кодом 3 и названием идентификатора.
 */
export async function assertIntentExists(
  root: string,
  id: string,
): Promise<void> {
  if (!SAFE_ID.test(id)) {
    throw new UsageError(`invalid intent id "${id}"`);
  }
  const path = join(root, "memory-bank", "intents", id);
  let info: Stats | null = null;
  try {
    info = await stat(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT" && code !== "ENOTDIR") {
      throw new MetricsRefusalError(
        `intent ${id} cannot be inspected: memory-bank/intents/${id}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
  }
  if (info?.isDirectory() !== true) {
    throw new MetricsRefusalError(
      `intent ${id} not found: memory-bank/intents/${id}/ does not exist`,
    );
  }
}

async function readIntents(root: string): Promise<IntentDoc[]> {
  const bolts = await readAllBolts(root);
  const intents: IntentDoc[] = [];
  for (const id of await listIntentIds(root)) {
    intents.push(await readIntent(root, id, bolts));
  }
  return intents;
}

/**
 * EN: Metric set of one intent; an intent without `memory-bank/intents/<id>/` is refused with exit 3.
 * RU: Набор метрик одного интента; интент без `memory-bank/intents/<id>/` отклоняется с кодом 3.
 */
export async function buildIntentMetrics(
  intent: string,
  options: BuildOptions,
): Promise<MetricSet> {
  await assertIntentExists(options.root, intent);
  const ref = options.ref ?? "HEAD";
  const head = await resolveCommit(options.root, ref);
  const log = await readLog(options.root, head, ref);
  const intents = await readIntents(options.root);
  const doc = intents.find((item) => item.id === intent);
  if (doc === undefined) {
    throw new MetricsRefusalError(`intent ${intent} not found`);
  }
  const { attributions, branches } = attributeCommits(log, intents);
  const layout = branches.get(intent);
  return {
    schema: METRICS_SCHEMA,
    intent,
    range: null,
    generated_at: options.now().toISOString(),
    metrics: [
      ...commitMetrics(
        countAttributions(attributions, intent),
        doc.bolts.length,
      ),
      ...(layout === undefined ? [] : layoutMetrics(doc, layout, options.root)),
      ...waveMetrics(doc.bolts),
      ...(await runRecordMetrics(options.root, intent, doc.bolts)),
      ...(await eventLogMetrics(options.root, intent)),
    ],
  };
}

/**
 * EN: Metric set of the commits of `<from>..<to>`, attributed per intent; an unresolved revision is refused with exit 3.
 * RU: Набор метрик коммитов `<from>..<to>` с отнесением к интентам; неразрешимая ревизия отклоняется с кодом 3.
 */
export async function buildRangeMetrics(
  range: string,
  options: BuildOptions,
): Promise<MetricSet> {
  const dots = range.indexOf("..");
  const from = range.slice(0, Math.max(dots, 0));
  const to = range.slice(dots + 2);
  if (dots <= 0 || to === "" || to.startsWith(".")) {
    throw new UsageError(`range "${range}" must have the form <from>..<to>`);
  }
  const fromId = await resolveCommit(options.root, from);
  const toId = await resolveCommit(options.root, to);
  const log = await readLog(options.root, `${fromId}..${toId}`, range);
  const intents = await readIntents(options.root);
  const { attributions } = attributeCommits(log, intents);
  const byIntent: Record<string, IntentAttribution> = {};
  const touched = [...new Set(attributions.map((item) => item.intent))].sort();
  for (const id of touched) {
    byIntent[id] = {
      metrics: commitMetrics(countAttributions(attributions, id), null),
    };
  }
  return {
    schema: METRICS_SCHEMA,
    intent: null,
    range,
    generated_at: options.now().toISOString(),
    metrics: commitMetrics(countAttributions(attributions, null), null),
    by_intent: byIntent,
  };
}
