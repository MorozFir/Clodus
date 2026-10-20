// EN: Spawn spec of a subagent bolt worker; the coordinator session runs it with the Agent tool.
// RU: Описание порождения субагента-рабочего болта; сессия координатора выполняет его инструментом Agent.
import { NotImplementedError } from "./types.js";

// EN: Agent type of a bolt worker (`.claude/agents/aidlc-bolt-worker.md`).
// RU: Тип агента рабочего болта (`.claude/agents/aidlc-bolt-worker.md`).
export const BOLT_WORKER_AGENT = "aidlc-bolt-worker";

export interface SpawnSpec {
  readonly agent_type: string;
  readonly model: string;
  readonly effort: string | null;
  readonly run_in_background: true;
  readonly isolation: null;
  readonly workdir: string;
  readonly prompt_file: string;
  readonly description: string;
}

export interface SpawnInput {
  readonly bolt: string;
  readonly worktree: string;
  readonly brief: string;
  readonly model: string;
  readonly effort: string | null;
}

/**
 * EN: Spawn spec of a bolt (stub).
 * RU: Описание порождения для болта (заглушка).
 */
export function buildSpawnSpec(_input: SpawnInput): SpawnSpec {
  throw new NotImplementedError("buildSpawnSpec");
}
