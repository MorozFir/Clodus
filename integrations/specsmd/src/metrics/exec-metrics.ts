// EN: Execution metrics of an intent: waves of bolts and counts of run records per executor.
// RU: Метрики выполнения интента: волны болтов и число записей запусков по исполнителям.
import { join } from "node:path";
import { validateRunRecord } from "../models/runs/log.js";
import { RUNS_FILE, type Executor } from "../models/runs/types.js";
import { analyseWaves, type BoltInterval } from "./exec/waves.js";
import type { BoltDoc } from "./intent-data.js";
import { readOptionalText } from "./intent-data.js";
import { okMetric, round4, unavailableMetric } from "./metric.js";
import type { ExcludedBolt, Metric } from "./types.js";

const EXECUTORS: readonly Executor[] = ["orca", "subagent", "session"];

// EN: Epoch milliseconds of a frontmatter time (text or date); `null` when absent or not a time.
// RU: Миллисекунды эпохи для времени из frontmatter (текст или дата); `null`, если его нет или это не время.
function toMillis(value: unknown): number | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.getTime();
  }
  if (typeof value !== "string") {
    return null;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

interface Measured {
  readonly intervals: BoltInterval[];
  readonly excluded: ExcludedBolt[];
}

function measureBolts(bolts: readonly BoltDoc[]): Measured {
  const intervals: BoltInterval[] = [];
  const excluded: ExcludedBolt[] = [];
  for (const bolt of bolts) {
    if (bolt.status !== "complete") {
      excluded.push({
        bolt: bolt.id,
        reason: `status is ${bolt.status ?? "missing"}, not complete`,
      });
      continue;
    }
    const started = toMillis(bolt.started);
    const completed = toMillis(bolt.completed);
    const missing = [
      ...(started === null ? ["started"] : []),
      ...(completed === null ? ["completed"] : []),
    ];
    if (started === null || completed === null) {
      excluded.push({
        bolt: bolt.id,
        reason: `${missing.join(" and ")} missing or not a time`,
      });
    } else if (completed < started) {
      excluded.push({ bolt: bolt.id, reason: "completed before started" });
    } else if (completed === started) {
      excluded.push({ bolt: bolt.id, reason: "zero duration" });
    } else {
      intervals.push({ bolt: bolt.id, started, completed });
    }
  }
  excluded.sort((a, b) => (a.bolt < b.bolt ? -1 : 1));
  return { intervals, excluded };
}

/**
 * EN: Bolt, wave and speedup metrics from the `started` and `completed` times of the complete bolts.
 * RU: Метрики болтов, волн и ускорения по времени `started` и `completed` завершенных болтов.
 */
export function waveMetrics(bolts: readonly BoltDoc[]): Metric[] {
  const { intervals, excluded } = measureBolts(bolts);
  const analysis = analyseWaves(intervals);
  const source = "bolt-frontmatter";
  return [
    okMetric("exec.bolts", intervals.length, "count", source),
    intervals.length === 0
      ? unavailableMetric(
          "exec.max_concurrent_bolts",
          "count",
          source,
          "no measured bolts",
        )
      : okMetric(
          "exec.max_concurrent_bolts",
          analysis.max_concurrent,
          "count",
          source,
        ),
    okMetric("exec.waves", analysis.waves.length, "count", source),
    okMetric(
      "exec.waves_detail",
      analysis.waves.map((wave) => ({
        ...wave,
        speedup: round4(wave.speedup),
      })),
      "",
      source,
    ),
    analysis.parallel_speedup === null
      ? unavailableMetric(
          "exec.parallel_speedup",
          "ratio",
          source,
          "no wave with at least 2 bolts",
        )
      : okMetric(
          "exec.parallel_speedup",
          round4(analysis.parallel_speedup),
          "ratio",
          source,
        ),
    okMetric("exec.excluded_bolts", excluded, "", source),
  ];
}

// EN: Counts the valid records of one file that `accept` takes; every unusable line is skipped and counted.
// RU: Считает корректные записи одного файла, которые принимает `accept`; каждая негодная строка пропускается и считается.
async function countFile(
  path: string,
  accept: (bolt: string | null, intent: string | null) => boolean,
  counts: Record<Executor, number>,
): Promise<{ skipped: number; found: boolean }> {
  const content = await readOptionalText(path);
  if (content === null) {
    return { skipped: 0, found: false };
  }
  let skipped = 0;
  for (const line of content.split("\n")) {
    if (line.trim() === "") {
      continue;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(line);
    } catch {
      skipped += 1;
      continue;
    }
    const checked = validateRunRecord(raw);
    if (!checked.ok) {
      skipped += 1;
    } else if (accept(checked.value.bolt, checked.value.intent)) {
      counts[checked.value.executor] += 1;
    }
  }
  return { skipped, found: true };
}

/**
 * EN: Run record metrics of an intent: records of its bolts' files and of its own file, per executor.
 * EN: A record of the intent-level file that names a bolt of another intent is ignored.
 * RU: Метрики записей запусков интента: записи файлов его болтов и его собственного файла по исполнителям.
 * RU: Запись файла уровня интента, называющая болт другого интента, игнорируется.
 */
export async function runRecordMetrics(
  root: string,
  intent: string,
  bolts: readonly BoltDoc[],
): Promise<Metric[]> {
  const counts: Record<Executor, number> = { orca: 0, subagent: 0, session: 0 };
  const ids = new Set(bolts.map((bolt) => bolt.id));
  let skipped = 0;
  let files = 0;
  for (const bolt of bolts) {
    const result = await countFile(
      join(root, "memory-bank", "bolts", bolt.id, RUNS_FILE),
      () => true,
      counts,
    );
    skipped += result.skipped;
    files += result.found ? 1 : 0;
  }
  const own = await countFile(
    join(root, "memory-bank", "intents", intent, RUNS_FILE),
    (bolt, owner) => (bolt === null ? owner === intent : ids.has(bolt)),
    counts,
  );
  skipped += own.skipped;
  files += own.found ? 1 : 0;
  const source = "run-records";
  if (files === 0) {
    return [
      unavailableMetric(
        "exec.runs_by_executor",
        "count",
        source,
        "no run records",
      ),
      unavailableMetric(
        "exec.runs_skipped_lines",
        "count",
        source,
        "no run records",
      ),
    ];
  }
  return [
    okMetric(
      "exec.runs_by_executor",
      Object.fromEntries(
        EXECUTORS.map((executor) => [executor, counts[executor]]),
      ),
      "count",
      source,
    ),
    okMetric("exec.runs_skipped_lines", skipped, "count", source),
  ];
}
