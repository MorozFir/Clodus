// EN: Question and decision metrics of an intent from its coordinator event log.
// RU: Метрики вопросов и решений интента по журналу событий координатора.
import { join } from "node:path";
import { parseInstant } from "./time.js";
import { readOptionalText } from "./intent-data.js";
import { okMetric, unavailableMetric } from "./metric.js";
import {
  AUTONOMY_LEVELS,
  readEventLog,
  type DecisionEntry,
  type QuestionEntry,
} from "./questions/events.js";
import type { LatencySummary, Metric } from "./types.js";

const QUESTION_NAMES: readonly { name: string; unit: string }[] = [
  { name: "questions.count_by_kind", unit: "count" },
  { name: "questions.pending", unit: "count" },
  { name: "questions.latency_shown_s", unit: "s" },
  { name: "questions.latency_answered_s", unit: "s" },
  { name: "questions.worker_idle_s", unit: "s" },
  { name: "questions.skipped_lines", unit: "count" },
  { name: "decisions.human_by_level", unit: "count" },
  { name: "decisions.coordinator_by_level", unit: "count" },
];

const source = "event-log";

// EN: Whole seconds (rounded) from `from` to `to`; `null` when either is not a time.
// RU: Целые секунды (с округлением) от `from` до `to`; `null`, если одно из значений не время.
function secondsBetween(from: string, to: string): number | null {
  const start = parseInstant(from);
  const end = parseInstant(to);
  return start === null || end === null
    ? null
    : Math.round((end - start) / 1000);
}

// EN: Median (nearest rank) and maximum of the values.
// RU: Медиана (по ближайшему рангу) и максимум значений.
function summarise(values: readonly number[]): LatencySummary {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    p50: sorted[Math.ceil(sorted.length / 2) - 1] ?? 0,
    max: sorted.at(-1) ?? 0,
  };
}

function latencyMetric(
  name: string,
  values: readonly number[],
  reason: string,
): Metric {
  return values.length === 0
    ? unavailableMetric(name, "s", source, reason)
    : okMetric(name, summarise(values), "s", source);
}

function perLevel(
  decisions: readonly DecisionEntry[],
  decidedBy: DecisionEntry["decided_by"],
): Record<string, number> {
  return Object.fromEntries(
    AUTONOMY_LEVELS.map((level) => [
      level,
      decisions.filter(
        (item) => item.decided_by === decidedBy && item.level === level,
      ).length,
    ]),
  );
}

function questionMetrics(questions: readonly QuestionEntry[]): Metric[] {
  const kinds = [...new Set(questions.map((item) => item.kind))].sort();
  const answered = questions.filter((item) => item.answered_at !== null);
  const toAnswer = answered
    .map((item) => secondsBetween(item.asked_at, item.answered_at ?? ""))
    .filter((value): value is number => value !== null);
  const toShow = answered
    .map((item) =>
      item.shown_at === null
        ? null
        : secondsBetween(item.asked_at, item.shown_at),
    )
    .filter((value): value is number => value !== null);
  return [
    okMetric(
      "questions.count_by_kind",
      Object.fromEntries(
        kinds.map((kind) => [
          kind,
          questions.filter((item) => item.kind === kind).length,
        ]),
      ),
      "count",
      source,
    ),
    okMetric(
      "questions.pending",
      questions.length - answered.length,
      "count",
      source,
    ),
    latencyMetric(
      "questions.latency_shown_s",
      toShow,
      answered.length === 0
        ? "no answered questions"
        : "no answered question with shown_at",
    ),
    latencyMetric(
      "questions.latency_answered_s",
      toAnswer,
      "no answered questions",
    ),
    okMetric(
      "questions.worker_idle_s",
      toAnswer.reduce((total, value) => total + value, 0),
      "s",
      source,
    ),
  ];
}

/**
 * EN: Question and decision metrics; without the event log every one of them is unavailable and names the log.
 * RU: Метрики вопросов и решений; без журнала событий каждая из них недоступна и называет журнал.
 */
export async function eventLogMetrics(
  root: string,
  intent: string,
): Promise<Metric[]> {
  const relative = `memory-bank/intents/${intent}/events.jsonl`;
  const content = await readOptionalText(
    root,
    join(root, "memory-bank", "intents", intent, "events.jsonl"),
  );
  if (content === null) {
    return QUESTION_NAMES.map(({ name, unit }) =>
      unavailableMetric(name, unit, source, `event log ${relative} not found`),
    );
  }
  const log = readEventLog(content);
  return [
    ...questionMetrics(log.questions),
    okMetric("questions.skipped_lines", log.skipped_lines, "count", source),
    okMetric(
      "decisions.human_by_level",
      perLevel(log.decisions, "human"),
      "count",
      source,
    ),
    okMetric(
      "decisions.coordinator_by_level",
      perLevel(log.decisions, "coordinator"),
      "count",
      source,
    ),
  ];
}
