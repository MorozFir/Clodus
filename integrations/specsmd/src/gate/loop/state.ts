// EN: Construction, validation and persistence of `verification/state.json`.
// RU: Создание, проверка и хранение `verification/state.json`.
import { isArtifactDigest } from "../../run/questions/artifact.js";
import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { RECORDED_LEVELS } from "../../autonomy/decisions.js";
import { DECIDERS } from "../../autonomy/rules.js";
import { AidlcError } from "../../shared/errors.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { canonicalJson } from "../tests/canonical-json.js";
import { isSingleRound, parseSnapshot } from "../tests/config.js";
import { ROLE_ID_PATTERN } from "../verifiers/registry.js";
import { isRecord, Shape } from "../tests/shape.js";
import type { EffectiveConfig } from "../tests/types.js";
import {
  CHECKPOINT_NAMES,
  DECISION_MARK_KEYS,
  ESCALATION_KINDS,
  LOOP_STATE_SCHEMA,
  OUTPUT_STATUSES,
  PHASES,
  type BudgetChange,
  type DecisionMark,
  type FixSelection,
  type LoopState,
  type Phase,
} from "./types.js";

/**
 * EN: `state.json` is unreadable or violates its schema, so it was changed outside the gate. Exit code 4.
 * RU: `state.json` нечитаем или нарушает схему, значит изменен вне ворот. Код 4.
 */
export class StateInvalidError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("state-invalid", message, { exitCode: 4, ...options });
  }
}

export function createState(input: {
  bolt: string;
  baseCommit: string;
  config: EffectiveConfig;
  now: string;
}): LoopState {
  // EN: The counter follows the rule of the snapshot: fix passes for the single review round, extra rounds otherwise.
  // RU: Счетчик следует правилу снимка: проходы исправлений для единственного раунда проверки, иначе доп. раунды.
  const counter = isSingleRound(input.config.loop)
    ? { fix_passes_used: 0 }
    : { extra_rounds_used: 0 };
  return {
    schema: LOOP_STATE_SCHEMA,
    bolt: input.bolt,
    phase: "planning",
    round: 0,
    base_commit: input.baseCommit,
    created: input.now,
    updated: input.now,
    config: input.config,
    ...counter,
    attempts: {},
    checkpoints: {},
    last_red: null,
    last_red_pass: null,
    last_green: null,
    lock_pending: false,
    lock_epoch: 0,
    pending_outputs: {},
    round_stats: [],
    escalation: null,
    abort: null,
    history: [{ at: input.now, event: "init", to: "planning" }],
  };
}

const STATE_KEYS = [
  "schema",
  "bolt",
  "phase",
  "round",
  "base_commit",
  "created",
  "updated",
  "config",
  "attempts",
  "checkpoints",
  "last_red",
  "last_red_pass",
  "last_green",
  "lock_pending",
  "lock_epoch",
  "pending_outputs",
  "round_stats",
  "escalation",
  "abort",
  "history",
];
const OPTIONAL_STATE_KEYS = [
  "budget_history",
  "selected_for_fix",
  "extra_rounds_used",
  "fix_passes_used",
];
const LIMIT_CHANGE_KEYS = ["from", "to"];
const BUDGET_KEYS = [
  "at",
  "approved_by",
  "reason",
  "max_rounds",
  "max_extra_rounds",
];
const SELECTION_KEYS = ["round", "findings", "approved_by", "at"];
const APPROVAL_KEYS = ["approved_by", "at"];
const GATE_REF_KEYS = [
  "round",
  "attempt",
  "ok",
  "exit_code",
  "path",
  "reviewed_tree",
  "created",
];
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// EN: Checks the optional decision keys of a record: all three or none, `decided_by` and `level` from their lists.
// RU: Проверяет необязательные ключи решения записи: все три или ни одного, `decided_by` и `level` из своих списков.
export function checkDecisionMark(
  shape: Shape,
  record: Readonly<Record<string, unknown>>,
  path: string,
): void {
  const present = DECISION_MARK_KEYS.filter((key) => record[key] !== undefined);
  if (present.length === 0) {
    return;
  }
  if (present.length !== DECISION_MARK_KEYS.length) {
    shape.fail(path, `needs all of ${DECISION_MARK_KEYS.join(", ")} or none`);
    return;
  }
  shape.oneOf(record["decided_by"], `${path}.decided_by`, DECIDERS);
  shape.oneOf(record["level"], `${path}.level`, RECORDED_LEVELS);
  shape.string(record["rule"], `${path}.rule`);
}

// EN: The optional `reason` of a recommendation record: a non-empty string when present.
// RU: Необязательная `reason` записи по рекомендации: непустая строка, если задана.
function optionalReason(
  shape: Shape,
  record: Readonly<Record<string, unknown>>,
  path: string,
): void {
  if (record["reason"] !== undefined) {
    shape.string(record["reason"], `${path}.reason`);
  }
}

function approval(shape: Shape, value: unknown, path: string): void {
  const record = shape.object(value, path, [
    ...APPROVAL_KEYS,
    ...DECISION_MARK_KEYS,
    "reason",
    "digest",
  ]);
  if (record !== null) {
    shape.required(record, APPROVAL_KEYS, path);
    if ("digest" in record && !isArtifactDigest(record["digest"]))
      shape.fail(`${path}.digest`, "invalid artifact digest");
    shape.string(record["approved_by"], `${path}.approved_by`);
    shape.string(record["at"], `${path}.at`);
    checkDecisionMark(shape, record, path);
    optionalReason(shape, record, path);
  }
}

function gateRef(shape: Shape, value: unknown, path: string): void {
  if (value === null) {
    return;
  }
  const record = shape.object(value, path, GATE_REF_KEYS);
  if (record === null) {
    return;
  }
  shape.required(record, GATE_REF_KEYS, path);
  shape.integer(record["round"], `${path}.round`, 0);
  shape.integer(record["attempt"], `${path}.attempt`, 1);
  if (typeof record["ok"] !== "boolean") {
    shape.fail(`${path}.ok`, "must be a boolean");
  }
  shape.integer(record["exit_code"], `${path}.exit_code`, 0);
  shape.string(record["path"], `${path}.path`);
  if (record["reviewed_tree"] !== null) {
    shape.string(record["reviewed_tree"], `${path}.reviewed_tree`);
  }
  shape.string(record["created"], `${path}.created`);
}

function limitChange(shape: Shape, value: unknown, path: string): void {
  const record = shape.object(value, path, LIMIT_CHANGE_KEYS);
  if (record !== null) {
    shape.required(record, LIMIT_CHANGE_KEYS, path);
    shape.integer(record["from"], `${path}.from`, 0);
    shape.integer(record["to"], `${path}.to`, 0);
  }
}

function budgetChange(shape: Shape, value: unknown, path: string): void {
  const record = shape.object(value, path, [
    ...BUDGET_KEYS,
    ...DECISION_MARK_KEYS,
  ]);
  if (record === null) {
    return;
  }
  shape.required(record, BUDGET_KEYS, path);
  checkDecisionMark(shape, record, path);
  shape.string(record["at"], `${path}.at`);
  shape.string(record["approved_by"], `${path}.approved_by`);
  shape.string(record["reason"], `${path}.reason`);
  limitChange(shape, record["max_rounds"], `${path}.max_rounds`);
  limitChange(shape, record["max_extra_rounds"], `${path}.max_extra_rounds`);
}

function fixSelection(shape: Shape, value: unknown, path: string): void {
  const record = shape.object(value, path, SELECTION_KEYS);
  if (record === null) {
    return;
  }
  shape.required(record, SELECTION_KEYS, path);
  shape.integer(record["round"], `${path}.round`, 1);
  shape.strings(record["findings"], `${path}.findings`);
  shape.string(record["approved_by"], `${path}.approved_by`);
  shape.string(record["at"], `${path}.at`);
}

function pendingOutput(shape: Shape, value: unknown, path: string): void {
  const keys = [
    "role",
    "round",
    "output",
    "finding",
    "lens",
    "hook_blocks",
    "status",
  ];
  const record = shape.object(value, path, keys);
  if (record === null) {
    return;
  }
  shape.required(
    record,
    ["role", "round", "output", "hook_blocks", "status"],
    path,
  );
  const outputRole = record["role"];
  if (
    outputRole !== "refuter" &&
    !(typeof outputRole === "string" && ROLE_ID_PATTERN.test(outputRole))
  ) {
    shape.fail(`${path}.role`, "must be refuter or a verifier role id");
  }
  shape.integer(record["round"], `${path}.round`, 1);
  shape.string(record["output"], `${path}.output`);
  if (record["finding"] !== undefined) {
    shape.string(record["finding"], `${path}.finding`);
  }
  if (record["lens"] !== undefined) {
    shape.string(record["lens"], `${path}.lens`);
  }
  shape.integer(record["hook_blocks"], `${path}.hook_blocks`, 0);
  shape.oneOf(record["status"], `${path}.status`, OUTPUT_STATUSES);
}

function escalation(shape: Shape, value: unknown, path: string): void {
  if (value === null) {
    return;
  }
  const keys = ["kind", "reasons", "summary", "at", "resume_phase", "counter"];
  const record = shape.object(value, path, keys);
  if (record === null) {
    return;
  }
  shape.required(
    record,
    ["kind", "reasons", "summary", "at", "resume_phase"],
    path,
  );
  shape.oneOf(record["kind"], `${path}.kind`, ESCALATION_KINDS);
  shape.strings(record["reasons"], `${path}.reasons`);
  if (typeof record["summary"] !== "string") {
    shape.fail(`${path}.summary`, "must be a string");
  }
  shape.string(record["at"], `${path}.at`);
  shape.oneOf(record["resume_phase"], `${path}.resume_phase`, PHASES);
  if (record["counter"] !== undefined) {
    shape.string(record["counter"], `${path}.counter`);
  }
}

function roundStat(shape: Shape, value: unknown, path: string): void {
  const keys = [
    "round",
    "load_bearing",
    "repro_required",
    "decision",
    "reasons",
  ];
  const record = shape.object(value, path, keys);
  if (record === null) {
    return;
  }
  shape.required(record, ["round", "load_bearing", "repro_required"], path);
  shape.integer(record["round"], `${path}.round`, 1);
  shape.integer(record["load_bearing"], `${path}.load_bearing`, 0);
  shape.integer(record["repro_required"], `${path}.repro_required`, 0);
  if (record["decision"] !== undefined) {
    shape.oneOf(record["decision"], `${path}.decision`, [
      "done",
      "fix",
      "escalate",
    ]);
  }
  if (record["reasons"] !== undefined) {
    shape.strings(record["reasons"], `${path}.reasons`);
  }
}

function historyEntry(shape: Shape, value: unknown, path: string): void {
  const keys = [
    "at",
    "event",
    "from",
    "to",
    "detail",
    ...DECISION_MARK_KEYS,
    "reason",
  ];
  const record = shape.object(value, path, keys);
  if (record === null) {
    return;
  }
  shape.required(record, ["at", "event"], path);
  checkDecisionMark(shape, record, path);
  optionalReason(shape, record, path);
  shape.string(record["at"], `${path}.at`);
  shape.string(record["event"], `${path}.event`);
  for (const key of ["from", "to"]) {
    if (record[key] !== undefined) {
      shape.oneOf(record[key], `${path}.${key}`, PHASES);
    }
  }
  if (record["detail"] !== undefined && typeof record["detail"] !== "string") {
    shape.fail(`${path}.detail`, "must be a string");
  }
}

/**
 * EN: Counters of the rule of the snapshot: a legacy snapshot needs `extra_rounds_used` and has no `fix_passes_used`;
 * EN: a snapshot of the single review round may carry `fix_passes_used` (and an unused `extra_rounds_used`).
 * RU: Счетчики правила снимка: снимку прежнего вида нужен `extra_rounds_used` и не нужен `fix_passes_used`; снимок
 * RU: единственного раунда проверки может нести `fix_passes_used` (и неиспользуемый `extra_rounds_used`).
 */
function roundCounters(
  shape: Shape,
  state: Readonly<Record<string, unknown>>,
  config: EffectiveConfig | null,
): void {
  const single = config !== null && isSingleRound(config.loop);
  if (state["extra_rounds_used"] !== undefined) {
    shape.integer(state["extra_rounds_used"], "extra_rounds_used", 0);
  } else if (!single) {
    shape.fail("$.extra_rounds_used", "is required");
  }
  if (state["fix_passes_used"] === undefined) {
    return;
  }
  if (config !== null && !single) {
    shape.fail(
      "fix_passes_used",
      "is valid only with loop.rule_version 2 (single review round)",
    );
    return;
  }
  shape.integer(state["fix_passes_used"], "fix_passes_used", 0);
}

function recordOf(
  shape: Shape,
  value: unknown,
  path: string,
  each: (item: unknown, itemPath: string) => void,
): void {
  if (!isRecord(value)) {
    shape.fail(path, "must be an object");
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    each(item, `${path}.${key}`);
  }
}

/**
 * EN: List of problems; an empty list means the value is a valid `aidlc-loop-state/v1`.
 * RU: Список проблем; пустой список означает корректный `aidlc-loop-state/v1`.
 */
export function validateLoopState(value: unknown): string[] {
  const shape = new Shape();
  const state = shape.object(value, "$", [
    ...STATE_KEYS,
    ...OPTIONAL_STATE_KEYS,
  ]);
  if (state === null) {
    return shape.issues;
  }
  shape.required(state, STATE_KEYS, "$");
  if (state["budget_history"] !== undefined) {
    shape.array(state["budget_history"], "budget_history", (item, path) => {
      budgetChange(shape, item, path);
    });
  }
  if (state["selected_for_fix"] !== undefined) {
    shape.array(state["selected_for_fix"], "selected_for_fix", (item, path) => {
      fixSelection(shape, item, path);
    });
  }
  shape.oneOf(state["schema"], "schema", [LOOP_STATE_SCHEMA]);
  shape.string(state["bolt"], "bolt", KEBAB);
  shape.oneOf(state["phase"], "phase", PHASES);
  shape.integer(state["round"], "round", 0);
  shape.string(state["base_commit"], "base_commit");
  shape.string(state["created"], "created");
  shape.string(state["updated"], "updated");
  let config: EffectiveConfig | null = null;
  if (state["config"] !== undefined) {
    try {
      config = parseSnapshot(canonicalJson(state["config"]));
    } catch (error) {
      shape.fail("config", error instanceof Error ? error.message : "invalid");
    }
  }
  roundCounters(shape, state, config);
  recordOf(shape, state["attempts"], "attempts", (item, path) => {
    shape.integer(item, path, 0);
  });
  const checkpoints = shape.object(
    state["checkpoints"],
    "checkpoints",
    CHECKPOINT_NAMES,
  );
  if (checkpoints !== null) {
    for (const [name, item] of Object.entries(checkpoints)) {
      approval(shape, item, `checkpoints.${name}`);
    }
  }
  for (const key of ["last_red", "last_red_pass", "last_green"]) {
    gateRef(shape, state[key], key);
  }
  for (const key of ["lock_pending"]) {
    if (typeof state[key] !== "boolean") {
      shape.fail(key, "must be a boolean");
    }
  }
  shape.integer(state["lock_epoch"], "lock_epoch", 0);
  recordOf(shape, state["pending_outputs"], "pending_outputs", (item, path) => {
    pendingOutput(shape, item, path);
  });
  shape.array(state["round_stats"], "round_stats", (item, path) => {
    roundStat(shape, item, path);
  });
  escalation(shape, state["escalation"], "escalation");
  if (state["abort"] !== null) {
    const keys = ["reason", "approved_by", "at"];
    const abort = shape.object(state["abort"], "abort", [
      ...keys,
      ...DECISION_MARK_KEYS,
    ]);
    if (abort !== null) {
      shape.required(abort, keys, "abort");
      for (const key of keys) {
        shape.string(abort[key], `abort.${key}`);
      }
      checkDecisionMark(shape, abort, "abort");
    }
  }
  shape.array(state["history"], "history", (item, path) => {
    historyEntry(shape, item, path);
  });
  return shape.issues;
}

function isMissing(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}

export async function readLoopState(path: string): Promise<LoopState> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (cause) {
    throw new StateInvalidError(
      isMissing(cause)
        ? `loop state ${path} does not exist`
        : `loop state ${path} cannot be read`,
      { cause },
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (cause) {
    throw new StateInvalidError(`loop state ${path} is not valid JSON`, {
      cause,
    });
  }
  const issues = validateLoopState(raw);
  if (issues.length > 0) {
    throw new StateInvalidError(
      `loop state ${path} violates its schema: ${issues.slice(0, 3).join("; ")}`,
    );
  }
  const loaded = raw as LoopState;
  return {
    ...loaded,
    budget_history: loaded.budget_history ?? ([] as BudgetChange[]),
    selected_for_fix: loaded.selected_for_fix ?? ([] as FixSelection[]),
  };
}

export async function writeLoopState(
  path: string,
  state: LoopState,
): Promise<void> {
  const issues = validateLoopState(state);
  if (issues.length > 0) {
    throw new StateInvalidError(
      `refusing to write an invalid loop state: ${issues.slice(0, 3).join("; ")}`,
    );
  }
  await mkdir(dirname(path), { recursive: true });
  await writeAtomic(path, canonicalJson(state));
}

// EN: Returns a copy with the new phase, a history entry and a fresh `updated`; `mark` adds the decision keys.
// RU: Возвращает копию с новой фазой, записью в истории и обновленным `updated`; `mark` добавляет ключи решения.
export function moveTo(
  state: LoopState,
  to: Phase,
  at: string,
  event: string,
  detail?: string,
  mark?: DecisionMark,
): LoopState {
  return {
    ...state,
    phase: to,
    updated: at,
    history: [
      ...state.history,
      {
        at,
        event,
        from: state.phase,
        to,
        ...(detail === undefined ? {} : { detail }),
        ...(mark ?? {}),
      },
    ],
  };
}

// EN: Returns a copy with one history entry appended; `mark` adds the decision keys.
// RU: Возвращает копию с одной дописанной записью истории; `mark` добавляет ключи решения.
export function logEvent(
  state: LoopState,
  at: string,
  event: string,
  detail?: string,
  mark?: DecisionMark,
): LoopState {
  return {
    ...state,
    updated: at,
    history: [
      ...state.history,
      {
        at,
        event,
        ...(detail === undefined ? {} : { detail }),
        ...(mark ?? {}),
      },
    ],
  };
}

// EN: Round limits of a legacy snapshot.
// RU: Лимиты раундов снимка прежнего вида.
export interface LegacyLimits {
  max_rounds: number;
  max_extra_rounds: number;
  extra_rounds_used: number;
  effective_max_rounds: number;
}

// EN: Limits of a snapshot of the single review round.
// RU: Лимиты снимка единственного раунда проверки.
export interface SingleRoundLimits {
  rule_version: number;
  review_rounds: 1;
  max_fix_passes: number;
  fix_passes_used: number;
}

export type LoopLimitsView = LegacyLimits | SingleRoundLimits;

// EN: Fix passes used by a snapshot of the single review round (0 when the key is absent).
// RU: Израсходованные проходы исправлений снимка единственного раунда проверки (0, если ключа нет).
export function fixPassesUsed(state: LoopState): number {
  return state.fix_passes_used ?? 0;
}

// EN: Extra rounds granted to a legacy snapshot (0 when the key is absent).
// RU: Дополнительные раунды, выданные снимку прежнего вида (0, если ключа нет).
export function extraRoundsUsed(state: LoopState): number {
  return state.extra_rounds_used ?? 0;
}

// EN: Effective limits of the bolt: for a legacy snapshot the configured round limits plus the extra rounds granted so
// EN: far; for the single review round the one review round and the fix passes.
// RU: Действующие лимиты болта: для снимка прежнего вида настроенные лимиты раундов плюс выданные дополнительные
// RU: раунды; для единственного раунда проверки один раунд проверки и проходы исправлений.
export function limitsOf(state: LoopState): LoopLimitsView {
  const { loop } = state.config;
  if (isSingleRound(loop)) {
    return {
      rule_version: loop.rule_version,
      review_rounds: 1,
      max_fix_passes: loop.max_fix_passes,
      fix_passes_used: fixPassesUsed(state),
    };
  }
  const used = extraRoundsUsed(state);
  return {
    max_rounds: loop.max_rounds,
    max_extra_rounds: loop.max_extra_rounds,
    extra_rounds_used: used,
    effective_max_rounds: loop.max_rounds + used,
  };
}
