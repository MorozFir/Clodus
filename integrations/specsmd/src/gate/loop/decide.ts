// EN: Termination decision of the verification loop (design 4.8).
// RU: Решение о завершении цикла проверки (дизайн 4.8).
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { loadBearingSet } from "../ledger/ledger.js";
import {
  isAtLeast,
  type Ledger,
  type LedgerFinding,
  type Role,
  type RoundRoleState,
} from "../ledger/types.js";
import { openConflicts } from "./conflicts.js";
import type { ConflictsFile, DecisionValue, LoopState } from "./types.js";

export interface DecideInput {
  round: number;
  // EN: `loop.max_rounds` plus the extra rounds granted so far.
  // RU: `loop.max_rounds` плюс уже выданные дополнительные раунды.
  maxRounds: number;
  maxFixAttempts: number;
  roles: Partial<Record<Role, RoundRoleState>>;
  openConflict: boolean;
  needsDecision: readonly string[];
  regressions: readonly string[];
  loadBearing: readonly string[];
  reproRequired: readonly string[];
  // EN: Size of the work set of the previous round; `null` when unknown.
  // RU: Размер рабочего набора предыдущего раунда; `null`, если неизвестен.
  previousWorkSet: number | null;
  // EN: Work-set findings whose `fix_attempts` reached the limit.
  // RU: Замечания рабочего набора, у которых `fix_attempts` достиг предела.
  attemptsExhausted: readonly string[];
}

export interface DecisionResult {
  decision: DecisionValue;
  reasons: string[];
  exitCode: number;
}

const escalate = (reason: string): DecisionResult => ({
  decision: "escalate",
  reasons: [reason],
  exitCode: GATE_EXIT.ESCALATE,
});

/**
 * EN: Rows of design 4.8 in their fixed order; the first match wins. The work set `W = LB + RR` (load-bearing plus
 * EN: repro-required findings) replaces `LB` in the budget and progress rows, so an unverified finding is never "clean".
 * RU: Строки таблицы 4.8 в фиксированном порядке; побеждает первое совпадение. Рабочий набор `W = LB + RR` (несущие
 * RU: плюс требующие repro замечания) заменяет `LB` в строках бюджета и прогресса, поэтому непроверенное замечание не "clean".
 */
export function decideTermination(input: DecideInput): DecisionResult {
  if (input.openConflict) {
    return escalate("conflict");
  }
  if (input.needsDecision.length > 0) {
    return escalate("decision-needed");
  }
  if (Object.values(input.roles).includes("failed")) {
    return escalate("verifier-failure");
  }
  if (input.regressions.length > 0) {
    return escalate("oscillation");
  }
  const work = input.loadBearing.length + input.reproRequired.length;
  if (work === 0) {
    return { decision: "done", reasons: ["clean"], exitCode: GATE_EXIT.PASS };
  }
  if (input.round >= input.maxRounds) {
    return escalate("budget");
  }
  if (
    input.round >= 2 &&
    input.previousWorkSet !== null &&
    work >= input.previousWorkSet
  ) {
    return escalate("no-progress");
  }
  if (input.attemptsExhausted.length > 0) {
    return escalate("no-progress");
  }
  return {
    decision: "fix",
    reasons: [
      ...(input.loadBearing.length > 0 ? ["open-load-bearing"] : []),
      ...(input.reproRequired.length > 0 ? ["repro-required"] : []),
    ],
    exitCode: GATE_EXIT.FAIL,
  };
}

export interface WorkSets {
  loadBearing: LedgerFinding[];
  reproRequired: LedgerFinding[];
  needsDecision: LedgerFinding[];
}

// EN: Load-bearing, repro-required and needs-decision findings of the ledger.
// RU: Несущие, требующие repro и требующие решения замечания журнала.
// EN: Findings in `selected` (chosen for a fix round) join the repro-required set when they are OPEN, introduced,
// EN: not advisory, need no decision and are `unverified` or `confirmed` without being load-bearing.
// RU: Замечания из `selected` (выбранные для раунда исправлений) попадают в набор "требует repro", если они OPEN,
// RU: внесены изменением, не справочные, не требуют решения и `unverified` либо `confirmed` без признака несущего.
export function workSets(
  ledger: Ledger,
  selected: readonly string[] = [],
): WorkSets {
  const open = ledger.findings.filter((finding) => finding.status === "OPEN");
  const loadBearing = loadBearingSet(ledger);
  const bearing = new Set(loadBearing.map((finding) => finding.id));
  return {
    loadBearing,
    reproRequired: open.filter(
      (finding) =>
        !bearing.has(finding.id) &&
        finding.report.origin === "introduced" &&
        !finding.advisory &&
        !finding.needs_decision &&
        ((finding.verification.status === "unverified" &&
          (isAtLeast(finding.severity, "medium") ||
            selected.includes(finding.id))) ||
          (finding.verification.status === "confirmed" &&
            selected.includes(finding.id))),
    ),
    needsDecision: open.filter((finding) => finding.needs_decision),
  };
}

// EN: Why a selected finding does not count as work in the decide work set, or null when it does.
// RU: Почему выбранное замечание не считается работой в наборе decide, либо null, если считается.
export function notWorkReason(
  ledger: Ledger,
  finding: LedgerFinding,
): string | null {
  const sets = workSets(ledger, [finding.id]);
  if (
    [...sets.loadBearing, ...sets.reproRequired].some(
      (item) => item.id === finding.id,
    )
  ) {
    return null;
  }
  if (finding.report.origin !== "introduced") {
    return "it predates the change (origin is not introduced)";
  }
  if (finding.advisory) return "it is advisory";
  if (finding.needs_decision) return "it needs decision from a human";
  return `its verification status is ${finding.verification.status}`;
}

export function buildDecideInput(
  ledger: Ledger,
  state: LoopState,
  conflicts: ConflictsFile,
): DecideInput {
  const sets = workSets(
    ledger,
    (state.selected_for_fix ?? []).flatMap((item) => item.findings),
  );
  const entry = ledger.rounds.find((round) => round.round === state.round);
  const previous = state.round_stats.find(
    (stat) => stat.round === state.round - 1,
  );
  const { max_fix_attempts: maxFixAttempts, max_rounds: maxRounds } =
    state.config.loop;
  const work = [...sets.loadBearing, ...sets.reproRequired];
  return {
    round: state.round,
    maxRounds: maxRounds + state.extra_rounds_used,
    maxFixAttempts,
    roles: entry?.roles ?? {},
    openConflict: openConflicts(conflicts).length > 0,
    needsDecision: sets.needsDecision.map((finding) => finding.id),
    regressions: entry?.oscillation ?? [],
    loadBearing: sets.loadBearing.map((finding) => finding.id),
    reproRequired: sets.reproRequired.map((finding) => finding.id),
    previousWorkSet:
      previous === undefined
        ? null
        : previous.load_bearing + previous.repro_required,
    attemptsExhausted: work
      .filter((finding) => finding.fix_attempts >= maxFixAttempts)
      .map((finding) => finding.id),
  };
}
