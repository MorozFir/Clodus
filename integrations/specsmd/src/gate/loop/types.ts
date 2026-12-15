// EN: Types of the loop state of `aidlc-gate` (design 4.3, 4.8, 6.4, 7.2).
// RU: Типы состояния цикла `aidlc-gate` (дизайн 4.3, 4.8, 6.4, 7.2).
import type { RecordedLevel } from "../../autonomy/decisions.js";
import type { Decider } from "../../autonomy/rules.js";
import type { EffectiveConfig } from "../tests/types.js";
import { BUILTIN_ROLES } from "../verifiers/registry.js";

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

// EN: Who decided (`decided_by`), under which autonomy level and by which rule (story decision-record). The keys are
// EN: optional: records written before the change lack them and are read as `human`, `unknown`, `human`.
// RU: Кто принял решение (`decided_by`), при каком уровне автономности и по какому правилу (история decision-record).
// RU: Ключи необязательны: в записях, сделанных до изменения, их нет, и они читаются как `human`, `unknown`, `human`.
export type DecisionMark = {
  decided_by?: Decider;
  level?: RecordedLevel;
  rule?: string;
};

// EN: Keys of `DecisionMark`, in the order they are written.
// RU: Ключи `DecisionMark` в порядке записи.
export const DECISION_MARK_KEYS = ["decided_by", "level", "rule"] as const;

export interface Approval extends DecisionMark {
  digest?: import("../../run/questions/artifact.js").ArtifactDigest;
  approved_by: string;
  at: string;
  // EN: Reason of a recommendation record (`review after bolt end`); absent for an approval by a named approver.
  // RU: Причина записи по рекомендации (`review after bolt end`); отсутствует при одобрении названным лицом.
  reason?: string;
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

// EN: Roles that write an output file: the verifier roles of the bolt snapshot and `refuter`.
// RU: Роли, записывающие выходной файл: роли верификаторов из снимка болта и `refuter`.
export const OUTPUT_ROLES: readonly string[] = [...BUILTIN_ROLES, "refuter"];
export type OutputRole = string;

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

// EN: The decision keys are set on the history entries of `checkpoint --reject`, `resume` and `lock --upstream`.
// RU: Ключи решения ставятся в записях истории `checkpoint --reject`, `resume` и `lock --upstream`.
export interface HistoryEntry extends DecisionMark {
  at: string;
  event: string;
  from?: Phase;
  to?: Phase;
  detail?: string;
  // EN: Reason of a decision recorded by recommendation.
  // RU: Причина решения, записанного по рекомендации.
  reason?: string;
}

export interface AbortRecord extends DecisionMark {
  reason: string;
  approved_by: string;
  at: string;
}

// EN: One raise of the round limits made by a human with `aidlc-gate budget`.
// RU: Одно увеличение лимитов раундов, выполненное человеком командой `aidlc-gate budget`.
export interface BudgetChange extends DecisionMark {
  at: string;
  approved_by: string;
  reason: string;
  max_rounds: { from: number; to: number };
  max_extra_rounds: { from: number; to: number };
}

// EN: Findings a human selected for a fix: the extra round of a legacy snapshot (`resume --extra-round --fix`, `round` is
// EN: the new round) or the fix pass of the single review round (`fix-pass`, `round` is the review round).
// RU: Замечания, выбранные человеком для исправления: дополнительный раунд снимка прежнего вида (`resume --extra-round
// RU: --fix`, `round` - новый раунд) или проход исправлений единственного раунда проверки (`fix-pass`, `round` - раунд
// RU: проверки).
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
  // EN: Extra rounds granted to a legacy snapshot; required there, absent in a snapshot of the single review round.
  // RU: Дополнительные раунды снимка прежнего вида; там обязателен, в снимке единственного раунда проверки отсутствует.
  extra_rounds_used?: number;
  // EN: Fix passes used by a snapshot of the single review round (default 0); never present in a legacy snapshot.
  // RU: Израсходованные проходы исправлений снимка единственного раунда проверки (по умолчанию 0); в снимке прежнего вида
  // RU: отсутствует.
  fix_passes_used?: number;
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

export type ConflictResolutionRecord = DecisionMark & {
  as: ConflictResolution;
  approved_by: string;
  at: string;
  // EN: Test files covered by the amendment right (only `test-wrong`).
  // RU: Тестовые файлы, на которые дано право поправки (только `test-wrong`).
  files: string[];
  amendment_consumed: boolean;
};

export interface ConflictRecord {
  id: string;
  test: string;
  ref: string;
  reason: string;
  status: "open" | "resolved";
  created: string;
  resolution: ConflictResolutionRecord | null;
}

// EN: `verification/conflicts.json` (`aidlc-conflicts/v1`).
// RU: `verification/conflicts.json` (`aidlc-conflicts/v1`).
export interface ConflictsFile {
  schema: typeof CONFLICTS_SCHEMA;
  bolt: string;
  conflicts: ConflictRecord[];
}

export type DecisionValue = "done" | "fix" | "escalate";
