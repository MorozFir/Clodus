import type { DecisionFields } from "../../autonomy/decisions.js";
import { TransitionError } from "./errors.js";
import {
  baselineStates,
  dedupeFindings,
  fingerprintOf,
  type BaselineEntry,
} from "./fingerprint.js";
import {
  LEDGER_SCHEMA,
  compareReporters,
  TERMINAL_STATUSES,
  isAtLeast,
  type Decision,
  type HistoryEvent,
  type Ledger,
  type LedgerFinding,
  type Report,
  type Role,
  type RoundEntry,
} from "./types.js";

// EN: The findings ledger: a forward-only state machine over `OPEN -> FIXED | REFUTED | ACCEPTED` (design 8.3-8.4).
//     Every function is pure: it returns a new ledger, takes the clock as `now`, and appends to `history`.
// RU: Журнал замечаний: односторонний конечный автомат `OPEN -> FIXED | REFUTED | ACCEPTED` (дизайн 8.3-8.4).
//     Все функции чистые: возвращают новый журнал, время берут из `now` и дописывают `history`.

export interface ExclusionRule {
  id: string;
  role?: Role;
  // EN: Regular expressions matched against the finding category and claim.
  // RU: Регулярные выражения для категории и утверждения замечания.
  category?: string;
  claim?: string;
}

export interface ApplyReportsInput {
  round: number;
  reports: readonly Report[];
  failedRoles?: readonly Role[];
  exclusions?: readonly ExclusionRule[];
  now: string;
}

export interface ApplyReportsResult {
  ledger: Ledger;
  added: string[];
  oscillations: string[];
}

export function createLedger(bolt: string): Ledger {
  return {
    schema: LEDGER_SCHEMA,
    bolt,
    rounds: [],
    findings: [],
    suppressed: [],
  };
}

export function lastRound(ledger: Ledger): number {
  return ledger.rounds.reduce((max, entry) => Math.max(max, entry.round), 0);
}

const byId = (a: { id: string }, b: { id: string }): number =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

function isTerminal(finding: LedgerFinding): boolean {
  return (TERMINAL_STATUSES as readonly string[]).includes(finding.status);
}

/**
 * EN: Load-bearing (design 4.8): OPEN, introduced, not advisory, confirmed, and one of: critical/high with confidence
 *     >= 0.7; category `ac-not-met`; a quoted standards violation; a linked repro test.
 * RU: Несущее (дизайн 4.8): OPEN, внесено изменением, не справочное, подтверждено, и одно из: critical/high с
 *     уверенностью >= 0.7; категория `ac-not-met`; цитата нарушенного стандарта; связанный repro-тест.
 */
export function evaluateLoadBearing(finding: LedgerFinding): boolean {
  if (
    finding.status !== "OPEN" ||
    finding.advisory ||
    finding.report.origin === "predates_change"
  ) {
    return false;
  }
  if (finding.verification.status !== "confirmed") {
    return false;
  }
  const { category, rule } = finding.report;
  return (
    (isAtLeast(finding.severity, "high") && finding.confidence >= 0.7) ||
    category === "ac-not-met" ||
    (category === "standards-violation" &&
      rule !== null &&
      rule.trim() !== "") ||
    finding.repro_tests.length > 0
  );
}

export function loadBearingSet(ledger: Ledger): LedgerFinding[] {
  return ledger.findings.filter(evaluateLoadBearing).sort(byId);
}

// ---------------------------------------------------------------------------
// EN: Internal helpers shared with the triage module.  RU: Внутренние помощники, общие с модулем triage.
// ---------------------------------------------------------------------------

export function cloneLedger(ledger: Ledger): Ledger {
  return structuredClone(ledger);
}

export function requireFinding(ledger: Ledger, id: string): LedgerFinding {
  const found = ledger.findings.find((finding) => finding.id === id);
  if (found === undefined) {
    throw new TransitionError(
      "unknown-finding",
      `finding ${id} is not in the ledger`,
    );
  }
  return found;
}

export function requireOpen(ledger: Ledger, id: string): LedgerFinding {
  const found = requireFinding(ledger, id);
  if (found.status !== "OPEN") {
    throw new TransitionError(
      "terminal-status",
      `finding ${id} is ${found.status}; terminal statuses never change`,
    );
  }
  return found;
}

export function appendHistory(
  finding: LedgerFinding,
  at: string,
  round: number,
  event: HistoryEvent,
  detail?: string,
): void {
  finding.history.push(
    detail === undefined ? { at, round, event } : { at, round, event, detail },
  );
}

export function refreshLoadBearing(ledger: Ledger): void {
  for (const finding of ledger.findings) {
    finding.load_bearing = evaluateLoadBearing(finding);
  }
}

// ---------------------------------------------------------------------------
// EN: Ingestion of one round of reports.  RU: Прием одного раунда отчетов.
// ---------------------------------------------------------------------------

interface CompiledExclusion {
  id: string;
  role: Role | undefined;
  category: RegExp | undefined;
  claim: RegExp | undefined;
}

function compileExclusions(
  rules: readonly ExclusionRule[],
): CompiledExclusion[] {
  return rules.map((rule) => {
    if (
      rule.role === undefined &&
      rule.category === undefined &&
      rule.claim === undefined
    ) {
      throw new TransitionError(
        "invalid-exclusion",
        `exclusion ${rule.id} has no condition`,
      );
    }
    const compile = (source: string | undefined): RegExp | undefined => {
      if (source === undefined) {
        return undefined;
      }
      try {
        return new RegExp(source, "u");
      } catch (cause) {
        throw new TransitionError(
          "invalid-exclusion",
          `exclusion ${rule.id} has an invalid pattern`,
          { cause },
        );
      }
    };
    return {
      id: rule.id,
      role: rule.role,
      category: compile(rule.category),
      claim: compile(rule.claim),
    };
  });
}

function matchExclusion(
  rules: readonly CompiledExclusion[],
  role: Role,
  category: string,
  claim: string,
): CompiledExclusion | undefined {
  return rules.find(
    (rule) =>
      (rule.role === undefined || rule.role === role) &&
      (rule.category === undefined || rule.category.test(category)) &&
      (rule.claim === undefined || rule.claim.test(claim)),
  );
}

function latestOf(
  findings: readonly LedgerFinding[],
  fingerprint: string,
): LedgerFinding | undefined {
  let latest: LedgerFinding | undefined;
  for (const finding of findings) {
    if (
      finding.fingerprint === fingerprint &&
      (latest === undefined || finding.first_round > latest.first_round)
    ) {
      latest = finding;
    }
  }
  return latest;
}

function checkReports(ledger: Ledger, input: ApplyReportsInput): void {
  const expected = lastRound(ledger) + 1;
  if (input.round !== expected) {
    throw new TransitionError(
      "round-order",
      `round must be ${String(expected)}, got ${String(input.round)}; rounds are ingested in order`,
    );
  }
  const roles = new Set<Role>();
  for (const report of input.reports) {
    if (report.bolt !== ledger.bolt) {
      throw new TransitionError(
        "bolt-mismatch",
        `report is for bolt ${report.bolt}, ledger is for ${ledger.bolt}`,
      );
    }
    if (report.round !== input.round) {
      throw new TransitionError(
        "round-mismatch",
        `report of role ${report.role} is for round ${String(report.round)}, expected round ${String(input.round)}`,
      );
    }
    if (roles.has(report.role)) {
      throw new TransitionError(
        "duplicate-role",
        `role ${report.role} reported twice in round ${String(input.round)}`,
      );
    }
    roles.add(report.role);
  }
  for (const role of input.failedRoles ?? []) {
    if (roles.has(role)) {
      throw new TransitionError(
        "duplicate-role",
        `role ${role} both reported and failed in round ${String(input.round)}`,
      );
    }
  }
}

/**
 * EN: Ingests the reports of the next round: dedup, baseline states, regressions of FIXED fingerprints, suppression of
 *     REFUTED ones, convergence (new low/info findings from round 2 are advisory) and hard exclusions.
 * RU: Принимает отчеты следующего раунда: дедупликация, базовые состояния, регрессии FIXED-отпечатков, подавление
 *     REFUTED, сходимость (новые low/info с раунда 2 - справочные) и жесткие исключения.
 */
export function applyReports(
  ledger: Ledger,
  input: ApplyReportsInput,
): ApplyReportsResult {
  checkReports(ledger, input);
  const exclusions = compileExclusions(input.exclusions ?? []);
  const next = cloneLedger(ledger);
  const { round, now } = input;

  const roles: RoundEntry["roles"] = {};
  for (const report of input.reports) {
    roles[report.role] = "ok";
  }
  for (const role of input.failedRoles ?? []) {
    roles[role] = "failed";
  }
  const entry: RoundEntry = { round, roles };
  next.rounds.push(entry);

  const loadBearingBefore = new Set(
    next.findings
      .filter((f) => f.load_bearing && f.status === "OPEN")
      .map((f) => f.id),
  );
  const kept: { role: Role; finding: Report["findings"][number] }[] = [];
  for (const report of input.reports) {
    for (const finding of report.findings) {
      const rule = matchExclusion(
        exclusions,
        report.role,
        finding.category,
        finding.claim,
      );
      if (rule === undefined) {
        kept.push({ role: report.role, finding });
        continue;
      }
      const suppression = {
        fingerprint: fingerprintOf(finding),
        round,
        reason: `excluded:${rule.id}`,
      };
      if (
        !next.suppressed.some(
          (s) =>
            s.fingerprint === suppression.fingerprint &&
            s.round === round &&
            s.reason === suppression.reason,
        )
      ) {
        next.suppressed.push(suppression);
      }
    }
  }

  const candidates = dedupeFindings(kept);
  const previousEntries: BaselineEntry[] = next.findings
    .filter((finding) => finding.last_seen_round === round - 1)
    .map((finding) => ({
      fingerprint: finding.fingerprint,
      group: finding.group,
      severity: finding.report.severity,
    }));
  const { states } = baselineStates(
    previousEntries,
    candidates.map((c) => ({
      fingerprint: c.fingerprint,
      group: c.group,
      severity: c.severity,
    })),
  );

  const seen = new Set<string>();
  const added: string[] = [];
  const oscillations: string[] = [];
  for (const candidate of candidates) {
    const baseline = states.get(candidate.fingerprint) ?? "new";
    const active = latestOf(next.findings, candidate.fingerprint);
    if (active?.status === "OPEN") {
      active.reporters = [
        ...new Set([...active.reporters, ...candidate.reporters]),
      ].sort(compareReporters);
      active.last_seen_round = round;
      active.baseline_state = baseline;
      active.confidence = candidate.confidence;
      active.report = candidate.body;
      active.needs_decision =
        active.needs_decision || candidate.body.needs_decision;
      active.advisory =
        active.advisory || candidate.body.origin === "predates_change";
      appendHistory(active, now, round, "ingested");
      seen.add(active.id);
      continue;
    }
    if (active?.status === "REFUTED") {
      next.suppressed.push({
        fingerprint: candidate.fingerprint,
        round,
        reason: "refuted-earlier",
      });
      appendHistory(active, now, round, "suppressed", "refuted-earlier");
      continue;
    }
    if (active?.status === "ACCEPTED") {
      continue;
    }
    const regressionOf = active?.status === "FIXED" ? active.id : null;
    const regression = regressionOf !== null;
    const id = regression ? `${candidate.id}-r${String(round)}` : candidate.id;
    const convergenceLow =
      !regression && round >= 2 && !isAtLeast(candidate.severity, "medium");
    const record: LedgerFinding = {
      id,
      fingerprint: candidate.fingerprint,
      group: candidate.group,
      reporters: candidate.reporters,
      first_round: round,
      last_seen_round: round,
      baseline_state: baseline,
      status: "OPEN",
      verification: { status: "unverified", votes: [] },
      severity: candidate.severity,
      severity_reported: candidate.severity,
      confidence: candidate.confidence,
      load_bearing: false,
      needs_decision: candidate.body.needs_decision,
      advisory: candidate.body.origin === "predates_change" || convergenceLow,
      fix_attempts: 0,
      repro_tests: [],
      regression_of: regressionOf,
      resolution: null,
      report: candidate.body,
      history: [],
    };
    appendHistory(record, now, round, "ingested");
    if (regression) {
      appendHistory(
        record,
        now,
        round,
        "regression",
        `regression of ${regressionOf}`,
      );
      oscillations.push(id);
    }
    next.findings.push(record);
    added.push(id);
  }

  for (const report of input.reports) {
    for (const previous of report.previous) {
      const target = next.findings.find((f) => f.id === previous.id);
      if (
        previous.state === "still-present" &&
        target?.status === "OPEN" &&
        !seen.has(target.id)
      ) {
        target.last_seen_round = round;
        target.baseline_state = "unchanged";
        appendHistory(target, now, round, "ingested", "still-present");
        seen.add(target.id);
      }
    }
  }
  for (const finding of next.findings) {
    if (seen.has(finding.id) && loadBearingBefore.has(finding.id)) {
      finding.fix_attempts += 1;
    }
    if (
      !isTerminal(finding) &&
      !seen.has(finding.id) &&
      finding.first_round !== round
    ) {
      finding.baseline_state = "absent";
    }
  }
  if (oscillations.length > 0) {
    entry.oscillation = [...oscillations].sort();
  }
  next.findings.sort(byId);
  refreshLoadBearing(next);
  return {
    ledger: next,
    added: added.sort(),
    oscillations: [...oscillations].sort(),
  };
}

// ---------------------------------------------------------------------------
// EN: Other transitions.  RU: Остальные переходы.
// ---------------------------------------------------------------------------

/**
 * EN: OPEN -> FIXED by the gate: linked repro tests all pass in the last green report and the finding was not
 *     reported again by its reporter roles (which all ran successfully) in the latest round.
 * RU: OPEN -> FIXED гейтом: все связанные repro-тесты проходят в последнем зеленом отчете, а замечание не повторено
 *     ролями-источниками (все они успешно отработали) в последнем раунде.
 */
export function markFixed(
  ledger: Ledger,
  input: { passingTests: readonly string[]; now: string },
): { ledger: Ledger; fixed: string[] } {
  const round = lastRound(ledger);
  const entry = ledger.rounds.find((r) => r.round === round);
  if (entry === undefined) {
    return { ledger, fixed: [] };
  }
  const passing = new Set(input.passingTests);
  const next = cloneLedger(ledger);
  const fixed: string[] = [];
  for (const finding of next.findings) {
    const reporterRoles = finding.reporters.filter(
      (r): r is Role => r !== "gate",
    );
    const eligible =
      finding.status === "OPEN" &&
      finding.repro_tests.length > 0 &&
      finding.repro_tests.every((test) => passing.has(test)) &&
      finding.last_seen_round < round &&
      reporterRoles.every((role) => entry.roles[role] === "ok");
    if (!eligible) {
      continue;
    }
    finding.status = "FIXED";
    finding.resolution = {
      kind: "fixed",
      round,
      by: "gate",
      rationale: "",
      follow_up: "",
    };
    finding.load_bearing = false;
    appendHistory(finding, input.now, round, "fixed");
    fixed.push(finding.id);
  }
  if (fixed.length === 0) {
    return { ledger, fixed: [] };
  }
  return { ledger: next, fixed: fixed.sort() };
}

/**
 * EN: The repro test passed before the fix: not load-bearing, advisory, still OPEN, needs a human disposition.
 * RU: Repro-тест прошел до исправления: не несущее, справочное, остается OPEN, нужно решение человека.
 */
export function markNotReproduced(
  ledger: Ledger,
  input: { findings: readonly string[]; now: string },
): Ledger {
  const next = cloneLedger(ledger);
  const round = lastRound(next);
  for (const id of input.findings) {
    const finding = requireOpen(next, id);
    finding.verification.status = "not-reproduced";
    finding.advisory = true;
    appendHistory(finding, input.now, round, "voted", "not-reproduced");
  }
  refreshLoadBearing(next);
  return next;
}

/**
 * EN: Links repro tests (sorted, unique) to an OPEN finding.
 * RU: Связывает repro-тесты (отсортированные, без повторов) с OPEN-замечанием.
 */
export function linkTests(
  ledger: Ledger,
  input: { finding: string; tests: readonly string[]; now: string },
): Ledger {
  const next = cloneLedger(ledger);
  const finding = requireOpen(next, input.finding);
  const merged = [...new Set([...finding.repro_tests, ...input.tests])].sort();
  if (merged.length !== finding.repro_tests.length) {
    finding.repro_tests = merged;
    appendHistory(
      finding,
      input.now,
      lastRound(next),
      "linked-test",
      input.tests.join(", "),
    );
  }
  refreshLoadBearing(next);
  return next;
}

/**
 * EN: OPEN -> ACCEPTED by a human (kind `accepted` or `deferred`); rationale and approver are mandatory and a critical
 *     finding needs `forceCritical`.
 * RU: OPEN -> ACCEPTED человеком (вид `accepted` или `deferred`); обоснование и утверждающий обязательны, для
 *     critical нужен `forceCritical`.
 */
export function accept(
  ledger: Ledger,
  input: {
    finding: string;
    kind: "accepted" | "deferred";
    rationale: string;
    approvedBy: string;
    followUp?: string;
    forceCritical?: boolean;
    now: string;
    // EN: Decision keys of the resolution (`decided_by`, `level`, `rule`, story decision-record).
    // RU: Ключи решения резолюции (`decided_by`, `level`, `rule`, история decision-record).
    decision?: DecisionFields;
  },
): Ledger {
  const next = cloneLedger(ledger);
  const finding = requireOpen(next, input.finding);
  const rationale = input.rationale.trim();
  const approver = input.approvedBy.trim();
  if (rationale === "") {
    throw new TransitionError(
      "missing-rationale",
      "accepting a finding requires a rationale",
    );
  }
  if (approver === "") {
    throw new TransitionError(
      "missing-approver",
      "accepting a finding requires an approver",
    );
  }
  if (finding.severity === "critical" && input.forceCritical !== true) {
    throw new TransitionError(
      "force-critical-required",
      `finding ${finding.id} is critical; accepting it requires force_critical`,
    );
  }
  const round = lastRound(next);
  finding.status = "ACCEPTED";
  finding.resolution = {
    kind: input.kind,
    round,
    by: approver,
    rationale,
    follow_up: input.followUp?.trim() ?? "",
    ...(input.decision === undefined
      ? {}
      : {
          decided_by: input.decision.decided_by,
          level: input.decision.level,
          rule: input.decision.rule,
        }),
  };
  finding.load_bearing = false;
  appendHistory(finding, input.now, round, "accepted", input.kind);
  return next;
}

/**
 * EN: Records the decision of `aidlc-gate decide` on its round together with the open load-bearing count.
 * RU: Записывает решение `aidlc-gate decide` в раунд вместе с числом открытых несущих замечаний.
 */
export function recordDecision(
  ledger: Ledger,
  input: { round: number; decision: Decision; reasons: readonly string[] },
): Ledger {
  const next = cloneLedger(ledger);
  const entry = next.rounds.find((r) => r.round === input.round);
  if (entry === undefined) {
    throw new TransitionError(
      "unknown-round",
      `round ${String(input.round)} is not in the ledger`,
    );
  }
  entry.decision = input.decision;
  entry.reasons = [...input.reasons];
  entry.load_bearing_open = loadBearingSet(next).length;
  return next;
}
