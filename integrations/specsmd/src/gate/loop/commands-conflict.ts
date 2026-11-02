// EN: Handlers of `conflict` and `conflict resolve`: the SPEC_TEST_CONFLICT channel (design 4.6 step 2).
// RU: Обработчики `conflict` и `conflict resolve`: канал SPEC_TEST_CONFLICT (дизайн 4.6, шаг 2).
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { readLock } from "../tests/lock.js";
import { splitTestId } from "../tests/traceability.js";
import { abortBolt, ABORT_NEXT } from "./commands-control.js";
import {
  addConflict,
  readConflicts,
  resolveConflict,
  writeConflicts,
} from "./conflicts.js";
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
  withHistoryReason,
  recordGateDecision,
  repoPath,
  reply,
  requirePhase,
  saveState,
  type Clock,
} from "./context.js";
import { moveTo } from "./state.js";
import { CONFLICT_RESOLUTIONS, type ConflictResolution } from "./types.js";

export async function runConflict(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const test = nonBlank(cmd.requireString("test"), "--test");
  const ref = cmd.requireString("ref");
  const reason = cmd.requireString("reason");
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(state, ["implementing"], "conflict");
    if (!test.includes("::")) {
      throw new UsageError(
        `test id "${test}" must have the form <file>::<test name>`,
      );
    }
    const { file, name } = splitTestId(test);
    const lock = await readLock(ctx.paths.lockPath);
    const locked_ = lock.files[file];
    if (locked_ === undefined || !locked_.tests.includes(name)) {
      throw new UsageError(
        `test ${test} is not in the test lock of bolt ${ctx.bolt}`,
      );
    }
    const now = nowOf(ctx);
    const added = addConflict(
      await readConflicts(ctx.paths.conflictsPath, ctx.bolt),
      { test, ref, reason, now },
    );
    await writeConflicts(ctx.paths.conflictsPath, added.file);
    const next = escalated(state, now, {
      kind: "conflict",
      reasons: ["conflict"],
      summary: `${added.record.id}: ${test} contradicts ${added.record.ref}`,
    });
    await saveState(ctx, next);
    return reply(ctx, next, "conflict", {
      next: `aidlc-gate conflict resolve --bolt ${ctx.bolt} --conflict ${added.record.id} --as test-wrong|spec-wrong|implementation-wrong --approved-by <name>`,
      artifacts: [
        repoPath(ctx, ctx.paths.conflictsPath),
        repoPath(ctx, ctx.paths.statePath),
      ],
      result: { conflict: added.record.id, test, ref: added.record.ref },
      lines: [
        `conflict ${added.record.id} recorded; the loop waits for a human decision`,
      ],
    });
  });
}

export async function runConflictResolve(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const id = cmd.requireString("conflict");
  const as = cmd.requireString("as") as ConflictResolution;
  if (!CONFLICT_RESOLUTIONS.includes(as)) {
    throw new UsageError(
      `unknown resolution "${as}"; expected ${CONFLICT_RESOLUTIONS.join(", ")}`,
    );
  }
  const recommendation = readRecommendation(
    cmd,
    `conflict resolve --as ${as}`,
  );
  const approvedBy = approverOf(cmd, recommendation);
  const request = decisionRequest(
    cmd,
    "conflict resolve",
    ["--as", as],
    recommendation,
  );
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    refuseLegacyRecommendation(state, request);
    requirePhase(state, ["awaiting-human"], "conflict resolve");
    const decision = await authorizeGateDecision(ctx, request);
    const now = nowOf(ctx);
    const resolved = resolveConflict(
      await readConflicts(ctx.paths.conflictsPath, ctx.bolt),
      { id, as, approvedBy, now, mark: decision.fields },
    );
    await recordGateDecision(ctx, decision, { approver: approvedBy, at: now });
    await writeConflicts(ctx.paths.conflictsPath, resolved.file);
    const artifacts = [
      repoPath(ctx, ctx.paths.conflictsPath),
      repoPath(ctx, ctx.paths.statePath),
    ];
    const result = { conflict: id, resolution: as, approved_by: approvedBy };
    if (as === "spec-wrong") {
      // EN: The abort is the consequence of the spec-wrong decision and carries its decision keys.
      // RU: Остановка - следствие решения spec-wrong и несет его ключи решения.
      const next = await abortBolt(ctx, state, {
        reason: `spec-wrong: conflict ${id} (${resolved.record.ref}) approved by ${approvedBy}`,
        approvedBy,
        mark: decision.fields,
        at: now,
      });
      return reply(ctx, next, "conflict resolve", {
        next: ABORT_NEXT(ctx.bolt),
        artifacts: [...artifacts, repoPath(ctx, ctx.paths.boltFile)],
        result,
      });
    }
    const target = as === "test-wrong" ? "extending-tests" : "implementing";
    const next = withHistoryReason(
      moveTo(
        { ...state, escalation: null },
        target,
        now,
        "conflict-resolve",
        `${id} ${as} by ${approvedBy}`,
        request.recommendation ? decision.fields : undefined,
      ),
      recommendationReason(request),
    );
    await saveState(ctx, next);
    return reply(ctx, next, "conflict resolve", {
      next:
        as === "test-wrong"
          ? `aidlc-gate lock --bolt ${ctx.bolt}`
          : `aidlc-gate green --bolt ${ctx.bolt}`,
      artifacts,
      result,
    });
  });
}
