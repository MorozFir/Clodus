// EN: Run state of an intent: `memory-bank/intents/<intent>/run-state.json`, schema `aidlc-run-state/v1`, written
// EN: atomically under a lock.
// RU: Состояние запусков намерения: `memory-bank/intents/<intent>/run-state.json`, схема `aidlc-run-state/v1`,
// RU: записывается атомарно под блокировкой.
import { NotImplementedError, type Backend, type RuleId } from "./types.js";

export const RUN_STATE_SCHEMA = "aidlc-run-state/v1";

export interface RunEntry {
  readonly bolt: string;
  readonly backend: Backend;
  readonly rule: RuleId;
  readonly status: "starting" | "running";
  readonly worktree: string | null;
  readonly branch: string | null;
  readonly model: string;
  readonly effort: string | null;
  readonly client: string;
  readonly started: string;
  readonly ended: string | null;
  readonly outcome: string | null;
}

export interface RunState {
  readonly schema: typeof RUN_STATE_SCHEMA;
  readonly intent: string;
  readonly runs: readonly RunEntry[];
}

/**
 * EN: Path of `run-state.json` of an intent.
 * RU: Путь `run-state.json` намерения.
 */
export function runStatePath(_root: string, _intent: string): string {
  throw new NotImplementedError("runStatePath");
}

/**
 * EN: Reads the run state; a missing file is an empty state (stub).
 * RU: Читает состояние запусков; отсутствующий файл - пустое состояние (заглушка).
 */
export function readRunState(
  _root: string,
  _intent: string,
): Promise<RunState> {
  return Promise.reject(new NotImplementedError("readRunState"));
}

/**
 * EN: Changes the run state under the lock and writes it atomically (stub).
 * RU: Изменяет состояние запусков под блокировкой и записывает его атомарно (заглушка).
 */
export function updateRunState<T>(
  _root: string,
  _intent: string,
  _change: (state: RunState) => { state: RunState; value: T },
): Promise<T> {
  return Promise.reject(new NotImplementedError("updateRunState"));
}
