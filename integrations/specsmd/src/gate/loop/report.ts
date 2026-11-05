// EN: Aggregate for the verification report (`aidlc-gate report --json`, design 4.9 step 2).
// RU: Сводка для отчета о проверке (`aidlc-gate report --json`, дизайн 4.9, шаг 2).
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { UNKNOWN_LEVEL, type RecordedLevel } from "../../autonomy/decisions.js";
import {
  DECISION_KINDS,
  HUMAN_RULE,
  type Decider,
  type DecisionKind,
} from "../../autonomy/rules.js";
import { loadOrCreateLedger } from "../ledger/ledger-file.js";
import { loadBearingSet } from "../ledger/ledger.js";
import {
  SEVERITIES,
  STATUSES,
  isAtLeast,
  type Ledger,
  type LedgerFinding,
  type RoundEntry,
} from "../ledger/types.js";
import { validateGateReport } from "../tests/gate-report.js";
import { readLock } from "../tests/lock.js";
import { extractTraceability } from "../tests/traceability.js";
import type { GateReport, LockAmendment, TestLock } from "../tests/types.js";
import { readConflicts } from "./conflicts.js";
import type { BoltPaths } from "./paths.js";
import {
  extraRoundsUsed,
  limitsOf,
  readLoopState,
  StateInvalidError,
} from "./state.js";
import {
  CHECKPOINT_NAMES,
  type Approval,
  type BudgetChange,
  type ConflictsFile,
  type DecisionMark,
  type FixSelection,
  type HistoryEntry,
  type LoopState,
} from "./types.js";

export interface ReportInput {
  state: LoopState;
  ledger: Ledger;
  conflicts: ConflictsFile;
  lock: TestLock | null;
  gates: GateReport[];
  manual: { ref: string; reason: string }[];
}

export interface ReportDocument {
  bolt: string;
  phase: string;
  round: number;
  base_commit: string;
  extra_rounds_used: number;
  limits: ReturnType<typeof limitsOf>;
  budget_history: BudgetChange[];
  selected_for_fix: FixSelection[];
  checkpoints: Record<"plan" | "tests" | "report", Approval | null>;
  rounds: {
    round: number;
    roles: RoundEntry["roles"];
    decision?: string;
    reasons?: string[];
    load_bearing_open?: number;
    oscillation?: string[];
  }[];
  gates: {
    gate: string;
    round: number;
    attempt: number;
    ok: boolean;
    exit_code: number;
    mode: string | null;
    reviewed_tree: string | null;
    lock_epoch: number | null;
    failing_tests: string[];
    changed_line_coverage: number | null;
  }[];
  gate_advisory: {
    category: string;
    file: string;
    line: number;
    mutator: string;
    round: number;
  }[];
  findings: {
    total: number;
    by_status: Record<string, number>;
    by_severity: Record<string, number>;
    open_load_bearing: string[];
    needs_decision: string[];
    needs_disposition: string[];
  };
  lock: {
    epoch: number;
    files: number;
    amendments: LockAmendment[];
  } | null;
  conflicts: {
    id: string;
    test: string;
    ref: string;
    status: string;
    resolution: string | null;
  }[];
  escalations: { at: string; detail: string }[];
  residual_risks: {
    id: string;
    status: string;
    severity: string;
    kind: string;
    title: string;
    location: string;
  }[];
  manual_criteria: { ref: string; reason: string }[];
  // EN: Every recorded human decision of the bolt (story decision-record AC-7), ordered by time.
  // RU: Все записанные решения болта, требующие решения человека (история decision-record AC-7), по времени.
  decisions: ReportDecision[];
  // EN: Number of coordinator decisions per kind; kinds without one are omitted.
  // RU: Число решений координатора по видам; виды без решений опускаются.
  coordinator_decisions: Partial<Record<DecisionKind, number>>;
}

// EN: One decision of the report. `approver` is `null` when an old record does not name it.
// RU: Одно решение отчета. `approver` равен `null`, если старая запись его не называет.
export interface ReportDecision {
  kind: DecisionKind;
  command: string;
  decided_by: Decider;
  level: RecordedLevel;
  rule: string;
  approver: string | null;
  at: string;
}

const GATE_ORDER = ["red", "green"];

/**
 * EN: Decision keys of a record; a record written before the change reads as `human`, `unknown`, `human`.
 * RU: Ключи решения записи; запись, сделанная до изменения, читается как `human`, `unknown`, `human`.
 */
export function decisionMarkOf(record: DecisionMark): Required<DecisionMark> {
  return {
    decided_by: record.decided_by ?? "human",
    level: record.level ?? UNKNOWN_LEVEL,
    rule: record.rule ?? HUMAN_RULE,
  };
}

function decisionOf(
  record: DecisionMark,
  input: {
    kind: DecisionKind;
    command: string;
    approver: string | null;
    at: string;
  },
): ReportDecision {
  const mark = decisionMarkOf(record);
  // EN: A coordinator decision declared procedural is counted under its rule kind.
  // RU: Решение координатора, объявленное процедурным, учитывается по виду своего правила.
  const kind =
    mark.decided_by === "coordinator" &&
    mark.rule === `${mark.level}.procedural`
      ? "procedural"
      : input.kind;
  return {
    kind,
    command: input.command,
    decided_by: mark.decided_by,
    level: mark.level,
    rule: mark.rule,
    approver: input.approver,
    at: input.at,
  };
}

const REJECTED = /^(\S+) rejected by (.*?): /s;
const FIX_PASS = / approved by (.*)$/s;
const EXTRA_ROUND = /^extra round \d+ granted by (.*)$/s;
const RESUMED = /^approved by (.*)$/s;
const UPSTREAM = /^upstream epoch (\d+) from /;

// EN: Decision of a history entry (`checkpoint-rejected`, `resume`, `fix-pass`, upstream `lock`); `null` for other
// EN: events. The approver is read from the detail text, or from the upstream amendment of the test lock.
// RU: Решение записи истории (`checkpoint-rejected`, `resume`, `fix-pass`, `lock` от upstream); `null` для прочих событий.
// RU: Утверждающий читается из текста detail или из upstream-поправки блокировки тестов.
function historyDecision(
  entry: HistoryEntry,
  lock: TestLock | null,
): ReportDecision | null {
  const detail = entry.detail ?? "";
  const at = entry.at;
  if (entry.event === "checkpoint-rejected") {
    const found = REJECTED.exec(detail);
    return decisionOf(entry, {
      kind: "checkpoint",
      command:
        found?.[1] === undefined
          ? "checkpoint --reject"
          : `checkpoint ${found[1]} --reject`,
      approver: found?.[2] ?? null,
      at,
    });
  }
  if (entry.event === "resume") {
    const extra = EXTRA_ROUND.exec(detail);
    return decisionOf(entry, {
      kind: "disposition",
      command: extra === null ? "resume" : "resume --extra-round",
      approver: extra?.[1] ?? RESUMED.exec(detail)?.[1] ?? null,
      at,
    });
  }
  if (entry.event === "fix-pass") {
    return decisionOf(entry, {
      kind: "disposition",
      command: "fix-pass",
      approver: FIX_PASS.exec(detail)?.[1] ?? null,
      at,
    });
  }
  const upstream = entry.event === "lock" ? UPSTREAM.exec(detail) : null;
  if (upstream !== null) {
    const epoch = Number(upstream[1]);
    const amendment = lock?.amendments.find(
      (item) => item.kind === "upstream" && item.epoch === epoch,
    );
    return decisionOf(entry, {
      kind: "checkpoint",
      command: "lock --upstream",
      approver: amendment?.approved_by ?? null,
      at,
    });
  }
  return null;
}

/**
 * EN: Decisions recorded in the state, the ledger and the conflicts file: checkpoint approvals and rejections, resume,
 * EN: abort, budget raises, finding acceptances, conflict resolutions and upstream locks. The abort that follows a
 * EN: `spec-wrong` resolution is part of that decision and is not listed again.
 * RU: Решения, записанные в состоянии, журнале и файле конфликтов: утверждения и отклонения контрольных точек, resume,
 * RU: abort, увеличения бюджета, принятия замечаний, резолюции конфликтов и upstream-блокировки. Остановка после
 * RU: резолюции `spec-wrong` входит в это решение и повторно не перечисляется.
 */
export function collectDecisions(input: ReportInput): ReportDecision[] {
  const { state, ledger, conflicts, lock } = input;
  const decisions: ReportDecision[] = [];
  for (const name of CHECKPOINT_NAMES) {
    const approval = state.checkpoints[name];
    if (approval !== undefined) {
      decisions.push(
        decisionOf(approval, {
          kind: "checkpoint",
          command: `checkpoint ${name}`,
          approver: approval.approved_by,
          at: approval.at,
        }),
      );
    }
  }
  for (const entry of state.history) {
    const decision = historyDecision(entry, lock);
    if (decision !== null) {
      decisions.push(decision);
    }
  }
  const { abort } = state;
  const abortFollowsConflict =
    abort !== null &&
    conflicts.conflicts.some(
      (record) =>
        record.resolution?.as === "spec-wrong" &&
        abort.reason.startsWith(`spec-wrong: conflict ${record.id} `),
    );
  if (abort !== null && !abortFollowsConflict) {
    decisions.push(
      decisionOf(abort, {
        kind: "abort",
        command: "abort",
        approver: abort.approved_by,
        at: abort.at,
      }),
    );
  }
  for (const change of state.budget_history ?? []) {
    decisions.push(
      decisionOf(change, {
        kind: "disposition",
        command: "budget",
        approver: change.approved_by,
        at: change.at,
      }),
    );
  }
  for (const finding of ledger.findings) {
    const { resolution } = finding;
    if (
      resolution === null ||
      (resolution.kind !== "accepted" && resolution.kind !== "deferred")
    ) {
      continue;
    }
    const accepted = finding.history.filter(
      (item) => item.event === "accepted",
    );
    decisions.push(
      decisionOf(resolution, {
        kind: "disposition",
        command: "finding accept",
        approver: resolution.by,
        at: accepted.at(-1)?.at ?? "",
      }),
    );
  }
  for (const record of conflicts.conflicts) {
    const { resolution } = record;
    if (resolution === null) {
      continue;
    }
    decisions.push(
      decisionOf(resolution, {
        kind: resolution.as === "spec-wrong" ? "spec-wrong" : "disposition",
        command: `conflict resolve ${resolution.as}`,
        approver: resolution.approved_by,
        at: resolution.at,
      }),
    );
  }
  return decisions
    .map((decision, index) => ({ decision, index }))
    .sort(
      (a, b) =>
        (a.decision.at < b.decision.at
          ? -1
          : a.decision.at > b.decision.at
            ? 1
            : 0) || a.index - b.index,
    )
    .map((item) => item.decision);
}

/**
 * EN: Number of coordinator decisions per kind, in the order of `DECISION_KINDS`; kinds with zero are omitted.
 * RU: Число решений координатора по видам в порядке `DECISION_KINDS`; виды с нулем опускаются.
 */
export function countCoordinatorDecisions(
  decisions: readonly ReportDecision[],
): Partial<Record<DecisionKind, number>> {
  const counts: Partial<Record<DecisionKind, number>> = {};
  for (const kind of DECISION_KINDS) {
    const count = decisions.filter(
      (decision) =>
        decision.decided_by === "coordinator" && decision.kind === kind,
    ).length;
    if (count > 0) {
      counts[kind] = count;
    }
  }
  return counts;
}

function riskKind(finding: LedgerFinding): string | null {
  if (finding.status === "ACCEPTED") {
    return finding.resolution?.kind ?? "accepted";
  }
  if (finding.status !== "OPEN") {
    return null;
  }
  if (
    finding.report.origin === "predates_change" ||
    finding.verification.status === "predates"
  ) {
    return "pre-existing";
  }
  return finding.verification.status === "not-reproduced"
    ? "not-reproduced"
    : "open";
}

export function buildReportDocument(input: ReportInput): ReportDocument {
  const { state, ledger } = input;
  const open = ledger.findings.filter((f) => f.status === "OPEN");
  const loadBearing = new Set(loadBearingSet(ledger).map((f) => f.id));
  const decisions = collectDecisions(input);
  const gates = [...input.gates].sort(
    (a, b) =>
      a.round - b.round ||
      GATE_ORDER.indexOf(a.gate) - GATE_ORDER.indexOf(b.gate) ||
      a.attempt - b.attempt,
  );
  return {
    bolt: state.bolt,
    phase: state.phase,
    round: state.round,
    base_commit: state.base_commit,
    extra_rounds_used: extraRoundsUsed(state),
    limits: limitsOf(state),
    budget_history: state.budget_history ?? [],
    selected_for_fix: state.selected_for_fix ?? [],
    checkpoints: {
      plan: state.checkpoints.plan ?? null,
      tests: state.checkpoints.tests ?? null,
      report: state.checkpoints.report ?? null,
    },
    rounds: ledger.rounds.map((entry) => ({
      round: entry.round,
      roles: entry.roles,
      ...(entry.decision === undefined ? {} : { decision: entry.decision }),
      ...(entry.reasons === undefined ? {} : { reasons: entry.reasons }),
      ...(entry.load_bearing_open === undefined
        ? {}
        : { load_bearing_open: entry.load_bearing_open }),
      ...(entry.oscillation === undefined
        ? {}
        : { oscillation: entry.oscillation }),
    })),
    gates: gates.map((gate) => ({
      gate: gate.gate,
      round: gate.round,
      attempt: gate.attempt,
      ok: gate.ok,
      exit_code: gate.exit_code,
      mode: gate.mode ?? null,
      reviewed_tree: gate.reviewed_tree,
      lock_epoch: gate.lock_epoch ?? null,
      failing_tests: [...(gate.failing_tests ?? [])],
      changed_line_coverage: gate.coverage?.changed_line.ratio ?? null,
    })),
    gate_advisory: gates.flatMap((gate) =>
      (gate.advisory_findings ?? []).map((item) => ({
        category: item.category,
        file: item.file,
        line: item.line,
        mutator: item.mutator,
        round: gate.round,
      })),
    ),
    findings: {
      total: ledger.findings.length,
      by_status: Object.fromEntries(
        STATUSES.map((status) => [
          status,
          ledger.findings.filter((f) => f.status === status).length,
        ]),
      ),
      by_severity: Object.fromEntries(
        SEVERITIES.map((severity) => [
          severity,
          ledger.findings.filter((f) => f.severity === severity).length,
        ]),
      ),
      open_load_bearing: [...loadBearing].sort(),
      needs_decision: open
        .filter((f) => f.needs_decision)
        .map((f) => f.id)
        .sort(),
      needs_disposition: open
        .filter(
          (f) =>
            f.report.origin === "introduced" &&
            f.verification.status !== "predates" &&
            !f.needs_decision &&
            !loadBearing.has(f.id) &&
            (isAtLeast(f.severity, "medium") ||
              f.verification.status === "not-reproduced"),
        )
        .map((f) => f.id)
        .sort(),
    },
    lock:
      input.lock === null
        ? null
        : {
            epoch: input.lock.epoch,
            files: Object.keys(input.lock.files).length,
            amendments: [...input.lock.amendments],
          },
    conflicts: input.conflicts.conflicts.map((c) => ({
      id: c.id,
      test: c.test,
      ref: c.ref,
      status: c.status,
      resolution: c.resolution?.as ?? null,
    })),
    escalations: state.history
      .filter((entry) => entry.to === "awaiting-human")
      .map((entry) => ({ at: entry.at, detail: entry.detail ?? "" })),
    residual_risks: ledger.findings.flatMap((finding) => {
      const kind = riskKind(finding);
      return kind === null
        ? []
        : [
            {
              id: finding.id,
              status: finding.status,
              severity: finding.severity,
              kind,
              title: finding.report.title,
              location: `${finding.report.location.file}:${String(finding.report.location.line_start)}`,
            },
          ];
    }),
    manual_criteria: input.manual.map((item) => ({ ...item })),
    decisions,
    coordinator_decisions: countCoordinatorDecisions(decisions),
  };
}

async function readGates(paths: BoltPaths): Promise<GateReport[]> {
  if (!existsSync(paths.gatesDir)) {
    return [];
  }
  const reports: GateReport[] = [];
  for (const name of (await readdir(paths.gatesDir)).sort()) {
    if (!/^(?:red|green)-\d+-\d+\.json$/.test(name)) {
      continue;
    }
    let value: unknown;
    try {
      value = JSON.parse(await readFile(join(paths.gatesDir, name), "utf8"));
    } catch (cause) {
      throw new StateInvalidError(`gate report ${name} is not valid JSON`, {
        cause,
      });
    }
    const issues = validateGateReport(value);
    if (issues.length > 0) {
      throw new StateInvalidError(
        `gate report ${name} violates its schema: ${issues.slice(0, 3).join("; ")}`,
      );
    }
    reports.push(value as GateReport);
  }
  return reports;
}

async function readManual(
  paths: BoltPaths,
): Promise<{ ref: string; reason: string }[]> {
  if (!existsSync(paths.testPlanPath)) {
    return [];
  }
  try {
    const traceability = extractTraceability(
      await readFile(paths.testPlanPath, "utf8"),
    );
    return Object.entries(traceability.criteria)
      .flatMap(([ref, entry]) =>
        entry.manual === undefined ? [] : [{ ref, reason: entry.manual }],
      )
      .sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
  } catch {
    return [];
  }
}

export async function gatherReportInput(
  paths: BoltPaths,
): Promise<ReportInput> {
  const state = await readLoopState(paths.statePath);
  let lock: TestLock | null = null;
  if (existsSync(paths.lockPath)) {
    lock = await readLock(paths.lockPath);
  }
  return {
    state,
    ledger: await loadOrCreateLedger(paths.ledgerPath, paths.bolt),
    conflicts: await readConflicts(paths.conflictsPath, paths.bolt),
    lock,
    gates: await readGates(paths),
    manual: await readManual(paths),
  };
}
