// EN: Handler of `aidlc-gate budget`: raises the round limits of a running bolt and records the change (stories raise-loop-budget).
// RU: Обработчик `aidlc-gate budget`: увеличивает лимиты раундов запущенного болта и записывает изменение (истории raise-loop-budget).
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { isSingleRound } from "../tests/config.js";
import { budgetSnapshot } from "./commands-control.js";
import {
  authorizeGateDecision,
  decisionRequest,
  loadState,
  locked,
  nonBlank,
  nowOf,
  openContext,
  readRecommendation,
  singleRoundRefusal,
  repoPath,
  recordGateDecision,
  reply,
  saveState,
  type Clock,
} from "./context.js";
import { limitsOf, logEvent } from "./state.js";
import { FINAL_PHASES, type BudgetChange, type LoopState } from "./types.js";

const POSITIVE_INTEGER = /^[1-9][0-9]*$/;

// EN: Reads an optional `--add-*` value: absent gives 0, otherwise a positive decimal integer is required.
// RU: Читает необязательное значение `--add-*`: отсутствие дает 0, иначе нужно положительное десятичное целое.
function amountOf(cmd: CommandContext, name: string): number {
  const value = cmd.getString(name);
  if (value === undefined) {
    return 0;
  }
  const text = value.trim();
  if (!POSITIVE_INTEGER.test(text) || !Number.isSafeInteger(Number(text))) {
    throw new UsageError(
      `--${name} must be a positive integer, got "${value}"`,
    );
  }
  return Number(text);
}

export async function runBudget(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  readRecommendation(cmd, "budget");
  const addRounds = amountOf(cmd, "add-rounds");
  const addExtra = amountOf(cmd, "add-extra-rounds");
  if (addRounds === 0 && addExtra === 0) {
    throw new UsageError(
      "budget needs --add-rounds or --add-extra-rounds (a positive integer)",
    );
  }
  const reason = nonBlank(cmd.requireString("reason"), "--reason");
  const approvedBy = nonBlank(
    cmd.requireString("approved-by"),
    "--approved-by",
  );
  const request = decisionRequest(cmd, "budget", []);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    const { loop } = state.config;
    if (isSingleRound(loop)) {
      throw singleRoundRefusal(ctx.bolt, "budget");
    }
    if (FINAL_PHASES.includes(state.phase)) {
      throw new UsageError(
        `bolt ${ctx.bolt} is already ${state.phase}; its budget cannot be raised`,
      );
    }
    const decision = await authorizeGateDecision(ctx, request, () =>
      budgetSnapshot(ctx, state),
    );
    const now = nowOf(ctx);
    const { max_rounds: rounds, max_extra_rounds: extra } = loop;
    const change: BudgetChange = {
      at: now,
      approved_by: approvedBy,
      reason,
      max_rounds: { from: rounds, to: rounds + addRounds },
      max_extra_rounds: { from: extra, to: extra + addExtra },
      ...decision.fields,
    };
    const raised: LoopState = {
      ...state,
      config: {
        ...state.config,
        loop: {
          ...loop,
          max_rounds: change.max_rounds.to,
          max_extra_rounds: change.max_extra_rounds.to,
        },
      },
      budget_history: [...(state.budget_history ?? []), change],
    };
    const next = logEvent(
      raised,
      now,
      "budget-raised",
      `max_rounds ${String(rounds)}->${String(change.max_rounds.to)}, max_extra_rounds ${String(extra)}->${String(change.max_extra_rounds.to)} by ${approvedBy}: ${reason}`,
    );
    await recordGateDecision(ctx, decision, { approver: approvedBy, at: now });
    await saveState(ctx, next);
    const limits = limitsOf(next);
    return reply(ctx, next, "budget", {
      artifacts: [repoPath(ctx, ctx.paths.statePath)],
      result: { approved_by: approvedBy, reason, limits, change },
      lines: [
        `max_rounds ${String(rounds)} -> ${String(change.max_rounds.to)}, max_extra_rounds ${String(extra)} -> ${String(change.max_extra_rounds.to)}`,
      ],
    });
  });
}
