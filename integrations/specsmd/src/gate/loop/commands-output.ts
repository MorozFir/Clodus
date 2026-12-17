// EN: Handlers of render, report and complete-check (design 4.9, 8.4, 8.5).
// RU: Обработчики render, report и complete-check (дизайн 4.9, 8.4, 8.5).
import { existsSync } from "node:fs";
import { coordinatorRoot } from "../../autonomy/level.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { completionCommand } from "../../run/profile.js";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { loadOrCreateLedger } from "../ledger/ledger-file.js";
import { renderReviewFindings } from "../ledger/render.js";
import { evaluateCompletion, gatherCompletionInput } from "./complete-check.js";
import {
  loadState,
  locked,
  nowOf,
  openContext,
  readBoltType,
  repoPath,
  reply,
  saveState,
  type Clock,
} from "./context.js";
import { buildReportDocument, gatherReportInput } from "./report.js";
import { moveTo } from "./state.js";
import { VERIFIED_BOLT_TYPE } from "./types.js";

export async function runRender(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
    await writeAtomic(
      ctx.paths.reviewFindingsPath,
      renderReviewFindings(ledger),
    );
    return reply(ctx, state, "render", {
      artifacts: [repoPath(ctx, ctx.paths.reviewFindingsPath)],
      lines: [`written ${repoPath(ctx, ctx.paths.reviewFindingsPath)}`],
    });
  });
}

export async function runReport(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const state = await loadState(ctx);
  const document = buildReportDocument(await gatherReportInput(ctx.paths));
  return reply(ctx, state, "report", {
    result: { report: document },
    lines: [JSON.stringify(document, null, 2)],
  });
}

export async function runCompleteCheck(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const type = await readBoltType(ctx);
  if (type !== VERIFIED_BOLT_TYPE) {
    return {
      result: {
        bolt: ctx.bolt,
        applicable: false,
        status: "not-applicable",
        conditions: [],
        next: null,
        artifacts: [],
      },
      text: `complete-check: not applicable, bolt ${ctx.bolt} has type ${type ?? "(none)"}`,
    };
  }
  const present = existsSync(ctx.paths.statePath);
  const run = async (): Promise<CommandOutcome> => {
    const input = await gatherCompletionInput(ctx.paths);
    const outcome = evaluateCompletion(input);
    const lines = outcome.conditions.map(
      (condition) =>
        `[${condition.ok ? "pass" : "fail"}] ${condition.name}: ${condition.detail}`,
    );
    const result = {
      applicable: true,
      status: outcome.ok ? "pass" : "fail",
      conditions: outcome.conditions,
    };
    if (input.state === null) {
      return {
        exitCode: outcome.exitCode,
        result: {
          bolt: ctx.bolt,
          ...result,
          next: `aidlc-gate init --bolt ${ctx.bolt}`,
          artifacts: [],
        },
        text: lines.join("\n"),
      };
    }
    let state = input.state;
    const artifacts: string[] = [];
    if (outcome.ok && state.phase === "reporting") {
      state = moveTo(
        state,
        "complete",
        nowOf(ctx),
        "complete-check",
        "all conditions hold",
      );
      await saveState(ctx, state);
      artifacts.push(repoPath(ctx, ctx.paths.statePath));
    }
    const intent: unknown = (await readFrontmatter(ctx.paths.boltFile)).get(
      "intent",
    );
    const completionRoot =
      cmd.env["AIDLC_COORDINATOR_ROOT"] ??
      (typeof intent === "string"
        ? await coordinatorRoot(ctx.root, intent)
        : ctx.root);
    return reply(ctx, state, "complete-check", {
      exitCode: outcome.exitCode,
      artifacts,
      next: outcome.ok ? completionCommand(completionRoot, ctx.bolt) : null,
      result,
      lines,
    });
  };
  return present ? locked(ctx, run) : run();
}
