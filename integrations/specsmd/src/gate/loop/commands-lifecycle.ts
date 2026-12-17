// EN: Handlers of init, status, phase and checkpoint (design 4.4, 4.5, 7.1).
// RU: Обработчики init, status, phase и checkpoint (дизайн 4.4, 4.5, 7.1).
import { existsSync } from "node:fs";
import { mkdir, rename } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  verifyArtifact,
  type ArtifactDigest,
} from "../../run/questions/artifact.js";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { globMatchAny } from "../../shared/glob.js";
import { revParse } from "../../shared/git.js";
import { loadOrCreateLedger } from "../ledger/ledger-file.js";
import {
  isSingleRound,
  loadEffectiveConfig,
  snapshotConfig,
} from "../tests/config.js";
import { selectedRolesOf } from "../verifiers/registry.js";
import { readConflicts, openConflicts } from "./conflicts.js";
import { workSets } from "./decide.js";
import {
  approverOf,
  authorizeGateDecision,
  ConditionError,
  decisionRequest,
  type AuthorizedDecision,
  type GateContext,
  highestNumbered,
  loadState,
  locked,
  nonBlank,
  nowOf,
  openContext,
  readBoltType,
  readRecommendation,
  recommendationReason,
  refuseLegacyRecommendation,
  repoPath,
  reply,
  requirePhase,
  recordGateDecision,
  saveState,
  withHistoryReason,
  type Clock,
} from "./context.js";
import {
  extensionHolds,
  extensionStalled,
  readExtensionStall,
} from "./advance.js";
import { nextCommand, transitionOwner } from "./phases.js";
import { decisionMarkOf } from "./report.js";
import {
  createState,
  extraRoundsUsed,
  fixPassesUsed,
  limitsOf,
  logEvent,
  moveTo,
  readLoopState,
  StateInvalidError,
} from "./state.js";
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

const HEX_COMMIT = /^[0-9a-f]{7,64}$/i;

// EN: Base commit of the loop: `git.base_commit` of `bolt.md` when it is recorded (HEAD must be on a branch, descend
// EN: from it and be on the recorded `git.branch` when that is set), otherwise HEAD.
// RU: Базовый коммит цикла: `git.base_commit` из `bolt.md`, если он записан (HEAD должен быть на ветке, происходить
// RU: от него и быть на записанной `git.branch`, если она задана), иначе HEAD.
async function initialBaseCommit(ctx: GateContext): Promise<string> {
  const head = await revParse(ctx.root, "HEAD");
  const block: unknown = (await readFrontmatter(ctx.paths.boltFile)).get("git");
  const record =
    typeof block === "object" && block !== null
      ? (block as Record<string, unknown>)
      : {};
  const recorded = record["base_commit"];
  if (typeof recorded !== "string" || recorded === "") {
    return head;
  }
  const short = recorded.slice(0, 7);
  const base = HEX_COMMIT.test(recorded)
    ? await exec(
        ["git", "rev-parse", "--verify", "--quiet", `${recorded}^{commit}`],
        { cwd: ctx.root },
      )
    : undefined;
  const resolved = base?.status === 0 ? base.stdout.trim() : "";
  if (resolved === "") {
    throw new ConditionError(
      `git.base_commit ${recorded} of bolt ${ctx.bolt} is not a commit of this repository; init refused`,
    );
  }
  const branch = record["branch"];
  const current = await exec(["git", "symbolic-ref", "--short", "-q", "HEAD"], {
    cwd: ctx.root,
  });
  const name = current.status === 0 ? current.stdout.trim() : "";
  if (name === "") {
    throw new ConditionError(
      `HEAD is detached; bolt ${ctx.bolt} records git.base_commit ${short}; init refused`,
    );
  }
  if (typeof branch === "string" && branch !== "" && name !== branch) {
    throw new ConditionError(
      `current branch ${name} differs from git.branch ${branch} of bolt ${ctx.bolt}; init refused`,
    );
  }
  const ancestor = await exec(
    ["git", "merge-base", "--is-ancestor", resolved, "HEAD"],
    { cwd: ctx.root },
  );
  if (ancestor.status !== 0) {
    throw new ConditionError(
      `HEAD ${head.slice(0, 7)} does not descend from git.base_commit ${short} of bolt ${ctx.bolt}; init refused`,
    );
  }
  return resolved;
}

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
  const baseCommit = await initialBaseCommit(ctx);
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
      verifiers: [...selectedRolesOf(config)],
      ...(archived === undefined ? {} : { archived }),
    },
    lines: [
      `base commit: ${baseCommit}`,
      `profile: ${config.profile}`,
      `verifiers: ${selectedRolesOf(config).join(", ")}`,
    ],
  });
}

// EN: Text lines of `status` about the limits; the history line appears only after a budget change.
// RU: Строки `status` о лимитах; строка истории появляется только после изменения бюджета.
function budgetLines(state: LoopState): string[] {
  const limits = limitsOf(state);
  if ("rule_version" in limits) {
    return [
      `limits: single review round (rule_version ${String(limits.rule_version)}), fix passes used ${String(limits.fix_passes_used)} of ${String(limits.max_fix_passes)}`,
    ];
  }
  const history = state.budget_history ?? [];
  const lines = [
    `limits: max_rounds ${String(limits.max_rounds)}, max_extra_rounds ${String(limits.max_extra_rounds)}, extra rounds used ${String(limits.extra_rounds_used)}, effective ${String(limits.effective_max_rounds)}`,
  ];
  if (history.length > 0) {
    lines.push(
      `budget: ${history
        .map(
          (item) =>
            `${item.at} ${item.approved_by} rounds ${String(item.max_rounds.from)}->${String(item.max_rounds.to)}, extra ${String(item.max_extra_rounds.from)}->${String(item.max_extra_rounds.to)}: ${item.reason}`,
        )
        .join("; ")}`,
    );
  }
  return lines;
}

export async function runStatus(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const state = await loadState(ctx);
  const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
  const conflicts = await readConflicts(ctx.paths.conflictsPath, ctx.bolt);
  const sets = workSets(
    ledger,
    (state.selected_for_fix ?? []).flatMap((item) => item.findings),
  );
  const open = openConflicts(conflicts).length;
  const stall = extensionStalled(state, ledger, conflicts);
  // EN: Records written before the decision keys existed are shown as human decisions with level unknown.
  // RU: Записи, сделанные до появления ключей решения, показываются как решения человека с уровнем unknown.
  const checkpoints = Object.fromEntries(
    Object.entries(state.checkpoints).map(([name, approval]) => [
      name,
      { ...approval, ...decisionMarkOf(approval) },
    ]),
  );
  const budgetHistory = (state.budget_history ?? []).map((change) => ({
    ...change,
    ...decisionMarkOf(change),
  }));
  // EN: Snapshots written before the selector was recorded print the roles alone.
  // RU: Снимки, записанные до появления выбравшего, выводят только роли.
  const selector = state.config.verifiers?.roles_selected_by;
  return reply(ctx, state, "status", {
    next: nextCommand(state, stall),
    result: {
      ...(stall === null ? {} : { advanceable: stall }),
      base_commit: state.base_commit,
      checkpoints,
      ...(isSingleRound(state.config.loop)
        ? { fix_passes_used: fixPassesUsed(state) }
        : { extra_rounds_used: extraRoundsUsed(state) }),
      limits: limitsOf(state),
      verifiers: [...selectedRolesOf(state.config)],
      ...(selector === undefined ? {} : { roles_selected_by: selector }),
      budget_history: budgetHistory,
      selected_for_fix: state.selected_for_fix ?? [],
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
      `verifiers: ${selectedRolesOf(state.config).join(", ")}${selector === undefined ? "" : ` (selected by ${selector})`}`,
      ...(stall === null ? [] : [`advanceable: ${stall.reason}`]),
      ...budgetLines(state),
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
      const stall = await readExtensionStall(ctx.paths, state);
      return reply(ctx, state, "phase", {
        lines: [
          `already in phase ${target}`,
          ...(stall === null ? [] : [`advanceable: ${stall.reason}`]),
        ],
        next: nextCommand(state, stall),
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
    let detail: string | undefined;
    if (state.phase === "extending-tests" && target === "reporting") {
      // EN: The extension advances only when nothing is left to extend; otherwise the holds are named.
      // RU: Расширение продвигается, только если расширять нечего; иначе называются удерживающие причины.
      const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
      const conflicts = await readConflicts(ctx.paths.conflictsPath, ctx.bolt);
      const stall = extensionStalled(state, ledger, conflicts);
      if (stall === null) {
        throw new UsageError(
          `phase extending-tests -> reporting is refused while the extension has work: ${extensionHolds(state, ledger, conflicts).join("; ")}`,
        );
      }
      detail = stall.reason;
    }
    const next = moveTo(state, target, nowOf(ctx), "phase", detail);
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
  const recommendation = readRecommendation(cmd, `checkpoint --name ${name}`);
  const approvedBy = approverOf(cmd, recommendation);
  const isReject = cmd.getFlag("reject");
  const artifact = cmd.getString("artifact");
  const expected = cmd.getString("expected-digest");
  if (
    (artifact === undefined) !== (expected === undefined) ||
    (expected !== undefined && !/^[0-9a-f]{64}$/.test(expected)) ||
    (isReject && artifact !== undefined)
  ) {
    throw new UsageError(
      "approval binding requires paired --artifact and --expected-digest (64 lowercase hex); unavailable with --reject",
    );
  }
  const digest: ArtifactDigest | undefined =
    artifact === undefined || expected === undefined
      ? undefined
      : {
          algorithm: "sha256",
          value: expected,
          subject: { kind: "artifact", path: resolve(cmd.cwd, artifact) },
        };
  const reasonOption = cmd.getString("reason");
  if (!isReject && reasonOption !== undefined) {
    throw new UsageError("--reason is valid only together with --reject");
  }
  if (isReject && reasonOption === undefined) {
    throw new UsageError("--reason is required with --reject");
  }
  const reason = isReject ? nonBlank(reasonOption ?? "", "--reason") : "";
  const request = decisionRequest(
    cmd,
    "checkpoint",
    ["--name", name, ...(isReject ? ["--reject"] : [])],
    recommendation,
  );
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    refuseLegacyRecommendation(state, request);
    const required: Record<CheckpointName, Phase> = {
      plan: "planning",
      tests: "locking",
      report: "reporting",
    };
    requirePhase(state, [required[name]], `checkpoint ${name}`);
    if (digest !== undefined) await verifyArtifact(digest);
    const decision = await authorizeGateDecision(ctx, request);
    if (isReject) {
      return rejectCheckpoint(ctx, state, {
        name,
        approvedBy,
        reason,
        decision,
      });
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
    const recommended = recommendationReason(request);
    let next: LoopState = {
      ...state,
      checkpoints: {
        ...state.checkpoints,
        [name]: {
          ...(digest === undefined ? {} : { digest }),
          approved_by: approvedBy,
          at: now,
          ...decision.fields,
          ...recommended,
        },
      },
    };
    next = logEvent(
      next,
      now,
      "checkpoint",
      `${name} approved by ${approvedBy}${recommended.reason === undefined ? "" : ` (${recommended.reason})`}`,
    );
    if (name === "tests") {
      next = moveTo(next, "implementing", now, "checkpoint", "tests approved");
    }
    if (digest !== undefined) await verifyArtifact(digest);
    await recordGateDecision(ctx, decision, { approver: approvedBy, at: now });
    await saveState(ctx, next);
    return reply(ctx, next, "checkpoint", {
      artifacts: [repoPath(ctx, ctx.paths.statePath)],
      result: { checkpoint: name, approved_by: approvedBy },
    });
  });
}

// EN: Message of a caught value.
// RU: Сообщение пойманного значения.
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// EN: Records a rejection. Only CP-B changes the phase: the unapproved lock (if one was written) is archived
// EN: and the bolt returns to `test-authoring`. The red attempt behind the rejected lock stays consumed: the budget
// EN: counter rises by one, while report numbers come from the files on disk so no red report is overwritten.
// RU: Записывает отклонение. Фазу меняет только CP-B: неутвержденная блокировка (если она была записана)
// RU: архивируется, болт возвращается в `test-authoring`. Попытка red за отклоненной блокировкой остается
// RU: израсходованной: счетчик бюджета растет на единицу, а номера отчетов берутся из файлов на диске,
// RU: поэтому ни один отчет red не перезаписывается.
async function rejectCheckpoint(
  ctx: GateContext,
  state: LoopState,
  input: {
    name: CheckpointName;
    approvedBy: string;
    reason: string;
    decision: AuthorizedDecision;
  },
): Promise<CommandOutcome> {
  const { name, approvedBy, reason, decision } = input;
  if (state.checkpoints[name] !== undefined) {
    throw new UsageError(`checkpoint ${name} is already recorded`);
  }
  const now = nowOf(ctx);
  const detail = `${name} rejected by ${approvedBy}: ${reason}`;
  const artifacts = [repoPath(ctx, ctx.paths.statePath)];
  let base = state;
  let target: Phase = state.phase;
  let archived: { from: string; to: string } | null = null;
  if (
    name === "tests" &&
    !state.lock_pending &&
    !existsSync(ctx.paths.lockPath)
  ) {
    throw new ConditionError(
      `lock file ${repoPath(ctx, ctx.paths.lockPath)} is missing; ${name} cannot be rejected`,
    );
  }
  // EN: The decision line precedes every write of the rejection (lock archive, state).
  // RU: Строка решения предшествует каждой записи отклонения (архив блокировки, состояние).
  await recordGateDecision(ctx, decision, { approver: approvedBy, at: now });
  if (name === "tests") {
    const redKey = `red-${String(state.round)}`;
    await mkdir(ctx.paths.gatesDir, { recursive: true });
    base = {
      ...state,
      lock_epoch: 0,
      lock_pending: false,
      attempts: {
        ...state.attempts,
        [redKey]: (state.attempts[redKey] ?? 0) + 1,
      },
    };
    target = "test-authoring";
    if (!state.lock_pending) {
      const prefix = `test-lock-rejected-${String(state.round)}-`;
      const number =
        (await highestNumbered(
          ctx.paths.gatesDir,
          prefix,
          repoPath(ctx, ctx.paths.gatesDir),
        )) + 1;
      const to = join(ctx.paths.gatesDir, `${prefix}${String(number)}.json`);
      await rename(ctx.paths.lockPath, to);
      archived = { from: ctx.paths.lockPath, to };
      artifacts.push(repoPath(ctx, to));
    }
  }
  const next = withHistoryReason(
    moveTo(base, target, now, "checkpoint-rejected", detail, decision.fields),
    recommendationReason(decision.request),
  );
  try {
    await saveState(ctx, next);
  } catch (error) {
    // EN: Restore the lock so that the stored state and the lock file stay consistent.
    // RU: Возвращаем блокировку, чтобы сохраненное состояние и файл блокировки остались согласованными.
    if (archived !== null) {
      try {
        await rename(archived.to, archived.from);
      } catch (restoreError) {
        const archivePath = repoPath(ctx, archived.to);
        throw new StateInvalidError(
          `state save failed (${errorText(error)}) and restore of the lock from ${archivePath} failed (${errorText(restoreError)}); the lock stays in the archive`,
          {
            cause: new AggregateError([error, restoreError], "reject rollback"),
          },
        );
      }
    }
    throw error;
  }
  return reply(ctx, next, "checkpoint", {
    artifacts,
    result: { checkpoint: name, rejected_by: approvedBy, reason },
  });
}
