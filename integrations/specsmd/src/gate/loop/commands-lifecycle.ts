// EN: Handlers of init, status, phase and checkpoint (design 4.4, 4.5, 7.1).
// RU: Обработчики init, status, phase и checkpoint (дизайн 4.4, 4.5, 7.1).
import { existsSync } from "node:fs";
import { mkdir, readdir, rename } from "node:fs/promises";
import { join } from "node:path";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { globMatchAny } from "../../shared/glob.js";
import { revParse } from "../../shared/git.js";
import { loadOrCreateLedger } from "../ledger/ledger-file.js";
import { loadEffectiveConfig, snapshotConfig } from "../tests/config.js";
import { readConflicts, openConflicts } from "./conflicts.js";
import { workSets } from "./decide.js";
import {
  ConditionError,
  type GateContext,
  loadState,
  locked,
  nonBlank,
  nowOf,
  openContext,
  readBoltType,
  repoPath,
  reply,
  requirePhase,
  saveState,
  type Clock,
} from "./context.js";
import { transitionOwner } from "./phases.js";
import { createState, logEvent, moveTo, readLoopState } from "./state.js";
import {
  CHECKPOINT_NAMES,
  PHASES,
  VERIFIED_BOLT_TYPE,
  type CheckpointName,
  type LoopState,
  type Phase,
} from "./types.js";

// EN: Uncommitted files that match the production or test globs, outside the documents of the bolt itself.
// RU: Незакоммиченные файлы, подходящие под production- или test-шаблоны, кроме документов самого болта.
async function dirtyInScope(
  root: string,
  bolt: string,
  globs: readonly string[],
): Promise<string[]> {
  const result = await exec(
    ["git", "status", "--porcelain=v1", "-z", "--untracked-files=all"],
    { cwd: root },
  );
  const entries = result.stdout.split("\0").filter((entry) => entry !== "");
  const paths: string[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index] ?? "";
    paths.push(entry.slice(3));
    if (entry.startsWith("R") || entry.startsWith("C")) {
      index += 1;
    }
  }
  const own = `memory-bank/bolts/${bolt}/`;
  return paths
    .filter((path) => !path.startsWith(own) && globMatchAny(globs, path))
    .sort();
}

const compact = (iso: string): string => iso.replace(/[-:]/g, "");

export async function runInit(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const type = await readBoltType(ctx);
  if (type !== VERIFIED_BOLT_TYPE) {
    throw new UsageError(
      `bolt ${ctx.bolt} has type ${type ?? "(none)"}; aidlc-gate init requires ${VERIFIED_BOLT_TYPE}`,
    );
  }
  const reinit = cmd.getFlag("reinit");
  if (existsSync(ctx.paths.statePath)) {
    const existing = await readLoopState(ctx.paths.statePath);
    if (!reinit || existing.phase !== "aborted") {
      throw new UsageError(
        `bolt ${ctx.bolt} is already initialized (phase ${existing.phase}); --reinit is allowed only for phase aborted`,
      );
    }
  } else if (reinit) {
    throw new UsageError(`bolt ${ctx.bolt} has nothing to re-initialize`);
  }
  const config = await loadEffectiveConfig({ cwd: ctx.root, bolt: ctx.bolt });
  const profile = config.profile_config;
  const dirty = await dirtyInScope(ctx.root, ctx.bolt, [
    ...profile.production_globs,
    ...profile.test_globs,
  ]);
  if (dirty.length > 0) {
    throw new ConditionError(
      `uncommitted changes in scope; commit or stash them first: ${dirty.join(", ")}`,
    );
  }
  const baseCommit = await revParse(ctx.root, "HEAD");
  const now = nowOf(ctx);
  let archived: string | undefined;
  if (reinit) {
    const target = `${ctx.paths.verificationDir}.aborted-${compact(now)}`;
    await rename(ctx.paths.verificationDir, target);
    archived = repoPath(ctx, target);
  }
  const state = createState({
    bolt: ctx.bolt,
    baseCommit,
    config: JSON.parse(snapshotConfig(config)) as LoopState["config"],
    now,
  });
  await locked(ctx, async () => {
    await saveState(ctx, state);
  });
  return reply(ctx, state, "init", {
    artifacts: [repoPath(ctx, ctx.paths.statePath)],
    result: {
      base_commit: baseCommit,
      profile: config.profile,
      ...(archived === undefined ? {} : { archived }),
    },
    lines: [`base commit: ${baseCommit}`, `profile: ${config.profile}`],
  });
}

export async function runStatus(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const state = await loadState(ctx);
  const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
  const conflicts = await readConflicts(ctx.paths.conflictsPath, ctx.bolt);
  const sets = workSets(ledger);
  const open = openConflicts(conflicts).length;
  return reply(ctx, state, "status", {
    result: {
      base_commit: state.base_commit,
      checkpoints: state.checkpoints,
      extra_rounds_used: state.extra_rounds_used,
      lock_epoch: state.lock_epoch,
      escalation: state.escalation,
      open_load_bearing: sets.loadBearing.length,
      repro_required: sets.reproRequired.length,
      open_needs_decision: sets.needsDecision.length,
      open_conflicts: open,
    },
    lines: [
      `round: ${String(state.round)}`,
      `open load-bearing: ${String(sets.loadBearing.length)}`,
      `open conflicts: ${String(open)}`,
    ],
  });
}

export async function runPhase(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const target = cmd.requireString("set") as Phase;
  if (!PHASES.includes(target)) {
    throw new UsageError(`unknown phase "${target}"`);
  }
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    if (state.phase === target) {
      return reply(ctx, state, "phase", {
        lines: [`already in phase ${target}`],
      });
    }
    const owner = transitionOwner(state.phase, target);
    if (owner === null) {
      throw new UsageError(
        `invalid transition ${state.phase} -> ${target} (design 4.3)`,
      );
    }
    if (owner !== "phase") {
      throw new UsageError(
        `transition ${state.phase} -> ${target} is performed by aidlc-gate ${owner}, not by phase --set`,
      );
    }
    if (state.checkpoints.plan === undefined) {
      throw new UsageError(
        `phase ${target} needs CP-A: run aidlc-gate checkpoint --name plan first`,
      );
    }
    const next = moveTo(state, target, nowOf(ctx), "phase");
    await saveState(ctx, next);
    return reply(ctx, next, "phase", {
      artifacts: [repoPath(ctx, ctx.paths.statePath)],
    });
  });
}

export async function runCheckpoint(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const name = cmd.requireString("name") as CheckpointName;
  if (!CHECKPOINT_NAMES.includes(name)) {
    throw new UsageError(`unknown checkpoint "${name}"`);
  }
  const approvedBy = nonBlank(
    cmd.requireString("approved-by"),
    "--approved-by",
  );
  const reject = cmd.getFlag("reject");
  const reasonOption = cmd.getString("reason");
  if (!reject && reasonOption !== undefined) {
    throw new UsageError("--reason is valid only together with --reject");
  }
  if (reject && reasonOption === undefined) {
    throw new UsageError("--reason is required with --reject");
  }
  const reason = reject ? nonBlank(reasonOption ?? "", "--reason") : "";
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    const required: Record<CheckpointName, Phase> = {
      plan: "planning",
      tests: "locking",
      report: "reporting",
    };
    requirePhase(state, [required[name]], `checkpoint ${name}`);
    if (reject) {
      return rejectCheckpoint(ctx, state, name, approvedBy, reason);
    }
    if (state.checkpoints[name] !== undefined) {
      throw new UsageError(`checkpoint ${name} is already recorded`);
    }
    if (name === "tests" && (state.lock_pending || state.lock_epoch < 1)) {
      throw new UsageError(
        "checkpoint tests needs the test lock: run aidlc-gate lock first",
      );
    }
    const now = nowOf(ctx);
    let next: LoopState = {
      ...state,
      checkpoints: {
        ...state.checkpoints,
        [name]: { approved_by: approvedBy, at: now },
      },
    };
    next = logEvent(
      next,
      now,
      "checkpoint",
      `${name} approved by ${approvedBy}`,
    );
    if (name === "tests") {
      next = moveTo(next, "implementing", now, "checkpoint", "tests approved");
    }
    await saveState(ctx, next);
    return reply(ctx, next, "checkpoint", {
      artifacts: [repoPath(ctx, ctx.paths.statePath)],
      result: { checkpoint: name, approved_by: approvedBy },
    });
  });
}

// EN: Records a rejection. Only CP-B changes the phase: the unapproved lock is archived and the bolt returns to
// EN: `test-authoring`; the red attempt counter of the round is kept.
// RU: Записывает отклонение. Фазу меняет только CP-B: неутвержденная блокировка архивируется, болт возвращается
// RU: в `test-authoring`; счетчик попыток red в раунде сохраняется.
async function rejectCheckpoint(
  ctx: GateContext,
  state: LoopState,
  name: CheckpointName,
  approvedBy: string,
  reason: string,
): Promise<CommandOutcome> {
  if (state.checkpoints[name] !== undefined) {
    throw new UsageError(`checkpoint ${name} is already recorded`);
  }
  const now = nowOf(ctx);
  const detail = `${name} rejected by ${approvedBy}: ${reason}`;
  const artifacts = [repoPath(ctx, ctx.paths.statePath)];
  let base = state;
  let target: Phase = state.phase;
  if (name === "tests") {
    const prefix = `test-lock-rejected-${String(state.round)}-`;
    await mkdir(ctx.paths.gatesDir, { recursive: true });
    const taken = (await readdir(ctx.paths.gatesDir)).filter((file) =>
      file.startsWith(prefix),
    ).length;
    const archive = join(
      ctx.paths.gatesDir,
      `${prefix}${String(taken + 1)}.json`,
    );
    await rename(ctx.paths.lockPath, archive);
    artifacts.push(repoPath(ctx, archive));
    base = { ...state, lock_epoch: 0, lock_pending: false };
    target = "test-authoring";
  }
  const next = moveTo(base, target, now, "checkpoint-rejected", detail);
  await saveState(ctx, next);
  return reply(ctx, next, "checkpoint", {
    artifacts,
    result: { checkpoint: name, rejected_by: approvedBy, reason },
  });
}
