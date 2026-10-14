// EN: Handlers of decide, escalate, resume, finding accept and abort (design 4.8, 4.9).
// RU: Обработчики decide, escalate, resume, finding accept и abort (дизайн 4.8, 4.9).
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { readFrontmatter, writeFrontmatter } from "../../shared/frontmatter.js";
import { loadOrCreateLedger, writeLedger } from "../ledger/ledger-file.js";
import { accept, recordDecision } from "../ledger/ledger.js";
import { openConflicts, readConflicts } from "./conflicts.js";
import {
  buildDecideInput,
  decideTermination,
  notWorkReason,
} from "./decide.js";
import {
  escalated,
  loadState,
  locked,
  nonBlank,
  nowOf,
  openContext,
  repoPath,
  reply,
  requirePhase,
  saveState,
  type Clock,
  type GateContext,
} from "./context.js";
import { logEvent, moveTo } from "./state.js";
import {
  FINAL_PHASES,
  PHASES,
  type FixSelection,
  type LoopState,
  type Phase,
} from "./types.js";

export async function runDecide(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(state, ["deciding", "awaiting-human"], "decide");
    const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
    const conflicts = await readConflicts(ctx.paths.conflictsPath, ctx.bolt);
    const input = buildDecideInput(ledger, state, conflicts);
    const decision = decideTermination(input);
    const summary = {
      decision: decision.decision,
      reasons: decision.reasons,
      load_bearing: input.loadBearing,
      repro_required: input.reproRequired,
      max_rounds: input.maxRounds,
    };
    const line = `decision: ${decision.decision} (${decision.reasons.join(", ")})`;
    if (state.phase === "awaiting-human") {
      // EN: Already waiting for a human: evaluate only, change nothing.
      // RU: Цикл уже ждет человека: только оценка, без изменений.
      return reply(ctx, state, "decide", {
        exitCode: decision.exitCode,
        result: { ...summary, applied: false },
        lines: [
          line,
          "state unchanged: the loop is already waiting for a human",
        ],
      });
    }
    const now = nowOf(ctx);
    const recorded = recordDecision(ledger, {
      round: state.round,
      decision: decision.decision,
      reasons: decision.reasons,
    });
    const stat = {
      round: state.round,
      load_bearing: input.loadBearing.length,
      repro_required: input.reproRequired.length,
      decision: decision.decision,
      reasons: decision.reasons,
    };
    let next: LoopState = {
      ...state,
      round_stats: [
        ...state.round_stats.filter((item) => item.round !== state.round),
        stat,
      ].sort((a, b) => a.round - b.round),
    };
    const detail = decision.reasons.join(", ");
    let hint: string | undefined;
    if (decision.decision === "done") {
      next = moveTo(next, "reporting", now, "decide", `done: ${detail}`);
      hint = `aidlc-gate render --bolt ${ctx.bolt}`;
    } else if (decision.decision === "fix") {
      next = moveTo(next, "extending-tests", now, "decide", `fix: ${detail}`);
    } else {
      next = escalated(next, now, {
        kind: "decision",
        reasons: decision.reasons,
        summary: `decide escalated in round ${String(state.round)}: ${detail}`,
        resume_phase: "deciding",
      });
    }
    await writeLedger(ctx.paths.ledgerPath, recorded);
    await saveState(ctx, next);
    return reply(ctx, next, "decide", {
      exitCode: decision.exitCode,
      ...(hint === undefined ? {} : { next: hint }),
      artifacts: [
        repoPath(ctx, ctx.paths.ledgerPath),
        repoPath(ctx, ctx.paths.statePath),
      ],
      result: {
        ...summary,
        applied: true,
        ...(decision.decision === "fix"
          ? { next_round: state.round + 1, epoch: state.lock_epoch + 1 }
          : {}),
      },
      lines: [line],
    });
  });
}

export async function runEscalate(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const reason = nonBlank(cmd.requireString("reason"), "--reason");
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(
      state,
      PHASES.filter(
        (phase) => phase !== "awaiting-human" && !FINAL_PHASES.includes(phase),
      ),
      "escalate",
    );
    const next = escalated(state, nowOf(ctx), {
      kind: "manual",
      reasons: ["manual"],
      summary: reason,
    });
    await saveState(ctx, next);
    return reply(ctx, next, "escalate", {
      artifacts: [repoPath(ctx, ctx.paths.statePath)],
      result: { reason },
    });
  });
}

// EN: Parses `--fix`: comma-separated ids, trimmed and deduplicated; an empty item is a usage error.
// RU: Разбирает `--fix`: идентификаторы через запятую, с обрезкой пробелов и без повторов; пустой элемент - ошибка.
function parseFixList(value: string): string[] {
  const items = value.split(",").map((item) => item.trim());
  if (items.some((item) => item === "")) {
    throw new UsageError(
      "--fix must be a list of finding ids without empty items",
    );
  }
  return [...new Set(items)];
}

export async function runResume(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const approvedBy = nonBlank(
    cmd.requireString("approved-by"),
    "--approved-by",
  );
  const extra = cmd.getFlag("extra-round");
  const fixOption = cmd.getString("fix");
  if (fixOption !== undefined && !extra) {
    throw new UsageError("--fix is valid only together with --extra-round");
  }
  const fixIds = fixOption === undefined ? null : parseFixList(fixOption);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(
      state,
      extra ? ["awaiting-human", "reporting"] : ["awaiting-human"],
      "resume",
    );
    const now = nowOf(ctx);
    const { escalation } = state;
    if (extra) {
      if (state.phase === "awaiting-human" && escalation?.kind !== "decision") {
        throw new UsageError(
          "--extra-round continues only after a decide escalation or from reporting",
        );
      }
      if (fixIds !== null) {
        const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
        for (const id of fixIds) {
          const found = ledger.findings.find((finding) => finding.id === id);
          if (found === undefined) {
            throw new UsageError(`--fix: finding ${id} is not in the ledger`);
          }
          if (found.status !== "OPEN") {
            throw new UsageError(
              `--fix: finding ${id} is ${found.status}, only OPEN findings can be selected`,
            );
          }
          // EN: A finding outside the decide work set would never be fixed, so the selection is rejected.
          // RU: Замечание вне набора работ decide не будет исправлено, поэтому выбор отклоняется.
          const reason = notWorkReason(ledger, found);
          if (reason !== null) {
            throw new UsageError(
              `--fix: finding ${id} cannot be selected, ${reason}`,
            );
          }
        }
      }
      if (state.extra_rounds_used >= state.config.loop.max_extra_rounds) {
        throw new UsageError(
          `no extra round left: ${String(state.extra_rounds_used)} of ${String(state.config.loop.max_extra_rounds)} used` +
            (fixIds === null
              ? ""
              : `; raise the budget first: aidlc-gate budget --bolt ${ctx.bolt} --add-extra-rounds 1 --reason <text> --approved-by <name>`),
        );
      }
      const used = state.extra_rounds_used + 1;
      const selection: FixSelection[] =
        fixIds === null
          ? []
          : [
              {
                round: state.round + 1,
                findings: fixIds,
                approved_by: approvedBy,
                at: now,
              },
            ];
      const next = moveTo(
        {
          ...state,
          extra_rounds_used: used,
          escalation: null,
          ...(fixIds === null
            ? {}
            : {
                selected_for_fix: [
                  ...(state.selected_for_fix ?? []),
                  ...selection,
                ],
              }),
        },
        "extending-tests",
        now,
        "resume",
        `extra round ${String(used)} granted by ${approvedBy}`,
      );
      await saveState(ctx, next);
      return reply(ctx, next, "resume", {
        artifacts: [repoPath(ctx, ctx.paths.statePath)],
        result: {
          approved_by: approvedBy,
          max_rounds: state.config.loop.max_rounds + used,
          epoch: state.lock_epoch + 1,
        },
      });
    }
    if (escalation === null) {
      throw new UsageError(
        "the loop is waiting for a human but records no escalation",
      );
    }
    const conflicts = openConflicts(
      await readConflicts(ctx.paths.conflictsPath, ctx.bolt),
    );
    if (conflicts.length > 0) {
      throw new UsageError(
        `open conflict ${conflicts.map((c) => c.id).join(", ")}: run aidlc-gate conflict resolve first`,
      );
    }
    const attempts = Object.fromEntries(
      Object.entries(state.attempts).filter(
        ([key]) => key !== escalation.counter,
      ),
    );
    const next = moveTo(
      { ...state, attempts, escalation: null },
      escalation.resume_phase,
      now,
      "resume",
      `approved by ${approvedBy}`,
    );
    await saveState(ctx, next);
    return reply(ctx, next, "resume", {
      artifacts: [repoPath(ctx, ctx.paths.statePath)],
      result: { approved_by: approvedBy },
    });
  });
}

export async function runFindingAccept(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const finding = cmd.requireString("finding");
  const kind = cmd.requireString("kind") as "accepted" | "deferred";
  const rationale = cmd.requireString("rationale");
  const approvedBy = nonBlank(
    cmd.requireString("approved-by"),
    "--approved-by",
  );
  const followUp = cmd.getString("follow-up");
  if (
    kind === "deferred" &&
    (followUp === undefined || followUp.trim() === "")
  ) {
    throw new UsageError("a deferred finding needs --follow-up");
  }
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(state, ["awaiting-human", "reporting"], "finding accept");
    const now = nowOf(ctx);
    const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
    const updated = accept(ledger, {
      finding,
      kind,
      rationale,
      approvedBy,
      ...(followUp === undefined ? {} : { followUp }),
      ...(cmd.getFlag("force-critical") ? { forceCritical: true } : {}),
      now,
    });
    await writeLedger(ctx.paths.ledgerPath, updated);
    const next = logEvent(
      state,
      now,
      "finding-accept",
      `${finding} ${kind} by ${approvedBy}`,
    );
    await saveState(ctx, next);
    return reply(ctx, next, "finding accept", {
      artifacts: [
        repoPath(ctx, ctx.paths.ledgerPath),
        repoPath(ctx, ctx.paths.statePath),
      ],
      result: { finding, kind, approved_by: approvedBy },
      lines: [`${finding} ${kind} by ${approvedBy}`],
    });
  });
}

/**
 * EN: Stops the bolt: phase `aborted`, abort record, `status: blocked` in `bolt.md`. The caller holds the lock.
 * RU: Останавливает болт: фаза `aborted`, запись об остановке, `status: blocked` в `bolt.md`. Блокировку держит вызывающий.
 */
export async function abortBolt(
  ctx: GateContext,
  state: LoopState,
  input: { reason: string; approvedBy: string },
): Promise<LoopState> {
  const now = nowOf(ctx);
  const next: LoopState = {
    ...moveTo(state, "aborted" satisfies Phase, now, "abort", input.reason),
    escalation: null,
    abort: { reason: input.reason, approved_by: input.approvedBy, at: now },
  };
  await saveState(ctx, next);
  const bolt = await readFrontmatter(ctx.paths.boltFile);
  bolt.set("status", "blocked");
  await writeFrontmatter(ctx.paths.boltFile, bolt);
  return next;
}

export const ABORT_NEXT = (bolt: string): string =>
  `run bolt-replan for bolt ${bolt} (or return to inception to revise the stories); re-initialize with aidlc-gate init --bolt ${bolt} --reinit`;

export async function runAbort(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const reason = nonBlank(cmd.requireString("reason"), "--reason");
  const approvedBy = nonBlank(
    cmd.requireString("approved-by"),
    "--approved-by",
  );
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    if (FINAL_PHASES.includes(state.phase)) {
      throw new UsageError(`bolt ${ctx.bolt} is already ${state.phase}`);
    }
    const next = await abortBolt(ctx, state, { reason, approvedBy });
    return reply(ctx, next, "abort", {
      next: ABORT_NEXT(ctx.bolt),
      artifacts: [
        repoPath(ctx, ctx.paths.statePath),
        repoPath(ctx, ctx.paths.boltFile),
      ],
      result: { reason, approved_by: approvedBy },
    });
  });
}
