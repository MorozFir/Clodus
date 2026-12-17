// EN: Shared types and tables of the hook entrypoints (design 6.1-6.5).
// RU: Общие типы и таблицы точек входа хуков (дизайн 6.1-6.5).
import type { Phase } from "../gate/loop/types.js";
import {
  customRoleOfAgent,
  type CustomVerifier,
} from "../gate/verifiers/registry.js";

// EN: Parsed stdin of a hook call. Absent or ill-typed protocol fields are `undefined`.
// RU: Разобранный stdin вызова хука. Отсутствующие или неверно типизированные поля протокола равны `undefined`.
export interface HookInput {
  readonly event: string | undefined;
  readonly toolName: string | undefined;
  readonly toolInput: Readonly<Record<string, unknown>>;
  readonly cwd: string | undefined;
  // EN: Present only inside a delegated role run; absent means the main session.
  // RU: Присутствует только внутри делегированного запуска роли; отсутствие означает основную сессию.
  readonly agentId: string | undefined;
  readonly agentType: string | undefined;
  readonly stopHookActive: boolean;
  readonly source: string | undefined;
  // EN: Transcript file of a finished subagent (`agent_transcript_path`).
  // RU: Файл транскрипта завершенного субагента (`agent_transcript_path`).
  readonly agentTranscriptPath?: string;
}

export type Decision =
  | { readonly kind: "allow" }
  | { readonly kind: "deny"; readonly reason: string };

// EN: Allow with a replaced tool input; only the `Agent` rules return it.
// RU: Разрешение с заменой входа инструмента; возвращается только правилами `Agent`.
export interface UpdateDecision {
  readonly kind: "update";
  readonly updatedInput: Readonly<Record<string, unknown>>;
}

export type HookDecision = Decision | UpdateDecision;

export const ALLOW: Decision = { kind: "allow" };

export function deny(reason: string): Decision {
  return { kind: "deny", reason };
}

// EN: Roles that read and report only (design 5.2); they may write nothing but their own output file.
// RU: Роли, которые только читают и сообщают (дизайн 5.2); они пишут только собственный выходной файл.
export const READ_ONLY_ROLES = [
  "security",
  "functional",
  "edge-case",
  "refuter",
] as const;
// EN: A built-in read-only role or the id of a custom verifier role of the registry.
// RU: Встроенная роль только для чтения или идентификатор пользовательской роли верификатора из реестра.
export type ReadOnlyRole = string;

const ROLE_OF_AGENT_TYPE: Readonly<Record<string, ReadOnlyRole>> = {
  "aidlc-security-verifier": "security",
  "aidlc-functional-verifier": "functional",
  "aidlc-edge-case-auditor": "edge-case",
  "aidlc-finding-refuter": "refuter",
};

/**
 * EN: Read-only role of a run type, or `null` for worker, unknown and absent types.
 * RU: Роль только для чтения по типу запуска или `null` для рабочих, неизвестных и отсутствующих типов.
 */
export function roleOfAgentType(
  agentType: string | undefined,
  custom: readonly CustomVerifier[] = [],
): ReadOnlyRole | null {
  if (agentType === undefined) {
    return null;
  }
  return Object.hasOwn(ROLE_OF_AGENT_TYPE, agentType)
    ? (ROLE_OF_AGENT_TYPE[agentType] ?? null)
    : customRoleOfAgent(agentType, custom);
}

export const WRITE_TOOLS = ["Edit", "Write", "MultiEdit", "NotebookEdit"];

// EN: Phases in which tests may be written and production files are limited to stubs (design 6.3).
// RU: Фазы, в которых разрешено писать тесты, а production-файлы ограничены заглушками (дизайн 6.3).
export const TEST_PHASES: readonly string[] = [
  "test-authoring",
  "extending-tests",
];

// EN: Phases that run without a human; a stop in them is blocked once per phase entry (design 6.5).
// RU: Фазы без участия человека; остановка в них блокируется один раз на вход в фазу (дизайн 6.5).
export const AUTOMATIC_PHASES: readonly Phase[] = [
  "implementing",
  "verifying",
  "triaging",
  "deciding",
  "extending-tests",
];

// EN: The single list of `aidlc-gate` commands that record a human decision; workers and role runs never run them, the
// EN: coordinator session does (design 6.3, story worker-human-only-guard). A two-word entry is a subcommand pair, except
// EN: `lock --upstream`, which is `lock` with the `--upstream` option. `humanOnlyCommand` of `bash-rules.ts` reads this list.
// RU: Единый список команд `aidlc-gate`, фиксирующих решение человека; рабочие и запуски ролей их не выполняют, их выполняет
// RU: сессия координатора (дизайн 6.3, история worker-human-only-guard). Запись из двух слов - пара подкоманд, кроме
// RU: `lock --upstream`, то есть `lock` с опцией `--upstream`. `humanOnlyCommand` из `bash-rules.ts` читает этот список.
// EN: A recommendation record (`isRecommendationRecord` of `autonomy/rules.ts`) of `checkpoint`, `resume` or `conflict
// EN: resolve` is not a human decision; `fix-pass` (the fix pass of a CP-C `fix` decision) always is.
// RU: Запись по рекомендации (`isRecommendationRecord` из `autonomy/rules.ts`) для `checkpoint`, `resume` или `conflict
// RU: resolve` не является решением человека; `fix-pass` (проход исправлений по решению `fix` на CP-C) - всегда является.
export const HUMAN_ONLY_GATE_COMMANDS: readonly string[] = [
  "checkpoint",
  "resume",
  "abort",
  "budget",
  "lock --upstream",
  "finding accept",
  "conflict resolve",
  "fix-pass",
];
