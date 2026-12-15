// EN: Append-only log of run records: validation, serialization, single-write append and reading.
// RU: Журнал записей запусков только на добавление: проверка, сериализация, добавление одной записью и чтение.
import { auditLogEnabledFor } from "../../shared/audit-log.js";
import { constants } from "node:fs";
import { lstat, open, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  checkShape,
  child,
  enumOf,
  num,
  obj,
  optional,
  arr,
  required,
  str,
  type Shape,
  type ShapeIssue,
} from "../../gate/ledger/shape.js";
import type {
  ValidationIssue,
  ValidationResult,
} from "../../gate/ledger/validate.js";
import { MODEL_ID_PATTERN } from "../config/check.js";
import { ModelConfigError } from "../config/errors.js";
import { COMPLEXITIES, EFFORTS, TIERS } from "../config/scales.js";
import {
  MAX_LINE_BYTES,
  RUNS_FILE,
  type CachedUsage,
  type RunRecord,
} from "./types.js";

const TS_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const SECRET_KEY = /(key|token|secret|password|credential|auth)/i;
const MAX_NOTES = 20;
const MAX_NOTE_LENGTH = 200;

const RECORD_KEYS: readonly string[] = [
  "ts",
  "stage",
  "bolt",
  "intent",
  "client",
  "executor",
  "tier",
  "model",
  "observed_model",
  "effort",
  "complexity",
  "provenance",
  "notes",
  "outcome",
  "gate",
  "failure",
  "usage",
  "cost_usd",
  "fallback_from",
  "fallback_reason",
];

// EN: Keys allowed at the objects of a record, by JSON pointer of the object.
// RU: Допустимые ключи объектов записи по JSON-указателю объекта.
const ALLOWED_KEYS: Readonly<Record<string, readonly string[]>> = {
  "": RECORD_KEYS,
  "/usage": [
    "input_tokens",
    "output_tokens",
    "cache_creation_input_tokens",
    "cache_read_input_tokens",
    "cache_creation",
  ],
  "/usage/cache_creation": [
    "ephemeral_5m_input_tokens",
    "ephemeral_1h_input_tokens",
  ],
  "/complexity": ["level", "source"],
  "/provenance": ["tier", "effort", "model"],
};

// EN: The only keys that contain "token" and are not secrets.
// RU: Единственные ключи со словом "token", которые не являются секретами.
const COUNT_PATHS: ReadonlySet<string> = new Set([
  "/usage/cache_creation/ephemeral_5m_input_tokens",
  "/usage/cache_creation/ephemeral_1h_input_tokens",
  "/usage/input_tokens",
  "/usage/output_tokens",
  "/usage/cache_creation_input_tokens",
  "/usage/cache_read_input_tokens",
]);

const modelId = (): Shape => str({ pattern: MODEL_ID_PATTERN, nullable: true });
const count = (): Shape => num({ integer: true, min: 0, nullable: true });

const RECORD_SHAPE: Shape = obj({
  ts: required(str({ pattern: TS_PATTERN })),
  stage: required(str({ minLength: 1 })),
  bolt: required(str({ minLength: 1, nullable: true })),
  intent: required(str({ minLength: 1, nullable: true })),
  client: required(str({ minLength: 1, nullable: true })),
  executor: required(enumOf(["orca", "subagent", "session"])),
  tier: required(enumOf(TIERS, { nullable: true })),
  model: required(modelId()),
  observed_model: required(modelId()),
  effort: required(enumOf(EFFORTS, { nullable: true })),
  complexity: required(
    obj(
      {
        level: required(enumOf(COMPLEXITIES)),
        source: required(str({ minLength: 1 })),
      },
      { nullable: true },
    ),
  ),
  provenance: required(
    obj(
      {
        tier: required(str({ minLength: 1 })),
        effort: required(str({ minLength: 1 })),
        model: required(str({ minLength: 1 })),
      },
      { nullable: true },
    ),
  ),
  notes: required(arr(str())),
  outcome: required(enumOf(["completed", "failed"])),
  gate: required(enumOf(["passed", "failed"], { nullable: true })),
  failure: required(enumOf(["unknown-model", "other"], { nullable: true })),
  usage: required(
    obj({
      input_tokens: required(count()),
      output_tokens: required(count()),
      cache_creation_input_tokens: optional(count()),
      cache_read_input_tokens: optional(count()),
      cache_creation: optional(
        obj({
          ephemeral_5m_input_tokens: optional(count()),
          ephemeral_1h_input_tokens: optional(count()),
        }),
      ),
    }),
  ),
  cost_usd: required(num({ min: 0, nullable: true })),
  fallback_from: optional(str({ minLength: 1, pattern: MODEL_ID_PATTERN })),
  fallback_reason: optional(enumOf(["limit", "availability"])),
});

// EN: Reports forbidden (prompt, secret-like) and unknown keys at any depth.
// RU: Находит запрещенные (prompt, похожие на секреты) и неизвестные ключи на любой глубине.
function scanKeys(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
): void {
  if (Array.isArray(value)) {
    value.forEach((item: unknown, index) => {
      scanKeys(item, child(path, index), issues);
    });
    return;
  }
  if (typeof value !== "object" || value === null) {
    return;
  }
  const allowed = Object.hasOwn(ALLOWED_KEYS, path)
    ? ALLOWED_KEYS[path]
    : undefined;
  for (const [key, item] of Object.entries(value)) {
    const at = child(path, key);
    const forbidden =
      key.toLowerCase() === "prompt" ||
      (SECRET_KEY.test(key) && !COUNT_PATHS.has(at));
    if (forbidden) {
      issues.push({
        path: at,
        message: `forbidden field ${at}: run records hold metadata only`,
      });
    } else {
      if (allowed !== undefined && !allowed.includes(key)) {
        issues.push({ path: at, message: "unknown field" });
      }
      scanKeys(item, at, issues);
    }
  }
}

// EN: Rules that span several fields of an otherwise well-formed record.
// RU: Правила, охватывающие несколько полей структурно корректной записи.
function crossIssues(record: RunRecord): ShapeIssue[] {
  const issues: ShapeIssue[] = [];
  const usage: CachedUsage = record.usage;
  if (
    usage.cache_creation_input_tokens != null &&
    (usage.cache_creation?.ephemeral_5m_input_tokens ?? 0) +
      (usage.cache_creation?.ephemeral_1h_input_tokens ?? 0) >
      usage.cache_creation_input_tokens
  ) {
    issues.push({
      path: "/usage/cache_creation",
      message: "TTL writes exceed aggregate writes",
    });
  }
  if ((record.bolt === null) === (record.intent === null)) {
    issues.push({
      path: record.bolt === null ? "/bolt" : "/intent",
      message: "exactly one of bolt and intent must be set",
    });
  }
  if (record.failure !== null && record.outcome !== "failed") {
    issues.push({
      path: "/failure",
      message: "a failure kind requires outcome failed",
    });
  }
  if (record.notes.length > MAX_NOTES) {
    issues.push({
      path: "/notes",
      message: `expected at most ${String(MAX_NOTES)} notes`,
    });
  }
  record.notes.forEach((note, index) => {
    if (Array.from(note).length > MAX_NOTE_LENGTH) {
      issues.push({
        path: child("/notes", index),
        message: `expected at most ${String(MAX_NOTE_LENGTH)} characters`,
      });
    }
  });
  return issues;
}

/**
 * EN: Checks a candidate against `aidlc-model-run/v1`; issues carry JSON pointers.
 * RU: Проверяет кандидата по `aidlc-model-run/v1`; замечания содержат JSON-указатели.
 */
export function validateRunRecord(raw: unknown): ValidationResult<RunRecord> {
  const issues: ValidationIssue[] = [];
  scanKeys(raw, "", issues);
  const shapeIssues: ShapeIssue[] = [];
  const value = checkShape(RECORD_SHAPE, raw, "", shapeIssues);
  issues.push(...shapeIssues);
  if (issues.length === 0) {
    issues.push(...crossIssues(value as RunRecord));
  }
  return issues.length === 0
    ? { ok: true, value: value as RunRecord }
    : { ok: false, issues };
}

/**
 * EN: One line in the fixed key order of the record, with a trailing newline.
 * RU: Одна строка с фиксированным порядком ключей записи и завершающим переводом строки.
 */
export function serializeRunRecord(record: RunRecord): string {
  const usage: CachedUsage = record.usage;
  const ordered = {
    ts: record.ts,
    stage: record.stage,
    bolt: record.bolt,
    intent: record.intent,
    client: record.client,
    executor: record.executor,
    tier: record.tier,
    model: record.model,
    observed_model: record.observed_model,
    effort: record.effort,
    complexity:
      record.complexity === null
        ? null
        : { level: record.complexity.level, source: record.complexity.source },
    provenance:
      record.provenance === null
        ? null
        : {
            tier: record.provenance.tier,
            effort: record.provenance.effort,
            model: record.provenance.model,
          },
    notes: record.notes,
    outcome: record.outcome,
    gate: record.gate,
    failure: record.failure,
    usage: {
      ...(usage.cache_creation === undefined
        ? {}
        : { cache_creation: usage.cache_creation }),
      input_tokens: record.usage.input_tokens,
      output_tokens: record.usage.output_tokens,
      ...(usage.cache_creation_input_tokens === undefined
        ? {}
        : {
            cache_creation_input_tokens: usage.cache_creation_input_tokens,
          }),
      ...(usage.cache_read_input_tokens === undefined
        ? {}
        : { cache_read_input_tokens: usage.cache_read_input_tokens }),
    },
    cost_usd: record.cost_usd,
    ...(record.fallback_from === undefined
      ? {}
      : { fallback_from: record.fallback_from }),
    ...(record.fallback_reason === undefined
      ? {}
      : { fallback_reason: record.fallback_reason }),
  };
  return `${JSON.stringify(ordered)}\n`;
}

function reject(file: string, path: string, message: string): ModelConfigError {
  return new ModelConfigError(file, [{ path, message }]);
}

/**
 * EN: Validates, serializes, checks the size and appends the line with one write; rejection is a `ModelConfigError`.
 * RU: Проверяет, сериализует, контролирует размер и добавляет строку одной записью; отказ - `ModelConfigError`.
 */
export async function appendRunRecord(
  file: string,
  candidate: unknown,
): Promise<RunRecord> {
  const checked = validateRunRecord(candidate);
  if (!checked.ok) {
    throw new ModelConfigError(file, checked.issues);
  }
  if (!(await auditLogEnabledFor(file))) {
    return checked.value;
  }
  const line = Buffer.from(serializeRunRecord(checked.value), "utf8");
  if (line.length > MAX_LINE_BYTES) {
    throw reject(
      file,
      "",
      `record line is ${String(line.length)} bytes; the limit is ${String(MAX_LINE_BYTES)}`,
    );
  }
  const directory = await lstat(dirname(file)).catch(() => null);
  if (directory?.isSymbolicLink() === true) {
    throw reject(dirname(file), "", "must not be a symbolic link");
  }
  try {
    const handle = await open(
      file,
      constants.O_RDWR |
        constants.O_APPEND |
        constants.O_CREAT |
        constants.O_NOFOLLOW,
      0o644,
    );
    try {
      const { size } = await handle.stat();
      const probe = Buffer.alloc(1);
      const endsWithNewline =
        size === 0 ||
        ((await handle.read(probe, 0, 1, size - 1)).bytesRead === 1 &&
          probe[0] === 0x0a);
      const bytes = endsWithNewline
        ? line
        : Buffer.concat([Buffer.from("\n"), line]);
      const { bytesWritten } = await handle.write(bytes);
      if (bytesWritten !== bytes.length) {
        throw reject(file, "", "short write of the record line");
      }
    } finally {
      await handle.close();
    }
  } catch (error) {
    throw error instanceof ModelConfigError
      ? error
      : new ModelConfigError(
          file,
          [
            {
              path: "",
              message: `cannot append: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          { cause: error },
        );
  }
  return checked.value;
}

/**
 * EN: All records of a file; a missing file gives an empty list, an invalid line a `ModelConfigError` with file and line.
 * RU: Все записи файла; отсутствующий файл дает пустой список, неверная строка - `ModelConfigError` с файлом и строкой.
 */
export async function readRunRecords(file: string): Promise<RunRecord[]> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw new ModelConfigError(
      file,
      [{ path: "", message: `cannot read: ${(error as Error).message}` }],
      { cause: error },
    );
  }
  const lines = text.split("\n");
  if (lines.at(-1) === "") {
    lines.pop();
  }
  const numbered = lines.map((line, index) => ({ line, index }));
  return numbered
    .filter(({ line }) => line.trim() !== "")
    .map(({ line, index }) => {
      const at = `line ${String(index + 1)}`;
      let raw: unknown;
      try {
        raw = JSON.parse(line);
      } catch {
        throw reject(file, at, "not valid JSON");
      }
      const checked = validateRunRecord(raw);
      if (!checked.ok) {
        throw new ModelConfigError(
          file,
          checked.issues.map((issue) => ({
            path: `${at}${issue.path}`,
            message: issue.message,
          })),
        );
      }
      return checked.value;
    });
}

/**
 * EN: Path of the log of a bolt or of an intent below `root`.
 * RU: Путь журнала болта или интента внутри `root`.
 */
export function runsFileFor(
  root: string,
  target: { readonly bolt: string } | { readonly intent: string },
): string {
  return "bolt" in target
    ? join(root, "memory-bank", "bolts", target.bolt, RUNS_FILE)
    : join(root, "memory-bank", "intents", target.intent, RUNS_FILE);
}
