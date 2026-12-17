// EN: Marker of a bolt worker in a hook call: the environment variables set by the runner and the agent type of a
// EN: subagent bolt worker. Kept apart from the profile rules so an unmarked call loads nothing more.
// RU: Маркер рабочего болта в вызове хука: переменные окружения, задаваемые исполнителем, и тип агента рабочего-
// RU: субагента. Вынесен отдельно от правил профиля, чтобы непомеченный вызов больше ничего не загружал.
import { isWorkerRole } from "../gate/loop/worker-role.js";
import type { HookInput } from "./types.js";

// EN: Environment variables that mark and bind a worker process; the single table of the marker guard.
// RU: Переменные окружения, которые помечают и привязывают процесс рабочего; единая таблица защиты маркера.
export const WORKER_MARKERS = [
  "AIDLC_ROLE",
  "AIDLC_BOLT",
  "AIDLC_COORDINATOR_ROOT",
  "AIDLC_BACKEND",
] as const;

// EN: Agent type of a subagent bolt worker (`.claude/agents/aidlc-bolt-worker.md`).
// RU: Тип агента рабочего болта-субагента (`.claude/agents/aidlc-bolt-worker.md`).
export const BOLT_WORKER_AGENT_TYPE = "aidlc-bolt-worker";

const nonEmpty = (value: string | undefined): boolean =>
  value !== undefined && value !== "";

/**
 * EN: True for a worker-marked hook call: a subagent (`agent_id`), a worker role value of `AIDLC_ROLE`, a bolt binding
 * EN: (`AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT`) or the agent type of a subagent bolt worker.
 * RU: True для вызова хука с маркером рабочего: субагент (`agent_id`), значение роли рабочего в `AIDLC_ROLE`, привязка
 * RU: к болту (`AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT`) или тип агента рабочего-субагента.
 */
export function isWorkerMarked(
  input: HookInput,
  vars: Readonly<Record<string, string | undefined>>,
): boolean {
  return (
    input.agentId !== undefined ||
    input.agentType === BOLT_WORKER_AGENT_TYPE ||
    isWorkerRole(vars) ||
    WORKER_MARKERS.some((name) => name !== "AIDLC_ROLE" && nonEmpty(vars[name]))
  );
}
