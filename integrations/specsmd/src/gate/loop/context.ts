// EN: Shared plumbing of the command handlers: repository root, clock, bolt file, state, lock and result building.
// RU: Общая часть обработчиков команд: корень репозитория, часы, файл болта, состояние, блокировка и результат.
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import {
  authorizeDecision,
  decisionLine,
  recommendationFields,
  type DecisionFields,
} from "../../autonomy/decisions.js";
import { HumanDecisionError, RefusedError } from "../../autonomy/errors.js";
import { appendEvent, eventsPath } from "../../autonomy/events.js";
import {
  assertIntentId,
  coordinatorRoot,
  displayPath,
  intentExists,
  resolveLevel,
  resolveProjectLevel,
} from "../../autonomy/level.js";
import {
  classifyGateCommand,
  DECIDERS,
  isRecommendationRecord,
  mayDeclareProcedural,
  RECOMMENDATION_APPROVER,
  RECOMMENDATION_EXCLUSIVE_OPTIONS,
  RECOMMENDATION_OPTION,
  RECOMMENDATION_REASON,
  type AutonomyLevel,
  type BudgetSnapshot,
  type Decider,
  type DecisionKind,
  type GateDecisionCommand,
} from "../../autonomy/rules.js";
import {
  canonical,
  isWithinPath,
  mainWorktree,
  resolveTrustedLevel,
  worktreeKind,
} from "../../autonomy/trusted-root.js";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { AidlcError, GitError, UsageError } from "../../shared/errors.js";
import { EXIT_ERROR, GATE_EXIT } from "../../shared/exit-codes.js";
import { withLock } from "../../shared/fs-atomic.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { showToplevel } from "../../shared/git.js";
import { ConfigError, isSingleRound } from "../tests/config.js";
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

// ---------------------------------------------------------------------------
// EN: Decision records of the human-decision commands (story decision-record).
// RU: Записи решений команд, требующих решения человека (история decision-record).
// ---------------------------------------------------------------------------

// EN: The only kind a gate command may declare with `--declared-kind` (interpretation 6).
// RU: Единственный вид, который команда ворот может объявить через `--declared-kind` (интерпретация 6).
export const DECLARED_KINDS = ["procedural"] as const;

/**
 * EN: The decision line cannot be appended to `events.jsonl` (exit 1); the command writes nothing else.
 * RU: Строку решения нельзя дописать в `events.jsonl` (код 1); команда больше ничего не записывает.
 */
export class DecisionLogError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("decision-log", message, { exitCode: EXIT_ERROR, ...options });
  }
}

// EN: Options `--decided-by`, `--declared-kind`, `--question` and the classification of the command.
// RU: Опции `--decided-by`, `--declared-kind`, `--question` и классификация команды.
export interface DecisionRequest {
  readonly decidedBy: Decider;
  readonly kind: DecisionKind;
  // EN: Command as recorded in the decision line (`checkpoint plan --reject`, `conflict resolve test-wrong`).
  // RU: Команда в строке решения (`checkpoint plan --reject`, `conflict resolve test-wrong`).
  readonly command: string;
  readonly isBudgetRaise: boolean;
  readonly question: string | null;
  // EN: Recorded by recommendation (`--recommendation`): decided by the coordinator under `RECOMMENDATION_RULE`.
  // RU: Записано по рекомендации (`--recommendation`): решение координатора по правилу `RECOMMENDATION_RULE`.
  readonly recommendation: boolean;
}

// EN: Commands whose decision the gate may record by recommendation, by the name used in messages.
// RU: Команды, решение которых ворота могут записать по рекомендации, по имени в сообщениях.
const RECOMMENDATION_FORMS =
  "checkpoint --name plan|tests, resume (without --extra-round and --fix) and conflict resolve --as test-wrong|implementation-wrong";

/**
 * EN: Reads `--recommendation` before anything is read or written. Absent: `false`. Present together with
 * EN: `--approved-by`, `--decided-by` or `--declared-kind`: usage error. Present on a form that `isRecommendationRecord`
 * EN: does not accept (`what` names the command in the message): refused with exit 2, because that decision stays with
 * EN: the human. Otherwise `true`.
 * RU: Читает `--recommendation` до любого чтения и записи. Нет опции: `false`. Вместе с `--approved-by`,
 * RU: `--decided-by` или `--declared-kind`: ошибка использования. Для формы, которую `isRecommendationRecord` не
 * RU: принимает (`what` называет команду в сообщении): отказ с кодом 2, так как это решение остается за человеком.
 * RU: Иначе `true`.
 */
export function readRecommendation(cmd: CommandContext, what: string): boolean {
  if (!cmd.getFlag(RECOMMENDATION_OPTION)) {
    return false;
  }
  const has = (name: string): boolean =>
    cmd.getString(name) !== undefined || cmd.getFlag(name);
  const exclusive = RECOMMENDATION_EXCLUSIVE_OPTIONS.find((name) => has(name));
  if (exclusive !== undefined) {
    throw new UsageError(
      `--${RECOMMENDATION_OPTION} records the decision by the recommendation of the coordinator and cannot be combined with --${exclusive}`,
    );
  }
  if (
    !isRecommendationRecord(
      cmd.command.join(" "),
      (name) => cmd.getString(name),
      has,
    )
  ) {
    throw new UsageError(
      `--${RECOMMENDATION_OPTION} is refused for aidlc-gate ${what}: this decision stays with the human and is recorded with --approved-by <name>; only ${RECOMMENDATION_FORMS} accept a recommendation record`,
    );
  }
  return true;
}

/**
 * EN: The `reason` key of the state records of a decision: `review after bolt end` for a recommendation record, else none.
 * RU: Ключ `reason` записей состояния решения: `review after bolt end` для записи по рекомендации, иначе нет.
 */
export function recommendationReason(
  request: DecisionRequest,
): { reason?: string } {
  return request.recommendation ? { reason: RECOMMENDATION_REASON } : {};
}

/**
 * EN: Adds the `reason` of a recommendation record to the last history entry; the state is returned unchanged otherwise.
 * RU: Добавляет `reason` записи по рекомендации в последнюю запись истории; иначе состояние возвращается без изменений.
 */
export function withHistoryReason(
  state: LoopState,
  reason: { reason?: string },
): LoopState {
  const last = state.history.at(-1);
  if (reason.reason === undefined || last === undefined) {
    return state;
  }
  return {
    ...state,
    history: [...state.history.slice(0, -1), { ...last, ...reason }],
  };
}

/**
 * EN: The approver of a decision: `recommendation` for a recommendation record, otherwise the non-blank `--approved-by`.
 * RU: Утверждающий решения: `recommendation` для записи по рекомендации, иначе непустой `--approved-by`.
 */
export function approverOf(
  cmd: CommandContext,
  recommendation: boolean,
): string {
  return recommendation
    ? RECOMMENDATION_APPROVER
    : nonBlank(cmd.requireString("approved-by"), "--approved-by");
}

/**
 * EN: Refuses a recommendation record for a legacy snapshot (exit 2): such a bolt keeps the decisions of its old loop.
 * RU: Отклоняет запись по рекомендации для снимка прежнего вида (код 2): такой болт сохраняет решения прежнего цикла.
 */
export function refuseLegacyRecommendation(
  state: LoopState,
  request: DecisionRequest,
): void {
  if (request.recommendation && !isSingleRound(state.config.loop)) {
    throw new UsageError(
      `--${RECOMMENDATION_OPTION} is refused: bolt ${state.bolt} runs under the legacy rule of its snapshot (loop.max_rounds without loop.rule_version), which records ${request.command} with --approved-by <name>`,
    );
  }
}

/**
 * EN: Refusal (exit 2) of a request that the single review round removed (`resume --extra-round`, `resume --fix`,
 * EN: `budget`) for a snapshot with `rule_version: 2`; it names the replacement `aidlc-gate fix-pass`.
 * RU: Отказ (код 2) в запросе, который единственный раунд проверки убрал (`resume --extra-round`, `resume --fix`,
 * RU: `budget`), для снимка с `rule_version: 2`; называет замену `aidlc-gate fix-pass`.
 */
export function singleRoundRefusal(bolt: string, what: string): UsageError {
  return new UsageError(
    `${what} is refused: bolt ${bolt} runs the single review round (loop.rule_version 2 of its snapshot), so no round and no round budget can be added; fix confirmed load-bearing findings in the fix pass from phase reporting with aidlc-gate fix-pass --bolt ${bolt} --finding <f-id>[,<f-id>...] --approved-by <name>, and settle the others with aidlc-gate finding accept`,
  );
}

/**
 * EN: Reads the decision options of a human-decision command before anything is read or written. `name` is the
 * EN: command (`GATE_DECISION_COMMANDS`), `args` the options that select its kind (`--name`, `--reject`,
 * EN: `--extra-round`, `--as`). `--declared-kind procedural` needs `--decided-by coordinator` and a command that allows
 * EN: it (resume, conflict resolve test-wrong|implementation-wrong); otherwise exit 2.
 * RU: Читает опции решения команды, требующей решения человека, до любого чтения и записи. `name` - команда
 * RU: (`GATE_DECISION_COMMANDS`), `args` - опции, выбирающие ее вид (`--name`, `--reject`, `--extra-round`, `--as`).
 * RU: `--declared-kind procedural` требует `--decided-by coordinator` и команды, которая его допускает (resume,
 * RU: conflict resolve test-wrong|implementation-wrong); иначе код 2.
 */
export function decisionRequest(
  cmd: CommandContext,
  name: GateDecisionCommand,
  args: readonly string[],
  recommendation = false,
): DecisionRequest {
  const decidedBy = recommendation
    ? "coordinator"
    : (cmd.getString("decided-by") ?? "human");
  if (!(DECIDERS as readonly string[]).includes(decidedBy)) {
    throw new UsageError(
      `invalid value "${decidedBy}" for --decided-by; expected one of ${DECIDERS.join(", ")}`,
    );
  }
  const declared = cmd.getString("declared-kind");
  if (
    declared !== undefined &&
    !(DECLARED_KINDS as readonly string[]).includes(declared)
  ) {
    throw new UsageError(
      `invalid value "${declared}" for --declared-kind; expected one of ${DECLARED_KINDS.join(", ")}`,
    );
  }
  const questionOption = cmd.getString("question");
  const question =
    questionOption === undefined
      ? null
      : nonBlank(questionOption, "--question");
  const classified = classifyGateCommand(name, args);
  if (!classified.ok) {
    throw new UsageError(classified.reason);
  }
  const { value } = classified;
  if (declared !== undefined) {
    if (decidedBy !== "coordinator") {
      throw new UsageError(
        `--declared-kind ${declared} is valid only with --decided-by coordinator`,
      );
    }
    if (!value.isProceduralAllowed) {
      throw new UsageError(
        `--declared-kind ${declared} is valid only for resume and conflict resolve --as test-wrong|implementation-wrong, not for ${value.command}`,
      );
    }
  }
  return {
    decidedBy: decidedBy as Decider,
    kind: declared === undefined ? value.kind : "procedural",
    command: value.command,
    isBudgetRaise: value.isBudgetRaise,
    question,
    recommendation,
  };
}

// EN: An authorised decision: the record fields and where its line goes (`null`: no event line).
// RU: Проверенное решение: поля записи и место его строки (`null`: строки события нет).
export interface AuthorizedDecision {
  readonly request: DecisionRequest;
  readonly fields: DecisionFields;
  readonly log: { readonly root: string; readonly intent: string } | null;
}

// EN: `intent` of `bolt.md`; `null` when the key is absent or empty. A value that is not a kebab-case slug exits 2.
// RU: `intent` из `bolt.md`; `null`, если ключа нет или он пуст. Значение, не являющееся kebab-case, дает код 2.
async function boltIntent(ctx: GateContext): Promise<string | null> {
  const value: unknown = (await readFrontmatter(ctx.paths.boltFile)).get(
    "intent",
  );
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    throw new UsageError(
      `intent of bolt ${ctx.bolt} must be a string, got ${JSON.stringify(value)}`,
    );
  }
  assertIntentId(value);
  return value;
}

/**
 * EN: Event log root of a decision taken in a bolt worktree: the trusted topic worktree, else the main work tree of the
 * EN: repository; never a root whose real path equals the bolt worktree or lies inside it. Without such a root holding
 * EN: the intent the decision is refused (exit 3), so no decision goes unlogged.
 * RU: Корень журнала событий для решения в рабочем дереве болта: доверенное тематическое рабочее дерево, иначе главное
 * RU: рабочее дерево репозитория; никогда не корень, реальный путь которого совпадает с рабочим деревом болта или лежит
 * RU: внутри него. Без такого корня с намерением решение отклоняется (код 3), поэтому ни одно решение не остается без
 * RU: записи.
 */
async function decisionLogRoot(
  ctx: GateContext,
  intent: string,
  trusted: string | null,
): Promise<string> {
  const own = await canonical(ctx.root);
  for (const candidate of [trusted, await mainWorktree(ctx.root)]) {
    if (
      candidate !== null &&
      !isWithinPath(await canonical(candidate), own) &&
      (await intentExists(candidate, intent))
    ) {
      return candidate;
    }
  }
  throw new ConditionError(
    `the decision cannot be logged: neither git.topic_worktree of memory-bank/intents/${intent}/requirements.md at the base commit of the bolt (${trusted ?? "missing or not an existing directory"}) nor the main work tree of the repository holds memory-bank/intents/${intent}; restore a work tree of the topic branch at the path that git.topic_worktree records there, or check the topic branch out in the main work tree, then repeat the decision`,
  );
}

/**
 * EN: Authorises a decision before the command writes anything. The intent comes from `bolt.md`; the level and the
 * EN: event log are read in the coordinator work tree (interpretation 7) at this call (decision-record EC-2). A bolt
 * EN: without intent records a human decision with level `unknown` and no event line, and refuses a coordinator
 * EN: decision; an intent whose directory is absent records a human decision with the project level and no event line,
 * EN: and refuses a coordinator decision. `budget` is read only for a coordinator budget raise. Refusals exit 2 with
 * EN: `<kind> is a human decision at level <level> (rule <rule>)`.
 * RU: Проверяет решение до того, как команда что-либо запишет. Намерение берется из `bolt.md`; уровень и журнал
 * RU: событий читаются в рабочем дереве координатора (интерпретация 7) при этом вызове (decision-record EC-2). Болт без
 * RU: намерения записывает решение человека с уровнем `unknown` без строки события и отклоняет решение координатора;
 * RU: намерение без каталога записывает решение человека с уровнем проекта без строки события и отклоняет решение
 * RU: координатора. `budget` читается только для увеличения бюджета координатором. Отказ - код 2 с
 * RU: `<kind> is a human decision at level <level> (rule <rule>)`.
 */
export async function authorizeGateDecision(
  ctx: GateContext,
  request: DecisionRequest,
  budget?: () => Promise<BudgetSnapshot>,
): Promise<AuthorizedDecision> {
  const intent = await boltIntent(ctx);
  // EN: A recommendation record is allowed at every level, so its level resolves like a human decision.
  // RU: Запись по рекомендации допустима на любом уровне, поэтому ее уровень определяется как у решения человека.
  const byRule = request.decidedBy === "coordinator" && !request.recommendation;
  if (intent === null) {
    return {
      request,
      fields: request.recommendation
        ? recommendationFields(null)
        : authorizeDecision({
            decidedBy: request.decidedBy,
            level: null,
            kind: request.kind,
          }),
      log: null,
    };
  }
  let level: AutonomyLevel | null;
  let log: AuthorizedDecision["log"] = null;
  if ((await worktreeKind(ctx.root)).kind !== "other") {
    // EN: In a bolt worktree (or one that may be) the level comes from the topic, never from files the worker can edit
    // EN: (runner-plan PC-5).
    // RU: В рабочем дереве болта (или возможно болта) уровень берется из темы, а не из файлов, которые может менять
    // RU: рабочий (runner-plan PC-5).
    const trusted = await resolveTrustedLevel(ctx.root, intent);
    if (trusted.status === "fail-closed") {
      if (byRule) {
        throw new HumanDecisionError(
          `a ${request.kind} decision by the coordinator needs a trusted autonomy level of intent ${intent}: ${trusted.reason}`,
          null,
        );
      }
      level = null;
    } else {
      level = trusted.level;
    }
    log = {
      root: await decisionLogRoot(
        ctx,
        intent,
        trusted.status === "trusted" ? trusted.coordinatorRoot : null,
      ),
      intent,
    };
  } else {
    const root = await coordinatorRoot(ctx.root, intent);
    if (await intentExists(root, intent)) {
      level = (await resolveLevel(root, intent)).level;
      log = { root, intent };
    } else if (byRule) {
      throw new HumanDecisionError(
        `a ${request.kind} decision by the coordinator needs the autonomy level of intent ${intent}, and memory-bank/intents/${intent} does not exist in ${root}`,
        null,
      );
    } else {
      level = (await resolveProjectLevel(root)).level;
    }
  }
  if (request.recommendation) {
    return { request, fields: recommendationFields(level), log };
  }
  if (
    request.decidedBy === "coordinator" &&
    request.kind === "procedural" &&
    !mayDeclareProcedural(
      { isProceduralAllowed: true, isBudgetRaise: request.isBudgetRaise },
      level,
    )
  ) {
    throw new RefusedError(
      `a budget raise (${request.command}) cannot be declared procedural at level ${level ?? "unknown"}; below autonomous it is a human decision`,
    );
  }
  const snapshot =
    request.decidedBy === "coordinator" &&
    request.isBudgetRaise &&
    budget !== undefined
      ? await budget()
      : undefined;
  const fields = authorizeDecision({
    decidedBy: request.decidedBy,
    level,
    kind: request.kind,
    ...(snapshot === undefined ? {} : { budget: snapshot }),
  });
  return { request, fields, log };
}

/**
 * EN: Appends the `decision` line of an authorised decision to `events.jsonl` of the coordinator work tree; nothing
 * EN: when the decision has no event log. Runs before the state write: a failure exits 1 and nothing else is written.
 * RU: Дописывает строку `decision` проверенного решения в `events.jsonl` рабочего дерева координатора; ничего, если у
 * RU: решения нет журнала. Выполняется до записи состояния: сбой дает код 1, и больше ничего не записывается.
 */
export async function recordGateDecision(
  ctx: GateContext,
  decision: AuthorizedDecision,
  input: { approver: string; at: string },
): Promise<void> {
  if (decision.log === null) {
    return;
  }
  const { root, intent } = decision.log;
  const line = decisionLine({
    intent,
    bolt: ctx.bolt,
    kind: decision.request.kind,
    command: decision.request.command,
    fields: decision.fields,
    approver: input.approver,
    question: decision.request.question,
    at: input.at,
    ...(decision.request.recommendation
      ? { reason: RECOMMENDATION_REASON }
      : {}),
  });
  try {
    await appendEvent(root, intent, { ...line });
  } catch (error) {
    const path = displayPath(ctx.root, eventsPath(root, intent));
    throw new DecisionLogError(
      `append decision ${line.id} to ${path}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}
