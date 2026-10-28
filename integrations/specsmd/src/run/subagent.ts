// EN: Spawn spec of a subagent bolt worker; the coordinator session runs it with the Agent tool.
// RU: Описание порождения субагента-рабочего болта; сессия координатора выполняет его инструментом Agent.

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
 * EN: Spawn spec of a bolt: the bolt worker agent type, model and effort of `construction.worker`, a background run
 * EN: without Agent isolation (the runner created the worktree, decision table K5) and the brief as the prompt file.
 * RU: Описание порождения для болта: тип агента рабочего болта, модель и усилие `construction.worker`, фоновый запуск
 * RU: без изоляции Agent (worktree создал исполнитель, таблица решений K5) и задание как файл подсказки.
 */
export function buildSpawnSpec(input: SpawnInput): SpawnSpec {
  return {
    agent_type: BOLT_WORKER_AGENT,
    model: input.model,
    effort: input.effort,
    run_in_background: true,
    isolation: null,
    workdir: input.worktree,
    prompt_file: input.brief,
    description: `Run bolt ${input.bolt}`,
  };
}
