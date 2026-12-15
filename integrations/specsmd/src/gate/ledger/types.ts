// EN: Types of the findings ledger library (design 8.1-8.4).
// RU: Типы библиотеки журнала замечаний (дизайн 8.1-8.4).
import type { RecordedLevel } from "../../autonomy/decisions.js";
import type { Decider } from "../../autonomy/rules.js";
import { BUILTIN_ROLES, compareRoles } from "../verifiers/registry.js";

export const FINDINGS_SCHEMA = "aidlc-findings/v1";
export const VERDICT_SCHEMA = "aidlc-verdict/v1";
export const LEDGER_SCHEMA = "aidlc-findings-ledger/v1";

// EN: Built-in verifier roles; custom roles come from the registry of `memory-bank/verification.yaml`.
// RU: Встроенные роли верификаторов; пользовательские роли берутся из реестра `memory-bank/verification.yaml`.
export const ROLES: readonly string[] = BUILTIN_ROLES;
// EN: A role id: a built-in role or a kebab-case id registered by the project.
// RU: Идентификатор роли: встроенная роль или kebab-case идентификатор, зарегистрированный проектом.
export type Role = string;

// EN: A reporter is a verifier role or the deterministic gate itself (surviving mutants).
// RU: Источник замечания - роль верификатора или сам гейт (выжившие мутанты).
export type Reporter = string;

/**
 * EN: Order of two reporters: built-in roles, custom roles alphabetically, then the gate.
 * RU: Порядок двух источников: встроенные роли, пользовательские по алфавиту, затем гейт.
 */
export function compareReporters(a: Reporter, b: Reporter): number {
  if (a === "gate" || b === "gate") {
    return a === b ? 0 : a === "gate" ? 1 : -1;
  }
  return compareRoles(a, b);
}

// EN: Ordered from the most to the least severe.
// RU: Упорядочено от самой серьезной к наименее серьезной.
export const SEVERITIES = [
  "critical",
  "high",
  "medium",
  "low",
  "info",
] as const;
export type Severity = (typeof SEVERITIES)[number];

export const COVERAGE_VERDICTS = [
  "candidate",
  "no-sink",
  "reviewed",
  "skipped",
] as const;
export type CoverageVerdict = (typeof COVERAGE_VERDICTS)[number];

export const AC_VERDICTS = [
  "compliant",
  "not_compliant",
  "needs_human_verification",
] as const;
export type AcVerdictValue = (typeof AC_VERDICTS)[number];

export const PREVIOUS_STATES = [
  "still-present",
  "resolved",
  "cannot-tell",
] as const;
export type PreviousState = (typeof PREVIOUS_STATES)[number];

export const ORIGINS = ["introduced", "predates_change"] as const;
export type Origin = (typeof ORIGINS)[number];

export const EVIDENCE_ROLES = [
  "source",
  "sink",
  "missing-guard",
  "test",
  "rule",
  "spec",
] as const;
export type EvidenceRole = (typeof EVIDENCE_ROLES)[number];

export const REPRO_KINDS = ["test", "property", "command", "none"] as const;
export type ReproKind = (typeof REPRO_KINDS)[number];

export interface CoverageEntry {
  file: string;
  verdict: CoverageVerdict;
  note: string;
}

export interface AcVerdict {
  ref: string;
  verdict: AcVerdictValue;
  evidence: string[];
}

export interface PreviousEntry {
  id: string;
  state: PreviousState;
  evidence: string;
}

export interface FindingLocation {
  file: string;
  line_start: number;
  line_end: number;
  symbol: string;
  snippet: string;
}

export interface EvidenceItem {
  ref: string;
  role?: EvidenceRole;
  note: string;
}

export interface Repro {
  kind: ReproKind;
  language: string;
  sketch: string;
}

export interface Attack {
  attacker: string;
  gain: string;
}

// EN: One normalized finding body, as stored in reports and in `ledger.findings[].report`.
// RU: Нормализованное тело замечания: в отчетах и в `ledger.findings[].report`.
export interface FindingBody {
  category: string;
  rule: string | null;
  title: string;
  claim: string;
  trigger: string;
  impact: string;
  location: FindingLocation;
  evidence: EvidenceItem[];
  severity: Severity;
  confidence: number;
  origin: Origin;
  spec_ref: string | null;
  repro?: Repro;
  recommendation: string;
  needs_decision: boolean;
  attack?: Attack;
  evidence_mismatch?: boolean;
}

export interface Unknown {
  question: string;
  why_unresolved: string;
}

export interface Report {
  schema: typeof FINDINGS_SCHEMA;
  bolt: string;
  round: number;
  role: Role;
  base_commit: string;
  reviewed_tree: string;
  coverage: CoverageEntry[];
  ac_verdicts: AcVerdict[];
  previous: PreviousEntry[];
  findings: FindingBody[];
  unknowns: Unknown[];
}

export const LENSES = [
  "independent",
  "reachability",
  "impact",
  "defenses",
] as const;
export type Lens = (typeof LENSES)[number];

export const VERDICTS = [
  "confirm",
  "refute",
  "predates",
  "unverified",
] as const;
export type VerdictValue = (typeof VERDICTS)[number];

export const GROUNDS = [
  "sanitizer-present",
  "unreachable",
  "not-required-by-spec",
  "already-handled",
  "evidence-wrong",
  "other",
] as const;
export type Grounds = (typeof GROUNDS)[number];

export const SEVERITY_ADJUSTMENTS = ["none", "lower-one", "lower-two"] as const;
export type SeverityAdjustment = (typeof SEVERITY_ADJUSTMENTS)[number];

export interface VerdictEvidence {
  ref: string;
  note: string;
}

export interface Verdict {
  schema: typeof VERDICT_SCHEMA;
  bolt: string;
  round: number;
  finding: string;
  lens: Lens;
  verdict: VerdictValue;
  grounds: Grounds;
  evidence: VerdictEvidence[];
  severity_adjustment: SeverityAdjustment;
  rationale: string;
}

export const STATUSES = ["OPEN", "FIXED", "REFUTED", "ACCEPTED"] as const;
export type Status = (typeof STATUSES)[number];
export const TERMINAL_STATUSES = ["FIXED", "REFUTED", "ACCEPTED"] as const;

export const VERIFICATION_STATUSES = [
  "unverified",
  "confirmed",
  "refuted",
  "predates",
  "not-reproduced",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const BASELINE_STATES = [
  "new",
  "unchanged",
  "updated",
  "absent",
] as const;
export type BaselineState = (typeof BASELINE_STATES)[number];

export const RESOLUTION_KINDS = [
  "fixed",
  "refuted",
  "accepted",
  "deferred",
] as const;
export type ResolutionKind = (typeof RESOLUTION_KINDS)[number];

export const HISTORY_EVENTS = [
  "ingested",
  "voted",
  "linked-test",
  "fixed",
  "refuted",
  "accepted",
  "suppressed",
  "regression",
] as const;
export type HistoryEvent = (typeof HISTORY_EVENTS)[number];

export interface Vote {
  lens: Lens;
  verdict: VerdictValue;
  ref: string;
}

// EN: The decision keys `decided_by`, `level`, `rule` are set by `aidlc-gate finding accept` (story decision-record);
// EN: resolutions written before the change and those of the gate (`fixed`, `refuted`) lack them.
// RU: Ключи решения `decided_by`, `level`, `rule` ставит `aidlc-gate finding accept` (история decision-record);
// RU: в резолюциях, записанных до изменения, и в резолюциях ворот (`fixed`, `refuted`) их нет.
export interface Resolution {
  kind: ResolutionKind;
  round: number;
  by: string;
  rationale: string;
  follow_up: string;
  decided_by?: Decider;
  level?: RecordedLevel;
  rule?: string;
}

export interface HistoryEntry {
  at: string;
  round: number;
  event: HistoryEvent;
  detail?: string;
}

export interface LedgerFinding {
  id: string;
  fingerprint: string;
  group: string;
  reporters: Reporter[];
  first_round: number;
  last_seen_round: number;
  baseline_state: BaselineState;
  status: Status;
  verification: { status: VerificationStatus; votes: Vote[] };
  severity: Severity;
  severity_reported: Severity;
  confidence: number;
  load_bearing: boolean;
  needs_decision: boolean;
  advisory: boolean;
  fix_attempts: number;
  repro_tests: string[];
  regression_of: string | null;
  resolution: Resolution | null;
  report: FindingBody;
  history: HistoryEntry[];
}

export const ROUND_ROLE_STATES = ["ok", "failed"] as const;
export type RoundRoleState = (typeof ROUND_ROLE_STATES)[number];

export const DECISIONS = ["done", "fix", "escalate"] as const;
export type Decision = (typeof DECISIONS)[number];

export interface RoundEntry {
  round: number;
  roles: Partial<Record<Role, RoundRoleState>>;
  decision?: Decision;
  reasons?: string[];
  load_bearing_open?: number;
  oscillation?: string[];
}

export const SUPPRESSION_REASON_PATTERN =
  /^(refuted-earlier|convergence-low|excluded:[^\s]+)$/;

export interface Suppressed {
  fingerprint: string;
  round: number;
  reason: string;
}

export interface Ledger {
  schema: typeof LEDGER_SCHEMA;
  bolt: string;
  rounds: RoundEntry[];
  findings: LedgerFinding[];
  suppressed: Suppressed[];
}

// EN: Severity helpers: rank 0 is the most severe.
// RU: Вспомогательные функции серьезности: ранг 0 - самая серьезная.
export function severityRank(severity: Severity): number {
  return SEVERITIES.indexOf(severity);
}

export function isAtLeast(severity: Severity, threshold: Severity): boolean {
  return severityRank(severity) <= severityRank(threshold);
}

export function maxSeverity(a: Severity, b: Severity): Severity {
  return severityRank(a) <= severityRank(b) ? a : b;
}

export function lowerSeverity(severity: Severity, steps: number): Severity {
  const index = Math.min(severityRank(severity) + steps, SEVERITIES.length - 1);
  return SEVERITIES[index] ?? severity;
}
