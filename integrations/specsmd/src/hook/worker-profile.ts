// EN: Worker permission profile in the `PreToolUse` hook: lookup of the profile of the calling bolt worker (Orca worker by
// EN: `AIDLC_BOLT` + `AIDLC_COORDINATOR_ROOT`, subagent worker by `agent_type` + the `cd <worktree>` prefix against
// EN: `run-state.json`), rule matching of the generated `Bash(...)`, `Edit(...)`, `Write(...)` forms, the worker marker
// EN: guard and the escalation event of a denied call. A worker is never asked: every decision is allow or deny.
// RU: Профиль разрешений рабочего в хуке `PreToolUse`: поиск профиля вызывающего рабочего болта (рабочий Orca по
// RU: `AIDLC_BOLT` + `AIDLC_COORDINATOR_ROOT`, рабочий-субагент по `agent_type` и префиксу `cd <worktree>` по
// RU: `run-state.json`), сопоставление сгенерированных правил `Bash(...)`, `Edit(...)`, `Write(...)`, защита маркера
// RU: рабочего и событие эскалации для запрещенного вызова. Рабочего никогда не спрашивают: решение - allow или deny.
/* eslint-disable @typescript-eslint/no-unused-vars -- EN: stub parameters; RU: параметры заглушки */
import { NotImplementedError } from "../metrics/types.js";
import type { Decision, HookInput } from "./types.js";

// EN: Environment variables that mark and bind a worker process.
// RU: Переменные окружения, которые помечают и привязывают процесс рабочего.
export const WORKER_MARKERS = [
  "AIDLC_ROLE",
  "AIDLC_BOLT",
  "AIDLC_COORDINATOR_ROOT",
] as const;

// EN: Agent type of a subagent bolt worker (`.claude/agents/aidlc-bolt-worker.md`).
// RU: Тип агента рабочего болта-субагента (`.claude/agents/aidlc-bolt-worker.md`).
export const BOLT_WORKER_AGENT_TYPE = "aidlc-bolt-worker";

// EN: The bolt worker a hook call belongs to and where its profile and event log live.
// RU: Рабочий болта, которому принадлежит вызов хука, и где лежат его профиль и журнал событий.
export interface WorkerContext {
  readonly backend: "orca" | "subagent";
  readonly bolt: string;
  readonly intent: string;
  readonly coordinatorRoot: string;
  readonly worktree: string;
  readonly profilePath: string;
}

export interface WorkerCheckEnv {
  readonly vars: Readonly<Record<string, string | undefined>>;
  readonly now: () => string;
  readonly stderr: (text: string) => void;
  readonly lockTimeoutMs?: number;
}

/**
 * EN: Prefix every Bash command of a subagent bolt worker must start with (stub).
 * RU: Префикс, с которого должна начинаться каждая команда Bash рабочего-субагента (заглушка).
 */
export function subagentCommandPrefix(_worktree: string): string {
  throw new NotImplementedError("subagentCommandPrefix");
}

/**
 * EN: Worker context of a hook call, or `null` for the coordinator session (stub).
 * RU: Контекст рабочего для вызова хука либо `null` для сессии координатора (заглушка).
 */
export function findWorkerContext(
  _input: HookInput,
  _vars: Readonly<Record<string, string | undefined>>,
): Promise<WorkerContext | null> {
  return Promise.reject(new NotImplementedError("findWorkerContext"));
}

/**
 * EN: Profile decision for a worker call: `null` when the call is inside the profile, a deny with the escalation event
 * EN: appended otherwise (stub).
 * RU: Решение профиля для вызова рабочего: `null`, если вызов внутри профиля, иначе запрет с дописанным событием
 * RU: эскалации (заглушка).
 */
export function checkWorkerProfile(
  _input: HookInput,
  _worker: WorkerContext,
  _env: WorkerCheckEnv,
): Promise<Decision | null> {
  return Promise.reject(new NotImplementedError("checkWorkerProfile"));
}
