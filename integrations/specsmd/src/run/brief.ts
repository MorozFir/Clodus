// EN: Brief of a bolt run: `memory-bank/bolts/<bolt-id>/run/brief.md` of the coordinator root.
// RU: Задание запуска болта: `memory-bank/bolts/<bolt-id>/run/brief.md` в корне координатора.
import { NotImplementedError, type Backend } from "./types.js";

export interface BriefInput {
  readonly root: string;
  readonly bolt: string;
  readonly intent: string;
  readonly unit: string;
  readonly type: string;
  readonly stories: readonly string[];
  readonly worktree: string;
  readonly backend: Backend;
}

/**
 * EN: Text of the brief (stub).
 * RU: Текст задания (заглушка).
 */
export function renderBrief(_input: BriefInput): Promise<string> {
  return Promise.reject(new NotImplementedError("renderBrief"));
}
