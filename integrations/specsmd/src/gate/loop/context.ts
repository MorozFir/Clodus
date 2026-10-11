// EN: Shared plumbing of the command handlers: repository root, clock, bolt file, state, lock and result building.
// RU: Общая часть обработчиков команд: корень репозитория, часы, файл болта, состояние, блокировка и результат.
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { AidlcError, GitError, UsageError } from "../../shared/errors.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { withLock } from "../../shared/fs-atomic.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { showToplevel } from "../../shared/git.js";
import { ConfigError } from "../tests/config.js";
import { boltPaths, toRepoPath, type BoltPaths } from "./paths.js";
import { nextCommand } from "./phases.js";
import { moveTo, readLoopState, writeLoopState } from "./state.js";
import {
  VERIFIED_BOLT_TYPE,
  type Escalation,
  type LoopState,
  type Phase,
} from "./types.js";

export type Clock = () => Date;

/**
 * EN: A gate condition is not met (exit 3), for example a dirty work tree at `init`.
 * RU: Условие ворот не выполнено (код 3), например грязное рабочее дерево при `init`.
 */
export class ConditionError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("condition-not-met", message, {
      exitCode: GATE_EXIT.FAIL,
      ...options,
    });
  }
}

export interface GateContext {
  readonly root: string;
  readonly bolt: string;
  readonly paths: BoltPaths;
  readonly cmd: CommandContext;
  readonly clock: Clock;
}

// EN: ISO 8601 with seconds precision.
// RU: ISO 8601 с точностью до секунд.
export function stamp(clock: Clock): string {
  return clock()
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");
}

export function nowOf(ctx: GateContext): string {
  return stamp(ctx.clock);
}

export async function openContext(
  cmd: CommandContext,
  clock: Clock,
): Promise<GateContext> {
  const bolt = cmd.requireString("bolt");
  let root: string;
  try {
    root = await showToplevel(cmd.cwd);
  } catch (error) {
    if (error instanceof GitError) {
      throw new ConfigError(
        "aidlc-gate must run inside a git work tree of the repository",
        { cause: error },
      );
    }
    throw error;
  }
  return { root, bolt, paths: boltPaths(root, bolt), cmd, clock };
}

/**
 * EN: The `type` of `bolt.md`; a missing bolt is a usage error.
 * RU: Поле `type` файла `bolt.md`; отсутствие болта - ошибка использования.
 */
export async function readBoltType(ctx: GateContext): Promise<string | null> {
  requireBoltFile(ctx);
  const type = (await readFrontmatter(ctx.paths.boltFile)).get("type");
  return typeof type === "string" ? type : null;
}

export async function requireVerifiedBolt(ctx: GateContext): Promise<void> {
  const type = await readBoltType(ctx);
  if (type !== VERIFIED_BOLT_TYPE) {
    throw new UsageError(
      `bolt ${ctx.bolt} has type ${type ?? "(none)"}; aidlc-gate works only with ${VERIFIED_BOLT_TYPE}`,
    );
  }
}

export async function loadState(ctx: GateContext): Promise<LoopState> {
  if (!existsSync(ctx.paths.statePath)) {
    await requireVerifiedBolt(ctx);
    throw new UsageError(
      `bolt ${ctx.bolt} is not initialized; run aidlc-gate init --bolt ${ctx.bolt}`,
    );
  }
  return readLoopState(ctx.paths.statePath);
}

export async function saveState(
  ctx: GateContext,
  state: LoopState,
): Promise<void> {
  await writeLoopState(ctx.paths.statePath, state);
}

const DEFAULT_LOCK_TIMEOUT_MS = 10_000;

function requireBoltFile(ctx: GateContext): void {
  if (!existsSync(ctx.paths.boltFile)) {
    throw new UsageError(
      `bolt ${ctx.bolt} does not exist: ${toRepoPath(ctx.root, ctx.paths.boltFile)} not found`,
    );
  }
}

/**
 * EN: Runs `fn` while holding `verification/.lock`; the wait is `AIDLC_GATE_LOCK_TIMEOUT_MS` (default 10 s). The bolt
 * EN: must exist: the lock directory is not created for an unknown id.
 * RU: Выполняет `fn` под `verification/.lock`; ожидание задается `AIDLC_GATE_LOCK_TIMEOUT_MS` (по умолчанию 10 с). Болт
 * RU: должен существовать: каталог блокировки для неизвестного идентификатора не создается.
 */
export async function locked<T>(
  ctx: GateContext,
  fn: () => Promise<T>,
): Promise<T> {
  requireBoltFile(ctx);
  const configured = Number(ctx.cmd.env["AIDLC_GATE_LOCK_TIMEOUT_MS"]);
  const timeoutMs =
    Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_LOCK_TIMEOUT_MS;
  return withLock(ctx.paths.verificationDir, fn, { timeoutMs });
}

export function requirePhase(
  state: LoopState,
  allowed: readonly Phase[],
  action: string,
): void {
  if (!allowed.includes(state.phase)) {
    throw new UsageError(
      `${action} is not allowed in phase ${state.phase}; allowed: ${allowed.join(", ")}`,
    );
  }
}

export function nonBlank(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") {
    throw new UsageError(`${label} must not be blank`);
  }
  return trimmed;
}

export function repoPath(ctx: GateContext, absolute: string): string {
  return toRepoPath(ctx.root, absolute);
}

export interface Reply {
  readonly exitCode?: number;
  readonly result?: Readonly<Record<string, unknown>>;
  // EN: Extra lines for the plain output before `next:`.
  // RU: Дополнительные строки обычного вывода перед `next:`.
  readonly lines?: readonly string[];
  readonly artifacts?: readonly string[];
  readonly next?: string | null;
}

/**
 * EN: Builds the outcome of a command: `bolt`, `phase`, `round`, `next` and `artifacts` always, plus the extras.
 * RU: Формирует итог команды: всегда `bolt`, `phase`, `round`, `next` и `artifacts`, плюс дополнения.
 */
export function reply(
  ctx: GateContext,
  state: LoopState,
  command: string,
  extra: Reply = {},
): CommandOutcome {
  const next = extra.next === undefined ? nextCommand(state) : extra.next;
  const text = [
    `${command}: ${state.bolt} is in phase ${state.phase}`,
    ...(extra.lines ?? []),
    ...(next === null ? [] : [`next: ${next}`]),
  ].join("\n");
  return {
    ...(extra.exitCode === undefined ? {} : { exitCode: extra.exitCode }),
    result: {
      bolt: ctx.bolt,
      phase: state.phase,
      round: state.round,
      next,
      artifacts: [...(extra.artifacts ?? [])],
      ...(extra.result ?? {}),
    },
    text,
  };
}

/**
 * EN: Hands the loop to a human: phase `awaiting-human` with the escalation record and the phase to continue in.
 * RU: Передает цикл человеку: фаза `awaiting-human` с записью эскалации и фазой для продолжения.
 */
export function escalated(
  state: LoopState,
  at: string,
  input: Omit<Escalation, "at" | "resume_phase"> & { resume_phase?: Phase },
): LoopState {
  const escalation: Escalation = {
    ...input,
    at,
    resume_phase: input.resume_phase ?? state.phase,
  };
  return {
    ...moveTo(
      state,
      "awaiting-human",
      at,
      "escalate",
      input.reasons.join(", "),
    ),
    escalation,
  };
}

/**
 * EN: The `--round` option as a positive integer.
 * RU: Опция `--round` как положительное целое.
 */
export function requireRound(cmd: CommandContext): number {
  const text = cmd.requireString("round");
  const round = Number(text);
  if (!Number.isInteger(round) || round < 1) {
    throw new UsageError(`--round must be a positive integer, got "${text}"`);
  }
  return round;
}

// EN: Highest number N among files `<prefix>N.json` in the directory; 0 when there are none or the directory is absent.
// EN: Any other read failure becomes a ConditionError naming `shown` (the repo-relative directory, default `dir`).
// RU: Наибольший номер N среди файлов `<prefix>N.json` каталога; 0, если таких файлов нет или каталога нет.
// RU: Любой другой сбой чтения становится ConditionError с именем `shown` (каталог относительно репозитория, по умолчанию `dir`).
export async function highestNumbered(
  dir: string,
  prefix: string,
  shown: string = dir,
): Promise<number> {
  let files: string[];
  try {
    files = await readdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return 0;
    }
    throw new ConditionError(`gate reports directory ${shown} cannot be read`, {
      cause: error,
    });
  }
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escaped}(\\d+)\\.json$`);
  let highest = 0;
  for (const file of files) {
    const found = pattern.exec(file);
    if (found?.[1] !== undefined) {
      highest = Math.max(highest, Number(found[1]));
    }
  }
  return highest;
}
