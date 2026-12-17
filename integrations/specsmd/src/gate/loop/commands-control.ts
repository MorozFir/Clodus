// EN: Handlers of decide, escalate, resume, finding accept and abort (design 4.8, 4.9).
// RU: Обработчики decide, escalate, resume, finding accept и abort (дизайн 4.8, 4.9).
import type { BudgetSnapshot } from "../../autonomy/rules.js";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { readFrontmatter, writeFrontmatter } from "../../shared/frontmatter.js";
import { loadOrCreateLedger, writeLedger } from "../ledger/ledger-file.js";
import { accept, loadBearingSet, recordDecision } from "../ledger/ledger.js";
import { readExtensionStall } from "./advance.js";
import { openConflicts, readConflicts } from "./conflicts.js";
import { nextCommand } from "./phases.js";
import {
  buildDecideInput,
  decideTermination,
  notWorkReason,
} from "./decide.js";
import { isSingleRound } from "../tests/config.js";
import {
  approverOf,
  authorizeGateDecision,
  decisionRequest,
  escalated,
  loadState,
  locked,
  nonBlank,
  nowOf,
  openContext,
  readRecommendation,
  recommendationReason,
  refuseLegacyRecommendation,
  singleRoundRefusal,
  repoPath,
  reply,
  recordGateDecision,
  requirePhase,
  saveState,
  withHistoryReason,
  type Clock,
  type GateContext,
} from "./context.js";
import { extraRoundsUsed, logEvent, moveTo } from "./state.js";
import {
  FINAL_PHASES,
  PHASES,
  type DecisionMark,
  type FixSelection,
  type LoopState,
  type Phase,
} from "./types.js";

/**
 * EN: Budget facts of the bolt for the budget exception (interpretation 4): round counters of the loaded state and the
 * EN: open load-bearing findings of the ledger.
 * RU: Факты бюджета болта для исключения бюджета (интерпретация 4): счетчики раундов загруженного состояния и открытые
 * RU: несущие замечания журнала.
 */
export async function budgetSnapshot(
  ctx: GateContext,
  state: LoopState,
): Promise<BudgetSnapshot> {
  const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
  const { loop } = state.config;
  // EN: The single review round has one round and no extra round; its budget is never raised.
  // RU: У единственного раунда проверки один раунд и нет дополнительных; его бюджет не увеличивается.
  const single = isSingleRound(loop);
  return {
    round: state.round,
    maxRounds: single ? 1 : loop.max_rounds,
    extraRoundsUsed: extraRoundsUsed(state),
    maxExtraRounds: single ? 0 : loop.max_extra_rounds,
    openLoadBearing: loadBearingSet(ledger).length,
  };
}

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
      ...(input.singleRound === true
        ? { rule: "single-round" }
        : { max_rounds: input.maxRounds }),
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
  const extra = cmd.getFlag("extra-round");
  const fixOption = cmd.getString("fix");
  const recommendation = readRecommendation(
    cmd,
    extra ? "resume --extra-round" : "resume --fix",
  );
  const approvedBy = approverOf(cmd, recommendation);
  const request = decisionRequest(
    cmd,
    "resume",
    extra ? ["--extra-round"] : [],
    recommendation,
  );
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    // EN: The rule of the snapshot is checked first, so a removed request names its replacement.
    // RU: Правило снимка проверяется первым, чтобы удаленный запрос назвал свою замену.
    if (
      (extra || fixOption !== undefined) &&
      isSingleRound(state.config.loop)
    ) {
      throw singleRoundRefusal(
        ctx.bolt,
        extra ? "resume --extra-round" : "resume --fix",
      );
    }
    refuseLegacyRecommendation(state, request);
    if (fixOption !== undefined && !extra) {
      throw new UsageError("--fix is valid only together with --extra-round");
    }
    const fixIds = fixOption === undefined ? null : parseFixList(fixOption);
    requirePhase(
      state,
      extra ? ["awaiting-human", "reporting"] : ["awaiting-human"],
      "resume",
    );
    const decision = await authorizeGateDecision(ctx, request, () =>
      budgetSnapshot(ctx, state),
    );
    const now = nowOf(ctx);
    const { escalation } = state;
    const { loop } = state.config;
    if (extra && !isSingleRound(loop)) {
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
      const granted = extraRoundsUsed(state);
      if (granted >= loop.max_extra_rounds) {
        throw new UsageError(
          `no extra round left: ${String(granted)} of ${String(loop.max_extra_rounds)} used` +
            (fixIds === null
              ? ""
              : `; raise the budget first: aidlc-gate budget --bolt ${ctx.bolt} --add-extra-rounds 1 --reason <text> --approved-by <name>`),
        );
      }
      const used = granted + 1;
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
        decision.fields,
      );
      await recordGateDecision(ctx, decision, {
        approver: approvedBy,
        at: now,
      });
      await saveState(ctx, next);
      const stall = await readExtensionStall(ctx.paths, next);
      return reply(ctx, next, "resume", {
        artifacts: [repoPath(ctx, ctx.paths.statePath)],
        next: nextCommand(next, stall),
        ...(stall === null ? {} : { lines: [`advanceable: ${stall.reason}`] }),
        result: {
          approved_by: approvedBy,
          max_rounds: loop.max_rounds + used,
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
    const resumed: LoopState = { ...state, attempts, escalation: null };
    // EN: Returning to a stalled extension would be a dead end (no finding to extend, nothing to lock), so the loop
    // EN: moves on to `reporting` and the history names the reason.
    // RU: Возврат в остановившееся расширение был бы тупиком (нет замечаний для расширения, нечего блокировать), поэтому
    // RU: цикл переходит в `reporting`, а история называет причину.
    const stall =
      escalation.resume_phase === "extending-tests"
        ? await readExtensionStall(ctx.paths, {
            ...resumed,
            phase: "extending-tests",
          })
        : null;
    const target: Phase =
      stall === null ? escalation.resume_phase : "reporting";
    const next = withHistoryReason(
      moveTo(
        resumed,
        target,
        now,
        "resume",
        stall === null
          ? `approved by ${approvedBy}`
          : `approved by ${approvedBy}; ${stall.reason}, advanced to reporting`,
        decision.fields,
      ),
      recommendationReason(request),
    );
    await recordGateDecision(ctx, decision, { approver: approvedBy, at: now });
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
  readRecommendation(cmd, "finding accept");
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
  const request = decisionRequest(cmd, "finding accept", []);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(state, ["awaiting-human", "reporting"], "finding accept");
    const decision = await authorizeGateDecision(ctx, request);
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
      decision: decision.fields,
    });
    await recordGateDecision(ctx, decision, { approver: approvedBy, at: now });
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
 * EN: Stops the bolt: phase `aborted`, abort record (with the decision keys of `mark`), `status: blocked` in
 * EN: `bolt.md`. The caller holds the lock and has recorded the decision line.
 * RU: Останавливает болт: фаза `aborted`, запись об остановке (с ключами решения из `mark`), `status: blocked` в
 * RU: `bolt.md`. Блокировку держит вызывающий, строку решения он уже записал.
 */
export async function abortBolt(
  ctx: GateContext,
  state: LoopState,
  input: { reason: string; approvedBy: string; mark: DecisionMark; at: string },
): Promise<LoopState> {
  const now = input.at;
  const next: LoopState = {
    ...moveTo(state, "aborted" satisfies Phase, now, "abort", input.reason),
    escalation: null,
    abort: {
      reason: input.reason,
      approved_by: input.approvedBy,
      at: now,
      ...input.mark,
    },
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
  readRecommendation(cmd, "abort");
  const reason = nonBlank(cmd.requireString("reason"), "--reason");
  const approvedBy = nonBlank(
    cmd.requireString("approved-by"),
    "--approved-by",
  );
  const request = decisionRequest(cmd, "abort", []);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    if (FINAL_PHASES.includes(state.phase)) {
      throw new UsageError(`bolt ${ctx.bolt} is already ${state.phase}`);
    }
    const decision = await authorizeGateDecision(ctx, request);
    const now = nowOf(ctx);
    await recordGateDecision(ctx, decision, { approver: approvedBy, at: now });
    const next = await abortBolt(ctx, state, {
      reason,
      approvedBy,
      mark: decision.fields,
      at: now,
    });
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
