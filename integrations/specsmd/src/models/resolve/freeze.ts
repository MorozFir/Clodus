// EN: Frozen per-bolt assignment `models/assignment.json` (`aidlc-model-assignment/v1`).
// RU: Замороженное назначение болта `models/assignment.json` (`aidlc-model-assignment/v1`).
import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { link, mkdir, open, unlink } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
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
import { EFFORTS, isComplexity } from "../config/scales.js";
import { ResolutionError } from "./errors.js";
import { LEGACY_PIN_SOURCE } from "./pin.js";
import { resolveRouted } from "./free-routing.js";
import { serializeAssignment } from "./resolve.js";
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
  // EN: Project root of the cooldown state; a routable stage is frozen on the free client unless a cooldown is active.
  // RU: Корень проекта с состоянием паузы; маршрутизируемая стадия замораживается на бесплатном клиенте, если пауза не активна.
  readonly root?: string;
}

const ALREADY_FROZEN =
  "the bolt assignment is already frozen; use force to replace it";
const STAGE_KEY = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/;
const COMPLEXITY_SOURCES: readonly string[] = [
  "rubric",
  "override",
  "defaulted",
];
const LAYERS: readonly string[] = ["catalogue", "project", "pin", "personal"];
const EFFORT_SOURCES: readonly string[] = [
  ...LAYERS,
  "personal-tier",
  "tier_effort",
];
const MODEL_SOURCES: readonly string[] = [
  "project",
  "pin",
  LEGACY_PIN_SOURCE,
  "personal",
  "profile",
  "definition",
];
const ENTRY_SOURCES: readonly string[] = ["resolved", "definition"];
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
  refuseSymlink(dirname(file));
  refuseSymlink(file);
  if (existsSync(file) && options.force !== true) {
    throw new ModelConfigError(file, [
      {
        path: "",
        message: ALREADY_FROZEN,
      },
    ]);
  }
  const context: ResolveContext = {
    ...options,
    frozen: null,
    ...(options.bolt === undefined
      ? {}
      : { bolt: { ...options.bolt, type: options.boltType } }),
  };
  const resolved: Record<string, Assignment> = {};
  const failures: { stage: string; message: string }[] = [];
  for (const stage of stages) {
    try {
      resolved[stage] = resolveRouted(
        context,
        stage,
        options.root === undefined ? {} : { root: options.root },
      ).assignment;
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
  const content = serializeAssignment(frozen);
  try {
    await mkdir(dirname(file), { recursive: true });
    if (options.force === true) {
      await writeAtomic(file, content);
    } else {
      await writeExclusive(file, content);
    }
  } catch (error) {
    if (error instanceof ModelConfigError) {
      throw error;
    }
    throw new ModelConfigError(
      file,
      [
        {
          path: "",
          message: `cannot create the file: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      { cause: error },
    );
  }
  return frozen;
}

/**
 * EN: Writes a temporary file and links it to the target, so a file that appeared meanwhile is never replaced;
 * EN: an existing target is a `ModelConfigError`.
 * RU: Пишет временный файл и привязывает его к цели ссылкой, поэтому появившийся тем временем файл не заменяется;
 * RU: существующая цель - это `ModelConfigError`.
 */
async function writeExclusive(file: string, content: string): Promise<void> {
  const temporary = join(
    dirname(file),
    `.${basename(file)}.${String(process.pid)}.${randomUUID().slice(0, 8)}.tmp`,
  );
  const handle = await open(temporary, "wx", 0o644);
  try {
    try {
      await handle.writeFile(content);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await link(temporary, file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new ModelConfigError(
        file,
        [{ path: "", message: ALREADY_FROZEN }],
        { cause: error },
      );
    }
    throw new ModelConfigError(
      file,
      [
        {
          path: "",
          message: `cannot create the file: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      { cause: error },
    );
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}

const isString = (value: unknown): value is string => typeof value === "string";

// EN: Refuses a symbolic link at the path; a missing path is fine.
// RU: Отказывает, если по пути лежит символическая ссылка; отсутствующий путь допустим.
function refuseSymlink(path: string): void {
  let linked: boolean;
  try {
    linked = lstatSync(path).isSymbolicLink();
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return;
    }
    throw new ModelConfigError(
      path,
      [{ path: "", message: "cannot inspect the path" }],
      { cause: error },
    );
  }
  if (linked) {
    throw new ModelConfigError(path, [
      { path: "", message: "must not be a symbolic link" },
    ]);
  }
}

// EN: Value of the enum, or an issue at the path.
// RU: Значение перечисления либо замечание по пути.
function checkMember(
  value: unknown,
  members: readonly string[],
  path: string,
  issues: Issues,
): void {
  if (!isString(value) || !members.includes(value)) {
    issues.push({ path, message: `must be one of: ${members.join(", ")}` });
  }
}

// EN: Checks every field of one stored entry against the key it is stored under.
// RU: Проверяет каждое поле одной сохраненной записи относительно ключа, под которым она хранится.
function checkEntry(
  entry: unknown,
  key: string,
  path: string,
  issues: Issues,
): void {
  if (!isRecord(entry)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  if (!STAGE_KEY.test(key) || entry["stage"] !== key) {
    issues.push({
      path: `${path}.stage`,
      message: `must equal the stage key ${JSON.stringify(key)}`,
    });
  }
  if (!isString(entry["client"]) || entry["client"] === "") {
    issues.push({
      path: `${path}.client`,
      message: "must be a non-empty string",
    });
  }
  if (entry["client_effort"] !== null && !isString(entry["client_effort"])) {
    issues.push({
      path: `${path}.client_effort`,
      message: "must be a string or null",
    });
  }
  checkTier(entry["tier"], `${path}.tier`, issues);
  checkEnum(entry["effort"], EFFORTS, `${path}.effort`, issues);
  if (
    checkModelId(entry["model"], `${path}.model`, issues) &&
    entry["model"].startsWith("-")
  ) {
    issues.push({
      path: `${path}.model`,
      message: "model id must not start with a dash",
    });
  }
  checkComplexity(entry["complexity"], `${path}.complexity`, issues);
  checkProvenance(entry["provenance"], `${path}.provenance`, issues);
  const notes = entry["notes"];
  if (!Array.isArray(notes) || !notes.every(isString)) {
    issues.push({
      path: `${path}.notes`,
      message: "must be a list of strings",
    });
  }
  checkMember(entry["source"], ENTRY_SOURCES, `${path}.source`, issues);
}

function checkComplexity(value: unknown, path: string, issues: Issues): void {
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  if (!isComplexity(value["level"])) {
    issues.push({
      path: `${path}.level`,
      message: "must be one of: low, medium, high",
    });
  }
  checkMember(value["source"], COMPLEXITY_SOURCES, `${path}.source`, issues);
}

function checkProvenance(value: unknown, path: string, issues: Issues): void {
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  checkMember(value["tier"], LAYERS, `${path}.tier`, issues);
  checkMember(value["effort"], EFFORT_SOURCES, `${path}.effort`, issues);
  checkMember(value["model"], MODEL_SOURCES, `${path}.model`, issues);
}

/**
 * EN: The frozen assignment of a bolt directory; `null` for a missing file; an invalid file, a symbolic link or a file
 * EN: of another bolt (when `boltId` is given) is a `ModelConfigError`.
 * RU: Замороженное назначение каталога болта; `null`, если файла нет; некорректный файл, символическая ссылка или файл
 * RU: другого болта (если задан `boltId`) - это `ModelConfigError`.
 */
export function readFrozenAssignment(
  boltDir: string,
  boltId?: string,
): FrozenAssignment | null {
  const file = join(boltDir, ASSIGNMENT_FILE);
  refuseSymlink(dirname(file));
  refuseSymlink(file);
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
      checkEntry(entry, stage, `stages.${stage}`, issues);
    }
    for (const field of ["bolt", "created"]) {
      if (!isString(value[field])) {
        issues.push({ path: field, message: "must be a string" });
      }
    }
    if (
      boltId !== undefined &&
      isString(value["bolt"]) &&
      value["bolt"] !== boltId
    ) {
      issues.push({
        path: "bolt",
        message: `must be ${JSON.stringify(boltId)}; the file belongs to another bolt`,
      });
    }
  }
  if (issues.length > 0) {
    throw new ModelConfigError(file, issues);
  }
  return value as FrozenAssignment;
}
