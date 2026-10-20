// EN: `aidlc-run start <bolt-id>`: validation, model, backend selection, worktree, brief, profile and launch.
// RU: `aidlc-run start <bolt-id>`: проверка, модель, выбор бэкенда, worktree, задание, профиль и запуск.
import type { CommandOutcome } from "../shared/cli.js";
import {
  NotImplementedError,
  type Backend,
  type Env,
  type RunDeps,
} from "./types.js";

export interface StartOptions {
  readonly root: string;
  readonly env: Env;
  readonly bolt: string;
  readonly backend: Backend | null;
  readonly coordinatorMode: string | null;
  readonly dryRun: boolean;
}

/**
 * EN: Runs the start of a bolt and returns the `result` (stub).
 * RU: Выполняет запуск болта и возвращает `result` (заглушка).
 */
export function runStart(
  _options: StartOptions,
  _deps: RunDeps,
): Promise<CommandOutcome> {
  return Promise.reject(new NotImplementedError("runStart"));
}
