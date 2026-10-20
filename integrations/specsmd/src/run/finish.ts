// EN: `aidlc-run finish <bolt-id>`: one run record and the end of the run in `run-state.json`.
// RU: `aidlc-run finish <bolt-id>`: одна запись запуска и завершение запуска в `run-state.json`.
import type { CommandOutcome } from "../shared/cli.js";
import { NotImplementedError, type Env, type RunDeps } from "./types.js";

export interface FinishOptions {
  readonly root: string;
  readonly env: Env;
  readonly bolt: string;
  readonly outcome: "completed" | "failed";
  readonly orcaDispatch: string | null;
  readonly observedModel: string | null;
}

/**
 * EN: Records the end of a run (stub).
 * RU: Записывает завершение запуска (заглушка).
 */
export function runFinish(
  _options: FinishOptions,
  _deps: RunDeps,
): Promise<CommandOutcome> {
  return Promise.reject(new NotImplementedError("runFinish"));
}
