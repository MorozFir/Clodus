// EN: Shapes of the model run records: one line of `model-runs.jsonl` (design 7, decision D1).
// RU: Формы записей запусков моделей: одна строка `model-runs.jsonl` (дизайн 7, решение D1).
import type { Complexity, Effort, Tier } from "../config/scales.js";

export const RUN_SCHEMA = "aidlc-model-run/v1";
export const RUNS_FILE = "model-runs.jsonl";
export const MAX_LINE_BYTES = 4096;

export type Executor = "orca" | "subagent" | "session";
export type Outcome = "completed" | "failed";
export type GateResult = "passed" | "failed";
export type FailureKind = "unknown-model" | "other";

// EN: Token counts of one run; an unknown figure is `null`, never a guess.
// RU: Число токенов одного запуска; неизвестная величина равна `null`, а не догадке.
export interface RunUsage {
  readonly input_tokens: number | null;
  readonly output_tokens: number | null;
}

// EN: One delegation outcome. Exactly one of `bolt` and `intent` is non-null.
// RU: Итог одной делегации. Ровно одно из полей `bolt` и `intent` не равно `null`.
export interface RunRecord {
  readonly ts: string;
  readonly stage: string;
  readonly bolt: string | null;
  readonly intent: string | null;
  readonly client: string | null;
  readonly executor: Executor;
  readonly tier: Tier | null;
  readonly model: string | null;
  readonly observed_model: string | null;
  readonly effort: Effort | null;
  readonly complexity: {
    readonly level: Complexity;
    readonly source: string;
  } | null;
  readonly provenance: {
    readonly tier: string;
    readonly effort: string;
    readonly model: string;
  } | null;
  readonly notes: readonly string[];
  readonly outcome: Outcome;
  readonly gate: GateResult | null;
  readonly failure: FailureKind | null;
  readonly usage: RunUsage;
  readonly cost_usd: number | null;
}
