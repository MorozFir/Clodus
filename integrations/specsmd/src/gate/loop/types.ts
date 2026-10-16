// EN: Types of the loop state of `aidlc-gate` (design 4.3, 4.8, 6.4, 7.2).
// RU: Типы состояния цикла `aidlc-gate` (дизайн 4.3, 4.8, 6.4, 7.2).
import type { EffectiveConfig } from "../tests/types.js";

export const LOOP_STATE_SCHEMA = "aidlc-loop-state/v1";
export const CONFLICTS_SCHEMA = "aidlc-conflicts/v1";
export const RESULT_SCHEMA = "aidlc-gate-result/v1";
export const VERIFIED_BOLT_TYPE = "tdd-verified-construction-bolt";

export const PHASES = [
  "planning",
  "test-authoring",
  "locking",
  "implementing",
  "verifying",
  "triaging",
  "deciding",
  "extending-tests",
  "awaiting-human",
  "reporting",
  "complete",
  "aborted",
] as const;
export type Phase = (typeof PHASES)[number];

// EN: Phases after which no hook rule applies and no command may move the bolt.
// RU: Фазы, после которых правила хуков не действуют и никакая команда не двигает болт.
export const FINAL_PHASES: readonly Phase[] = ["complete", "aborted"];

export const CHECKPOINT_NAMES = ["plan", "tests", "report"] as const;
export type CheckpointName = (typeof CHECKPOINT_NAMES)[number];

export interface Approval {
  approved_by: string;
  at: string;
}

export const ESCALATION_KINDS = [
  "decision",
  "attempts",
  "tamper",
  "conflict",
  "manual",
  "checkpoint",
] as const;
export type EscalationKind = (typeof ESCALATION_KINDS)[number];

// EN: Why the loop waits for a human and where it continues after `resume`.
// RU: Почему цикл ждет человека и куда он продолжит после `resume`.
export interface Escalation {
  kind: EscalationKind;
  reasons: string[];
  summary: string;
  at: string;
  resume_phase: Phase;
  // EN: Attempt counter (key of `attempts`) that `resume` resets.
  // RU: Счетчик попыток (ключ `attempts`), который сбрасывает `resume`.
  counter?: string;
}

export const OUTPUT_ROLES = [
  "security",
  "functional",
  "edge-case",
  "refuter",
] as const;
export type OutputRole = (typeof OUTPUT_ROLES)[number];

export const OUTPUT_STATUSES = ["pending", "failed", "done"] as const;
export type OutputStatus = (typeof OUTPUT_STATUSES)[number];

// EN: Output a verifier or refuter is expected to write (registered by `expect`, read by the stop hook).
// RU: Вывод, который должен записать верификатор или рефьютер (регистрируется `expect`, читается хуком остановки).
export interface PendingOutput {
  role: OutputRole;
  round: number;
  // EN: Repository-relative path of the expected file.
  // RU: Путь ожидаемого файла относительно репозитория.
  output: string;
  finding?: string;
  lens?: string;
  hook_blocks: number;
  status: OutputStatus;
}

// EN: Reference to the report of a red or green gate run.
// RU: Ссылка на отчет запуска красных или зеленых ворот.
export interface GateRef {
  round: number;
  attempt: number;
  ok: boolean;
  exit_code: number;
  path: string;
  reviewed_tree: string | null;
  created: string;
}

export interface RoundStat {
  round: number;
  load_bearing: number;
  repro_required: number;
  decision?: "done" | "fix" | "escalate";
  reasons?: string[];
}

export interface HistoryEntry {
  at: string;
  event: string;
  from?: Phase;
  to?: Phase;
  detail?: string;
}

export interface AbortRecord {
  reason: string;
  approved_by: string;
  at: string;
}

// EN: One raise of the round limits made by a human with `aidlc-gate budget`.
// RU: Одно увеличение лимитов раундов, выполненное человеком командой `aidlc-gate budget`.
export interface BudgetChange {
  at: string;
  approved_by: string;
  reason: string;
  max_rounds: { from: number; to: number };
  max_extra_rounds: { from: number; to: number };
}

// EN: Findings a human selected for an extra fix round (`resume --extra-round --fix`).
// RU: Замечания, выбранные человеком для дополнительного раунда исправлений (`resume --extra-round --fix`).
export interface FixSelection {
  round: number;
  findings: string[];
  approved_by: string;
  at: string;
}

// EN: `verification/state.json` (`aidlc-loop-state/v1`).
// RU: `verification/state.json` (`aidlc-loop-state/v1`).
export interface LoopState {
  schema: typeof LOOP_STATE_SCHEMA;
  bolt: string;
  phase: Phase;
  // EN: Number of the current (or last) verify round; 0 before the first green pass.
  // RU: Номер текущего (или последнего) раунда проверки; 0 до первого прохождения зеленых ворот.
  round: number;
  base_commit: string;
  created: string;
  updated: string;
  config: EffectiveConfig;
  extra_rounds_used: number;
  attempts: Record<string, number>;
  checkpoints: Partial<Record<CheckpointName, Approval>>;
  last_red: GateRef | null;
  last_red_pass: GateRef | null;
  last_green: GateRef | null;
  lock_pending: boolean;
  lock_epoch: number;
  pending_outputs: Record<string, PendingOutput>;
  round_stats: RoundStat[];
  escalation: Escalation | null;
  abort: AbortRecord | null;
  history: HistoryEntry[];
  // EN: Optional keys; `readLoopState` returns `[]` when a file written earlier lacks them.
  // RU: Необязательные ключи; `readLoopState` возвращает `[]`, если в ранее записанном файле их нет.
  budget_history?: BudgetChange[];
  selected_for_fix?: FixSelection[];
}

export const CONFLICT_RESOLUTIONS = [
  "test-wrong",
  "spec-wrong",
  "implementation-wrong",
] as const;
export type ConflictResolution = (typeof CONFLICT_RESOLUTIONS)[number];

export interface ConflictRecord {
  id: string;
  test: string;
  ref: string;
  reason: string;
  status: "open" | "resolved";
  created: string;
  resolution: {
    as: ConflictResolution;
    approved_by: string;
    at: string;
    // EN: Test files covered by the amendment right (only `test-wrong`).
    // RU: Тестовые файлы, на которые дано право поправки (только `test-wrong`).
    files: string[];
    amendment_consumed: boolean;
  } | null;
}

// EN: `verification/conflicts.json` (`aidlc-conflicts/v1`).
// RU: `verification/conflicts.json` (`aidlc-conflicts/v1`).
export interface ConflictsFile {
  schema: typeof CONFLICTS_SCHEMA;
  bolt: string;
  conflicts: ConflictRecord[];
}

export type DecisionValue = "done" | "fix" | "escalate";
