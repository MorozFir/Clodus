// EN: Aggregate for the verification report (`aidlc-gate report --json`, design 4.9 step 2).
// RU: Сводка для отчета о проверке (`aidlc-gate report --json`, дизайн 4.9, шаг 2).
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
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
import { limitsOf, readLoopState, StateInvalidError } from "./state.js";
import type {
  Approval,
  BudgetChange,
  ConflictsFile,
  FixSelection,
  LoopState,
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
}

const GATE_ORDER = ["red", "green"];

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
    extra_rounds_used: state.extra_rounds_used,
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
