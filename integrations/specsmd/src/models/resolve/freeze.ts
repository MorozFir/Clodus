// EN: Frozen per-bolt assignment `models/assignment.json` (`aidlc-model-assignment/v1`).
// RU: Замороженное назначение болта `models/assignment.json` (`aidlc-model-assignment/v1`).
import { existsSync, readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { STAGE_MAPPING } from "../catalog/coverage.js";
import {
  checkEnum,
  checkModelId,
  checkTier,
  isRecord,
  type Issues,
} from "../config/check.js";
import { ModelConfigError } from "../config/errors.js";
import { EFFORTS } from "../config/scales.js";
import { ResolutionError } from "./errors.js";
import { resolveStage, serializeAssignment } from "./resolve.js";
import type { Assignment, FrozenAssignment, ResolveContext } from "./types.js";

export const ASSIGNMENT_SCHEMA = "aidlc-model-assignment/v1";

// EN: Path relative to the bolt directory.
// RU: Путь относительно каталога болта.
export const ASSIGNMENT_FILE = "models/assignment.json";

export interface FreezeOptions extends ResolveContext {
  readonly boltDir: string;
  readonly boltId: string;
  readonly boltType: string;
  readonly force?: boolean;
  readonly now?: () => Date;
}

const BOLT_HEADING = /bolt-types\/([^/]+)\.md#/;
const VERIFY_PREFIX = "verify.";
const TDD_BOLT = "tdd-verified-construction-bolt";

/**
 * EN: Stage keys of a bolt type (plus the six `verify.*` roles for the tdd-verified type); unknown type is a
 * EN: `ModelConfigError`.
 * RU: Ключи стадий типа болта (плюс шесть ролей `verify.*` для tdd-verified); неизвестный тип - `ModelConfigError`.
 */
export function boltTypeStages(boltType: string): string[] {
  const own = Object.entries(STAGE_MAPPING)
    .filter(([source]) => BOLT_HEADING.exec(source)?.[1] === boltType)
    .map(([, key]) => key);
  if (own.length === 0) {
    throw new ModelConfigError("bolt.md", [
      { path: "type", message: `unknown bolt type "${boltType}"` },
    ]);
  }
  const roles =
    boltType === TDD_BOLT
      ? Object.values(STAGE_MAPPING).filter((key) =>
          key.startsWith(VERIFY_PREFIX),
        )
      : [];
  return [...new Set([...own, ...roles])].sort();
}

/**
 * EN: Resolves every stage first, then writes the file atomically; a failing stage writes nothing; an existing file
 * EN: without `force` is a `ModelConfigError`.
 * RU: Сначала разрешает все стадии, затем атомарно пишет файл; ошибка стадии ничего не пишет; существующий файл без
 * RU: `force` - это `ModelConfigError`.
 */
export async function freezeBolt(
  options: FreezeOptions,
): Promise<FrozenAssignment> {
  const stages = boltTypeStages(options.boltType);
  const file = join(options.boltDir, ASSIGNMENT_FILE);
  if (existsSync(file) && options.force !== true) {
    throw new ModelConfigError(file, [
      {
        path: "",
        message:
          "the bolt assignment is already frozen; use force to replace it",
      },
    ]);
  }
  const context: ResolveContext = { ...options, frozen: null };
  const resolved: Record<string, Assignment> = {};
  const failures: { stage: string; message: string }[] = [];
  for (const stage of stages) {
    try {
      resolved[stage] = resolveStage(context, stage);
    } catch (error) {
      if (!(error instanceof ResolutionError)) {
        throw error;
      }
      failures.push({ stage, message: error.message });
    }
  }
  if (failures.length > 0) {
    throw new ResolutionError(
      `cannot freeze bolt ${options.boltId}:\n  ${failures.map((failure) => failure.message).join("\n  ")}`,
      { stages: failures.map((failure) => failure.stage) },
    );
  }
  const frozen: FrozenAssignment = {
    schema: ASSIGNMENT_SCHEMA,
    bolt: options.boltId,
    created: (options.now ?? (() => new Date()))().toISOString(),
    stages: resolved,
  };
  await mkdir(dirname(file), { recursive: true });
  await writeAtomic(file, serializeAssignment(frozen));
  return frozen;
}

// EN: Checks the scale and id fields of one stored entry.
// RU: Проверяет поля шкал и идентификатор модели одной сохраненной записи.
function checkEntry(entry: unknown, path: string, issues: Issues): void {
  if (!isRecord(entry)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  checkTier(entry["tier"], `${path}.tier`, issues);
  checkEnum(entry["effort"], EFFORTS, `${path}.effort`, issues);
  checkModelId(entry["model"], `${path}.model`, issues);
}

/**
 * EN: The frozen assignment of a bolt directory; `null` for a missing file; an invalid file is a `ModelConfigError`.
 * RU: Замороженное назначение каталога болта; `null`, если файла нет; некорректный файл - `ModelConfigError`.
 */
export function readFrozenAssignment(boltDir: string): FrozenAssignment | null {
  const file = join(boltDir, ASSIGNMENT_FILE);
  if (!existsSync(file)) {
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new ModelConfigError(
      file,
      [{ path: "", message: "cannot read the file as JSON" }],
      { cause: error },
    );
  }
  const issues: Issues = [];
  if (!isRecord(value) || value["schema"] !== ASSIGNMENT_SCHEMA) {
    issues.push({ path: "schema", message: `must be ${ASSIGNMENT_SCHEMA}` });
  } else if (!isRecord(value["stages"])) {
    issues.push({ path: "stages", message: "must be a mapping of stage keys" });
  } else {
    for (const [stage, entry] of Object.entries(value["stages"])) {
      checkEntry(entry, `stages.${stage}`, issues);
    }
  }
  if (issues.length > 0) {
    throw new ModelConfigError(file, issues);
  }
  return value as FrozenAssignment;
}
