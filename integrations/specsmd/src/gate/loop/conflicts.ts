// EN: `verification/conflicts.json`: SPEC_TEST_CONFLICT records (design 4.6 step 2).
// RU: `verification/conflicts.json`: записи SPEC_TEST_CONFLICT (дизайн 4.6, шаг 2).
import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { UsageError } from "../../shared/errors.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { sha256Parts, shortId } from "../../shared/hash.js";
import { canonicalJson } from "../tests/canonical-json.js";
import { Shape } from "../tests/shape.js";
import { checkDecisionMark, StateInvalidError } from "./state.js";
import {
  CONFLICTS_SCHEMA,
  CONFLICT_RESOLUTIONS,
  DECISION_MARK_KEYS,
  type ConflictRecord,
  type ConflictResolution,
  type ConflictsFile,
  type DecisionMark,
} from "./types.js";

export function emptyConflicts(bolt: string): ConflictsFile {
  return { schema: CONFLICTS_SCHEMA, bolt, conflicts: [] };
}

const RECORD_KEYS = [
  "id",
  "test",
  "ref",
  "reason",
  "status",
  "created",
  "resolution",
];
const RESOLUTION_KEYS = [
  "as",
  "approved_by",
  "at",
  "files",
  "amendment_consumed",
];

export function validateConflicts(value: unknown): string[] {
  const shape = new Shape();
  const file = shape.object(value, "$", ["schema", "bolt", "conflicts"]);
  if (file === null) {
    return shape.issues;
  }
  shape.required(file, ["schema", "bolt", "conflicts"], "$");
  shape.oneOf(file["schema"], "schema", [CONFLICTS_SCHEMA]);
  shape.string(file["bolt"], "bolt");
  shape.array(file["conflicts"], "conflicts", (item, path) => {
    const record = shape.object(item, path, RECORD_KEYS);
    if (record === null) {
      return;
    }
    shape.required(record, RECORD_KEYS, path);
    shape.string(record["id"], `${path}.id`, /^c-[0-9a-f]{12}$/);
    for (const key of ["test", "ref", "reason", "created"]) {
      shape.string(record[key], `${path}.${key}`);
    }
    shape.oneOf(record["status"], `${path}.status`, ["open", "resolved"]);
    if (record["resolution"] === null) {
      return;
    }
    const resolution = shape.object(
      record["resolution"],
      `${path}.resolution`,
      [...RESOLUTION_KEYS, ...DECISION_MARK_KEYS],
    );
    if (resolution === null) {
      return;
    }
    shape.required(resolution, RESOLUTION_KEYS, `${path}.resolution`);
    shape.oneOf(
      resolution["as"],
      `${path}.resolution.as`,
      CONFLICT_RESOLUTIONS,
    );
    shape.string(resolution["approved_by"], `${path}.resolution.approved_by`);
    shape.string(resolution["at"], `${path}.resolution.at`);
    shape.strings(resolution["files"], `${path}.resolution.files`);
    if (typeof resolution["amendment_consumed"] !== "boolean") {
      shape.fail(`${path}.resolution.amendment_consumed`, "must be a boolean");
    }
    checkDecisionMark(shape, resolution, `${path}.resolution`);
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

// EN: Missing file: an empty record set (not written); invalid file: `StateInvalidError`.
// RU: Нет файла: пустой набор записей (не записывается); неверный файл: `StateInvalidError`.
export async function readConflicts(
  path: string,
  bolt: string,
): Promise<ConflictsFile> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (cause) {
    if (isMissing(cause)) {
      return emptyConflicts(bolt);
    }
    throw new StateInvalidError(`conflicts file ${path} cannot be read`, {
      cause,
    });
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (cause) {
    throw new StateInvalidError(`conflicts file ${path} is not valid JSON`, {
      cause,
    });
  }
  const issues = validateConflicts(raw);
  if (issues.length > 0) {
    throw new StateInvalidError(
      `conflicts file ${path} violates its schema: ${issues.slice(0, 3).join("; ")}`,
    );
  }
  const file = raw as ConflictsFile;
  if (file.bolt !== bolt) {
    throw new StateInvalidError(
      `conflicts file ${path} belongs to bolt ${file.bolt}, expected ${bolt}`,
    );
  }
  return file;
}

export async function writeConflicts(
  path: string,
  file: ConflictsFile,
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeAtomic(path, canonicalJson(file));
}

export function openConflicts(file: ConflictsFile): ConflictRecord[] {
  return file.conflicts.filter((record) => record.status === "open");
}

function nonBlank(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") {
    throw new UsageError(`${label} must not be blank`);
  }
  return trimmed;
}

export function addConflict(
  file: ConflictsFile,
  input: { test: string; ref: string; reason: string; now: string },
): { file: ConflictsFile; record: ConflictRecord } {
  const test = nonBlank(input.test, "--test");
  const ref = nonBlank(input.ref, "--ref");
  const reason = nonBlank(input.reason, "--reason");
  if (openConflicts(file).some((record) => record.test === test)) {
    throw new UsageError(`test ${test} already has an open conflict`);
  }
  const id = `c-${shortId(
    sha256Parts([test, ref, reason, String(file.conflicts.length)]),
  )}`;
  const record: ConflictRecord = {
    id,
    test,
    ref,
    reason,
    status: "open",
    created: input.now,
    resolution: null,
  };
  return {
    file: { ...file, conflicts: [...file.conflicts, record] },
    record,
  };
}

export function resolveConflict(
  file: ConflictsFile,
  input: {
    id: string;
    as: ConflictResolution;
    approvedBy: string;
    now: string;
    // EN: Decision keys of the resolution (story decision-record).
    // RU: Ключи решения резолюции (история decision-record).
    mark?: DecisionMark;
  },
): { file: ConflictsFile; record: ConflictRecord } {
  const approver = nonBlank(input.approvedBy, "--approved-by");
  const found = file.conflicts.find((record) => record.id === input.id);
  if (found === undefined) {
    throw new UsageError(`conflict ${input.id} does not exist`);
  }
  if (found.status !== "open") {
    throw new UsageError(`conflict ${input.id} is already resolved`);
  }
  const separator = found.test.indexOf("::");
  const testFile =
    separator === -1 ? found.test : found.test.slice(0, separator);
  const record: ConflictRecord = {
    ...found,
    status: "resolved",
    resolution: {
      as: input.as,
      approved_by: approver,
      at: input.now,
      files: input.as === "test-wrong" ? [testFile] : [],
      amendment_consumed: false,
      ...(input.mark ?? {}),
    },
  };
  return {
    file: {
      ...file,
      conflicts: file.conflicts.map((item) =>
        item.id === record.id ? record : item,
      ),
    },
    record,
  };
}

// EN: Amendment right of resolved `test-wrong` conflicts that the next lock has not used yet.
// RU: Право поправки решенных конфликтов `test-wrong`, которое следующая блокировка еще не использовала.
export function pendingAmendment(
  file: ConflictsFile,
): { conflict: string; approved_by: string; files: string[] } | null {
  const pending = file.conflicts.filter(
    (record) =>
      record.resolution?.as === "test-wrong" &&
      !record.resolution.amendment_consumed,
  );
  if (pending.length === 0) {
    return null;
  }
  const files = new Set<string>();
  const approvers = new Set<string>();
  for (const record of pending) {
    record.resolution?.files.forEach((name) => files.add(name));
    if (record.resolution !== null) {
      approvers.add(record.resolution.approved_by);
    }
  }
  return {
    conflict: pending.map((record) => record.id).join(","),
    approved_by: [...approvers].sort().join(","),
    files: [...files].sort(),
  };
}

export function consumeAmendments(file: ConflictsFile): ConflictsFile {
  return {
    ...file,
    conflicts: file.conflicts.map((record) =>
      record.resolution?.as === "test-wrong"
        ? {
            ...record,
            resolution: { ...record.resolution, amendment_consumed: true },
          }
        : record,
    ),
  };
}
