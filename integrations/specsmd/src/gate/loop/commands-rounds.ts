// EN: Handlers of expect, ingest, triage-plan and tally: one verification round (design 4.7, 6.4).
// RU: Обработчики expect, ingest, triage-plan и tally: один раунд проверки (дизайн 4.7, 6.4).
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { InvalidInputError } from "../ledger/errors.js";
import { loadOrCreateLedger, writeLedger } from "../ledger/ledger-file.js";
import { fingerprintOf } from "../ledger/fingerprint.js";
import {
  applyReports,
  lastRound,
  markFixed,
  type ExclusionRule,
} from "../ledger/ledger.js";
import { readVerdicts, tally, triagePlan } from "../ledger/triage.js";
import {
  LENSES,
  type Ledger,
  type Lens,
  type Report,
  type Role,
} from "../ledger/types.js";
import { parseJsonText, validateReport } from "../ledger/validate.js";
import { ConfigError } from "../tests/config.js";
import {
  customVerifiersOf,
  registeredRoles,
  selectedRolesOf,
} from "../verifiers/registry.js";
import { extractTraceability } from "../tests/traceability.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import {
  loadState,
  locked,
  nowOf,
  openContext,
  repoPath,
  reply,
  requirePhase,
  requireRound,
  saveState,
  type Clock,
  type GateContext,
} from "./context.js";
import { roleReportPath, roundDir } from "./paths.js";
import { moveTo } from "./state.js";
import {
  type LoopState,
  type OutputRole,
  type PendingOutput,
} from "./types.js";

function verdictPath(
  ctx: GateContext,
  round: number,
  finding: string,
  lens: Lens,
): string {
  return join(roundDir(ctx.paths, round), "triage", `${finding}.${lens}.json`);
}

export async function runExpect(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const round = requireRound(cmd);
  const role: OutputRole = cmd.requireString("role");
  const runId = cmd.requireString("agent-id");
  if (
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(runId) ||
    runId === "__proto__"
  ) {
    throw new UsageError(
      "--agent-id must be a token of letters, digits, '.', '_' and '-' that starts with a letter or digit",
    );
  }
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    if (role !== "refuter" && !selectedRolesOf(state.config).includes(role)) {
      throw new UsageError(
        `role "${role}" is not selected for bolt ${ctx.bolt} (selected: ${selectedRolesOf(state.config).join(", ")}) or is not a verifier role`,
      );
    }
    requirePhase(
      state,
      [role === "refuter" ? "triaging" : "verifying"],
      `expect ${role}`,
    );
    if (round !== state.round) {
      throw new UsageError(
        `round ${String(round)} is not the current round ${String(state.round)}`,
      );
    }
    let pending: PendingOutput;
    if (role === "refuter") {
      const finding = cmd.getString("finding");
      const lens = cmd.getString("lens") as Lens | undefined;
      if (finding === undefined || lens === undefined) {
        throw new UsageError(
          "expect --role refuter needs --finding and --lens",
        );
      }
      if (!LENSES.includes(lens)) {
        throw new UsageError(`unknown lens "${lens}"`);
      }
      const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
      if (
        !ledger.findings.some(
          (item) => item.id === finding && item.status === "OPEN",
        )
      ) {
        throw new UsageError(
          `finding ${finding} is not an OPEN finding of the ledger`,
        );
      }
      pending = {
        role,
        round,
        output: repoPath(ctx, verdictPath(ctx, round, finding, lens)),
        finding,
        lens,
        hook_blocks: 0,
        status: "pending",
      };
    } else {
      pending = {
        role,
        round,
        output: repoPath(ctx, roleReportPath(ctx.paths, round, role)),
        hook_blocks: 0,
        status: "pending",
      };
    }
    const next: LoopState = {
      ...state,
      updated: nowOf(ctx),
      pending_outputs: { ...state.pending_outputs, [runId]: pending },
    };
    await saveState(ctx, next);
    return reply(ctx, next, "expect", {
      artifacts: [repoPath(ctx, ctx.paths.statePath)],
      result: { agent_id: runId, role, output: pending.output },
      lines: [`${role} writes ${pending.output}`],
    });
  });
}

function exclusionsOf(state: LoopState): ExclusionRule[] {
  return state.config.exclusions.map((rule) => {
    if (
      rule.role !== undefined &&
      !registeredRoles(customVerifiersOf(state.config)).includes(rule.role)
    ) {
      throw new ConfigError(
        `exclusion ${rule.id}: unknown role "${rule.role}"`,
      );
    }
    return {
      id: rule.id,
      ...(rule.role === undefined ? {} : { role: rule.role }),
      ...(rule.category === undefined ? {} : { category: rule.category }),
      ...(rule.claim === undefined ? {} : { claim: rule.claim }),
    };
  });
}

function criteriaOf(ctx: GateContext): string[] {
  try {
    return Object.keys(
      extractTraceability(readFileSync(ctx.paths.testPlanPath, "utf8"))
        .criteria,
    ).sort();
  } catch (cause) {
    throw new InvalidInputError(
      `test plan ${repoPath(ctx, ctx.paths.testPlanPath)} cannot be read: ${cause instanceof Error ? cause.message : String(cause)}`,
      [repoPath(ctx, ctx.paths.testPlanPath)],
      { cause },
    );
  }
}

// EN: Differences between the round already recorded in the ledger and the reports now on disk; empty when the ledger
// EN: holds exactly this round (a retry after the state write was lost).
// RU: Расхождения между раундом, уже записанным в журнале, и отчетами на диске; пусто, если журнал содержит именно
// RU: этот раунд (повтор после потери записи состояния).
function recordedRoundDifferences(
  ledger: Ledger,
  round: number,
  reports: readonly Report[],
  failedRoles: readonly Role[],
): string[] {
  const entry = ledger.rounds.find((item) => item.round === round);
  const differences: string[] = [];
  const expected: Record<string, string> = {};
  for (const report of reports) {
    expected[report.role] = "ok";
  }
  for (const role of failedRoles) {
    expected[role] = "failed";
  }
  const recorded = JSON.stringify(
    Object.entries(entry?.roles ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  if (
    recorded !==
    JSON.stringify(
      Object.entries(expected).sort(([a], [b]) => (a < b ? -1 : 1)),
    )
  ) {
    differences.push(
      `roles recorded ${recorded}, roles now ${JSON.stringify(expected)}`,
    );
  }
  const known = new Set([
    ...ledger.findings.map((finding) => finding.fingerprint),
    ...ledger.suppressed.map((item) => item.fingerprint),
  ]);
  for (const report of reports) {
    for (const finding of report.findings) {
      if (!known.has(fingerprintOf(finding))) {
        differences.push(
          `a ${report.role} finding at ${finding.location.file}:${String(finding.location.line_start)} is not in the ledger`,
        );
      }
    }
  }
  return differences;
}

interface RoleRead {
  report: Report | null;
  problem: string | null;
}

async function readRole(
  ctx: GateContext,
  state: LoopState,
  round: number,
  role: Role,
  criteria: readonly string[],
): Promise<RoleRead> {
  const ref = repoPath(ctx, roleReportPath(ctx.paths, round, role));
  let text: string;
  try {
    text = await readFile(roleReportPath(ctx.paths, round, role), "utf8");
  } catch {
    return { report: null, problem: `${ref}: file is missing` };
  }
  let raw: unknown;
  try {
    raw = parseJsonText(text, ref);
  } catch (error) {
    return {
      report: null,
      problem: error instanceof Error ? error.message : String(error),
    };
  }
  const result = validateReport(raw, {
    bolt: ctx.bolt,
    round,
    criteria,
    readFile: (path) => {
      try {
        return readFileSync(join(ctx.root, path), "utf8");
      } catch {
        return undefined;
      }
    },
  });
  if (!result.ok) {
    const issues = result.issues
      .slice(0, 3)
      .map((issue) => `${issue.path || "/"} ${issue.message}`)
      .join("; ");
    return { report: null, problem: `${ref}: ${issues}` };
  }
  const report = result.value;
  if (report.base_commit !== state.base_commit) {
    return {
      report: null,
      problem: `${ref}: base_commit ${report.base_commit} is not ${state.base_commit}`,
    };
  }
  const expected = state.last_green?.reviewed_tree ?? null;
  if (expected !== null && report.reviewed_tree !== expected) {
    return {
      report: null,
      problem: `${ref}: reviewed_tree ${report.reviewed_tree} is not the tree of the last green gate ${expected}`,
    };
  }
  return { report, problem: null };
}

export async function runIngest(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const round = requireRound(cmd);
  const named = cmd.getStrings("failed-role");
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(state, ["verifying"], "ingest");
    if (round !== state.round) {
      throw new UsageError(
        `round ${String(round)} is not the current round ${String(state.round)}`,
      );
    }
    const criteria = criteriaOf(ctx);
    const markedFailed = new Set<string>(named);
    for (const item of Object.values(state.pending_outputs)) {
      if (item.round === round && item.status === "failed") {
        markedFailed.add(item.role);
      }
    }
    const reports: Report[] = [];
    const failedRoles: Role[] = [];
    const problems: string[] = [];
    const refs: string[] = [];
    const selected = selectedRolesOf(state.config);
    for (const role of markedFailed) {
      if (!selected.includes(role)) {
        throw new UsageError(
          `--failed-role ${role} is not a selected role of bolt ${ctx.bolt} (selected: ${selected.join(", ")})`,
        );
      }
    }
    for (const role of selected) {
      const read = await readRole(ctx, state, round, role, criteria);
      if (read.report !== null) {
        reports.push(read.report);
      } else if (markedFailed.has(role)) {
        failedRoles.push(role);
      } else if (read.problem !== null) {
        problems.push(read.problem);
        refs.push(repoPath(ctx, roleReportPath(ctx.paths, round, role)));
      }
    }
    if (problems.length > 0) {
      throw new InvalidInputError(
        `verifier output is missing or invalid: ${problems.join("; ")}`,
        refs,
      );
    }
    const now = nowOf(ctx);
    const before = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
    // EN: A previous run wrote the ledger and died before the state: the retry takes the ledger as it is when it holds
    // EN: exactly these reports, instead of failing the round-order check of the library.
    // RU: Предыдущий запуск записал журнал и упал до записи состояния: повтор берет журнал как есть, если в нем именно
    // RU: эти отчеты, вместо отказа проверки порядка раундов библиотеки.
    const recorded = lastRound(before) === round;
    if (recorded) {
      const differences = recordedRoundDifferences(
        before,
        round,
        reports,
        failedRoles,
      );
      if (differences.length > 0) {
        throw new InvalidInputError(
          `the ledger already holds round ${String(round)} with different reports: ${differences.join("; ")}`,
          [repoPath(ctx, ctx.paths.ledgerPath)],
        );
      }
    }
    const applied = recorded
      ? {
          ledger: before,
          added: before.findings
            .filter((finding) => finding.first_round === round)
            .map((finding) => finding.id)
            .sort(),
          oscillations:
            before.rounds.find((item) => item.round === round)?.oscillation ??
            [],
        }
      : applyReports(before, {
          round,
          reports,
          failedRoles,
          exclusions: exclusionsOf(state),
          now,
        });
    let ledger = applied.ledger;
    let fixed: string[] = [];
    if (
      !recorded &&
      state.last_green?.ok === true &&
      state.last_green.round === round - 1
    ) {
      const passingTests = ledger.findings
        .filter((finding) => finding.status === "OPEN")
        .flatMap((finding) => finding.repro_tests);
      const settled = markFixed(ledger, { passingTests, now });
      ledger = settled.ledger;
      fixed = settled.fixed;
    }
    if (!recorded) {
      await writeLedger(ctx.paths.ledgerPath, ledger);
    }
    const pending = Object.fromEntries(
      Object.entries(state.pending_outputs).filter(
        ([, item]) => !(item.round === round && item.role !== "refuter"),
      ),
    );
    const next = moveTo(
      { ...state, pending_outputs: pending },
      "triaging",
      now,
      "ingest",
      `round ${String(round)}`,
    );
    await saveState(ctx, next);
    return reply(ctx, next, "ingest", {
      exitCode:
        applied.oscillations.length > 0 ? GATE_EXIT.ESCALATE : GATE_EXIT.PASS,
      next: `aidlc-gate triage-plan --bolt ${ctx.bolt} --json`,
      artifacts: [
        repoPath(ctx, ctx.paths.ledgerPath),
        repoPath(ctx, ctx.paths.statePath),
      ],
      result: {
        added: applied.added,
        oscillations: applied.oscillations,
        fixed,
        failed_roles: failedRoles,
      },
      lines: [
        `findings added: ${String(applied.added.length)}; fixed: ${String(fixed.length)}`,
        ...(applied.oscillations.length > 0
          ? [`oscillation: ${applied.oscillations.join(", ")}`]
          : []),
      ],
    });
  });
}

export async function runTriagePlan(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const state = await loadState(ctx);
  requirePhase(state, ["triaging"], "triage-plan");
  const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
  const plan = triagePlan(ledger, {
    securityHighVotes: state.config.loop.refuter_votes.security_high,
  }).map((item) => ({
    ...item,
    path: repoPath(ctx, join(ctx.paths.verificationDir, item.output)),
  }));
  return reply(ctx, state, "triage-plan", {
    result: {
      plan,
      max_parallel_refuters: state.config.loop.max_parallel_refuters,
    },
    lines: plan.map((item) => `${item.finding} ${item.lens} -> ${item.path}`),
  });
}

export async function runTally(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const round = requireRound(cmd);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(state, ["triaging"], "tally");
    if (round !== state.round) {
      throw new UsageError(
        `round ${String(round)} is not the current round ${String(state.round)}`,
      );
    }
    const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
    const plan = triagePlan(ledger, {
      securityHighVotes: state.config.loop.refuter_votes.security_high,
    });
    const verdicts = await readVerdicts(ctx.paths.verificationDir, plan, {
      bolt: ctx.bolt,
      round,
    });
    const now = nowOf(ctx);
    const tallied = tally(ledger, plan, verdicts, { now });
    await writeLedger(ctx.paths.ledgerPath, tallied.ledger);
    const pending = Object.fromEntries(
      Object.entries(state.pending_outputs).filter(
        ([, item]) => item.role !== "refuter",
      ),
    );
    const next = moveTo(
      { ...state, pending_outputs: pending },
      "deciding",
      now,
      "tally",
      `round ${String(round)}`,
    );
    await saveState(ctx, next);
    return reply(ctx, next, "tally", {
      artifacts: [
        repoPath(ctx, ctx.paths.ledgerPath),
        repoPath(ctx, ctx.paths.statePath),
      ],
      result: { results: tallied.results },
      lines: tallied.results.map((item) => `${item.finding}: ${item.outcome}`),
    });
  });
}
