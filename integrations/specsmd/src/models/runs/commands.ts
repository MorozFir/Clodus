import { evaluateCapturedCost } from "../../run/cost/warning.js";
// EN: Commands `aidlc-models record`, `summary` and `report` (design 8; decisions D2-D6, D8, D10-D13).
// RU: Команды `aidlc-models record`, `summary` и `report` (дизайн 8; решения D2-D6, D8, D10-D13).
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import {
  boltPaths,
  contextFor,
  loadLayers,
  relativeTo,
} from "../cli/context.js";
import { ModelsInputError } from "../cli/errors.js";
import { ModelConfigError } from "../config/errors.js";
import { TIERS, isTier, type Tier } from "../config/scales.js";
import { auditLogEnabled } from "../../shared/audit-log.js";
import { boltSources, intentSources } from "../report/collect.js";
import { buildReport, renderReport } from "../report/report.js";
import { tierCandidates } from "../resolve/availability.js";
import { chooseClient, effectiveProfile } from "../resolve/resolve.js";
import { assignedFields, clipNote, composeRecord } from "./assemble.js";
import { appendRunRecord, readRunRecords, runsFileFor } from "./log.js";
import { readOrcaUsage } from "./orca.js";
import { writeBoltSummary } from "./summary.js";
import { parseTarget } from "./target.js";
import type {
  Executor,
  FailureKind,
  GateResult,
  Outcome,
  CachedUsage,
} from "./types.js";

// EN: Fields of the record that an input file may carry; any other key is a rejected field.
// RU: Поля записи, которые может нести входной файл; любой другой ключ - отвергаемое поле.
const INPUT_FIELDS: readonly string[] = [
  "usage",
  "observed_model",
  "notes",
  "gate",
  "failure",
  "outcome",
];

// EN: Keys the command computes itself; an input file must not set them.
// RU: Ключи, которые команда вычисляет сама; входной файл не должен их задавать.
const COMPUTED_FIELDS: readonly string[] = [
  "ts",
  "stage",
  "bolt",
  "intent",
  "client",
  "executor",
  "tier",
  "model",
  "effort",
  "complexity",
  "provenance",
  "cost_usd",
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// EN: Current time in UTC without fractions of a second.
// RU: Текущее время в UTC без долей секунды.
const nowUtc = (): string => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// EN: A non-negative integer option; anything else is a `ModelsInputError`.
// RU: Опция - неотрицательное целое; иное - `ModelsInputError`.
function countOption(
  context: CommandContext,
  name: string,
): number | undefined {
  const text = context.getString(name);
  if (text === undefined) {
    return undefined;
  }
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) {
    throw new ModelsInputError(
      `--${name} must be a non-negative integer, got ${JSON.stringify(text)}`,
    );
  }
  return Number(text);
}

// EN: Content of `--input`: a JSON object; a missing or invalid file is a `ModelConfigError`.
// RU: Содержимое `--input`: JSON-объект; отсутствующий или некорректный файл - `ModelConfigError`.
async function readInputFile(
  cwd: string,
  path: string | undefined,
): Promise<Record<string, unknown>> {
  if (path === undefined) {
    return {};
  }
  const file = resolve(cwd, path);
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    throw new ModelConfigError(
      file,
      [{ path: "", message: "must be a readable JSON file" }],
      { cause: error },
    );
  }
  if (!isRecord(parsed)) {
    throw new ModelConfigError(file, [
      { path: "", message: "must hold a JSON object" },
    ]);
  }
  return parsed;
}

// EN: Keys of the input file outside the optional record fields: computed keys are refused, the rest is left to the validator.
// RU: Ключи входного файла вне необязательных полей записи: вычисляемые отвергаются, остальное проверяет валидатор.
function strayFields(data: Record<string, unknown>): Record<string, unknown> {
  const stray: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (COMPUTED_FIELDS.includes(key)) {
      throw new ModelsInputError(
        `input file field ${key} is computed by the command and cannot be set`,
      );
    }
    if (!INPUT_FIELDS.includes(key)) {
      stray[key] = value;
    }
  }
  return stray;
}

function fileNotes(data: Record<string, unknown>): string[] {
  const notes = data["notes"];
  if (notes === undefined) {
    return [];
  }
  if (!Array.isArray(notes)) {
    throw new ModelsInputError("input file field notes must be an array");
  }
  return notes as string[];
}

async function recordRun(context: CommandContext): Promise<CommandOutcome> {
  const target = parseTarget(
    context.getString("bolt"),
    context.getString("intent"),
  );
  const layers = loadLayers(context.cwd);
  const stage = context.requireString("stage");
  const data = await readInputFile(context.cwd, context.getString("input"));
  const stray = strayFields(data);
  const input = countOption(context, "input-tokens");
  const output = countOption(context, "output-tokens");
  const creation = countOption(context, "cache-creation-tokens");
  const read = countOption(context, "cache-read-tokens");
  const assigned = await assignedFields({
    cwd: context.cwd,
    stage,
    bolt: "bolt" in target ? target.bolt : undefined,
    client: context.getString("client"),
  });
  const dispatch = context.getString("orca-dispatch");
  const orca =
    dispatch === undefined
      ? null
      : await readOrcaUsage(dispatch, { cwd: context.cwd, env: context.env });
  const fileUsage = data["usage"];
  const usage: CachedUsage = {
    input_tokens: null,
    output_tokens: null,
    ...orca?.usage,
    ...(isRecord(fileUsage) ? fileUsage : {}),
    ...(input === undefined ? {} : { input_tokens: input }),
    ...(output === undefined ? {} : { output_tokens: output }),
    ...(creation === undefined
      ? {}
      : { cache_creation_input_tokens: creation }),
    ...(read === undefined ? {} : { cache_read_input_tokens: read }),
  };
  const composed = composeRecord({
    ts: nowUtc(),
    stage,
    target,
    executor: context.requireString("executor") as Executor,
    outcome: context.requireString("outcome") as Outcome,
    gate: (context.getString("gate") ??
      data["gate"] ??
      null) as GateResult | null,
    failure: (context.getString("failure") ??
      data["failure"] ??
      null) as FailureKind | null,
    assigned,
    observedModel: (context.getString("observed-model") ??
      data["observed_model"] ??
      orca?.model ??
      null) as string | null,
    usage,
    notes: [
      ...(orca?.note == null ? [] : [clipNote(orca.note)]),
      ...fileNotes(data),
      ...context.getStrings("note"),
    ],
    prices: layers.project.prices,
  });
  const file = runsFileFor(layers.root, target);
  const record = await appendRunRecord(file, {
    ...composed,
    ...(fileUsage !== undefined && !isRecord(fileUsage)
      ? { usage: fileUsage }
      : {}),
    ...stray,
  });
  if ("bolt" in target)
    await evaluateCapturedCost({
      root: layers.root,
      bolt: target.bolt,
      env: context.env,
    });
  return {
    text: `recorded ${record.stage} (${record.outcome}) in ${relativeTo(layers.root, file)}`,
    result: { file: relativeTo(layers.root, file), record },
  };
}

// EN: Copy of a value with the keys of every object sorted.
// RU: Копия значения с отсортированными ключами каждого объекта.
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys(value[key])]),
    );
  }
  return value;
}

async function reportRun(context: CommandContext): Promise<CommandOutcome> {
  const target = parseTarget(
    context.getString("bolt"),
    context.getString("intent"),
  );
  const layers = loadLayers(context.cwd);
  const tier = context.getString("baseline");
  let baseline: { tier: Tier; model: string | null } | undefined;
  if (tier !== undefined) {
    if (!isTier(tier)) {
      throw new ModelsInputError(
        `invalid baseline ${JSON.stringify(tier)}; expected one of ${TIERS.join(", ")}`,
      );
    }
    const resolution = contextFor(layers, context.getString("client"));
    const client = chooseClient(resolution);
    const model = tierCandidates(effectiveProfile(resolution, client), tier)[0];
    if (model === undefined) {
      throw new ModelsInputError(
        `client ${client} has no candidate model for tier ${tier}`,
      );
    }
    baseline = { tier, model };
  }
  const sources =
    "bolt" in target
      ? await boltSources(layers.root, target.bolt)
      : await intentSources(layers.root, target.intent);
  const report = buildReport({
    records: sources.records,
    prices: layers.project.prices,
    signals: sources.signals,
    auditLog: await auditLogEnabled(layers.root),
    ...(baseline === undefined ? {} : { baseline }),
  });
  return { text: renderReport(report), result: { report: sortKeys(report) } };
}

export const recordCommand: CommandSpec = {
  name: "record",
  summary:
    "Append one delegation outcome to the run log of a bolt or an intent.",
  options: {
    bolt: { type: "string", valueName: "id", description: "Bolt id" },
    intent: { type: "string", valueName: "id", description: "Intent id" },
    stage: {
      type: "string",
      required: true,
      valueName: "key",
      description: "Stage key of the catalogue",
    },
    executor: {
      type: "string",
      required: true,
      valueName: "orca|subagent|session",
      description: "Executor of the delegation",
    },
    outcome: {
      type: "string",
      required: true,
      valueName: "completed|failed",
      description: "Outcome of the delegation",
    },
    gate: {
      type: "string",
      valueName: "passed|failed",
      description: "Result of the gate that followed",
    },
    failure: {
      type: "string",
      valueName: "unknown-model|other",
      description: "Failure kind; only with --outcome failed",
    },
    "input-tokens": {
      type: "string",
      valueName: "n",
      description: "Input tokens",
    },
    "output-tokens": {
      type: "string",
      valueName: "n",
      description: "Output tokens",
    },
    "cache-creation-tokens": {
      type: "string",
      valueName: "n",
      description: "Cache creation input tokens",
    },
    "cache-read-tokens": {
      type: "string",
      valueName: "n",
      description: "Cache read input tokens",
    },
    "observed-model": {
      type: "string",
      valueName: "id",
      description: "Model reported by the executor",
    },
    "orca-dispatch": {
      type: "string",
      valueName: "id",
      description: "Orca dispatch whose worker usage is read",
    },
    note: {
      type: "string",
      multiple: true,
      valueName: "text",
      description: "Note (repeatable)",
    },
    input: {
      type: "string",
      valueName: "file",
      description: "JSON file with optional record fields",
    },
    client: {
      type: "string",
      valueName: "id",
      description: "Client of the catalogue (default: the configured one)",
    },
  },
  run: recordRun,
};

export const summaryCommand: CommandSpec = {
  name: "summary",
  summary: "Write the model usage table into bolt.md.",
  options: {
    bolt: {
      type: "string",
      required: true,
      valueName: "id",
      description: "Bolt id",
    },
  },
  run: async (context) => {
    const layers = loadLayers(context.cwd);
    const bolt = context.requireString("bolt");
    const { file } = boltPaths(layers.root, bolt);
    const records = await readRunRecords(runsFileFor(layers.root, { bolt }));
    await writeBoltSummary(file, records, layers.project.prices);
    const relative = relativeTo(layers.root, file);
    return {
      text: `summary of ${String(records.length)} run(s) written to ${relative}`,
      result: { file: relative, runs: records.length },
    };
  },
};

export const reportCommand: CommandSpec = {
  name: "report",
  summary: "Cost and quality report of a bolt or an intent.",
  options: {
    bolt: { type: "string", valueName: "id", description: "Bolt id" },
    intent: { type: "string", valueName: "id", description: "Intent id" },
    baseline: {
      type: "string",
      valueName: "tier",
      description: "Reprice the recorded tokens at the first model of the tier",
    },
    client: {
      type: "string",
      valueName: "id",
      description: "Client of the catalogue (default: the configured one)",
    },
  },
  run: reportRun,
};

export const runRecordsCommands: readonly CommandSpec[] = [
  recordCommand,
  summaryCommand,
  reportCommand,
];
