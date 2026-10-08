import {
  cp,
  mkdir,
  readFile,
  readdir,
  rm,
  rmdir,
  stat,
} from "node:fs/promises";
import { dirname, isAbsolute, join, posix } from "node:path";
import { writeAtomic } from "../shared/fs-atomic.js";
import { UsageError } from "../shared/errors.js";
import { WORK_DIR, resolveInsideReal } from "./fs-ops.js";
import { ProvenanceError } from "./sync-errors.js";

// EN: Persistent state of an interrupted upgrade (`.aidlc-sync/state.json`) and its backup directory.
// RU: Сохраняемое состояние прерванного обновления (`.aidlc-sync/state.json`) и каталог резервных копий.

export const STATE_SCHEMA = "aidlc-sync-state/v1";

export interface StateConflict {
  readonly path: string;
  readonly kind: "content" | "deleted-upstream" | "drift";
  readonly hunks: number;
}

export interface UpgradeState {
  readonly schema: typeof STATE_SCHEMA;
  readonly ref: string;
  readonly source: "git" | "npm" | "dir";
  readonly version: string;
  readonly commit: string;
  readonly tree: string;
  readonly npm: { readonly tarball_shasum: string; readonly git_head: string };
  readonly fetched_at: string;
  readonly manifest_sha256: string;
  readonly allow_drift: boolean;
  readonly drifted: readonly string[];
  readonly pending: string | null;
  readonly completed: readonly string[];
  readonly conflicted: readonly StateConflict[];
  readonly absent: readonly string[];
}

export const statePath = (root: string): string =>
  join(root, WORK_DIR, "state.json");
export const newDir = (root: string): string => join(root, WORK_DIR, "new");
export const upgradeDir = (root: string): string =>
  join(root, WORK_DIR, "upgrade");
export const backupDir = (root: string): string =>
  join(upgradeDir(root), "backup");

const SOURCES = ["git", "npm", "dir"];
const CONFLICT_KINDS = ["content", "deleted-upstream", "drift"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function text(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new Error(`${field} must be a string`);
  }
  return value;
}

// EN: A repository-relative path: not empty, not absolute, no `..` segment, no NUL.
// RU: Путь относительно репозитория: не пустой, не абсолютный, без сегмента `..`, без NUL.
function relativePath(value: unknown, field: string): string {
  const path = text(value, field);
  if (
    path === "" ||
    path.includes("\0") ||
    isAbsolute(path) ||
    path.split(/[\\/]/).includes("..")
  ) {
    throw new Error(
      `${field} must be a path inside the repository, got ${JSON.stringify(path)}`,
    );
  }
  return path;
}

function list<T>(
  value: unknown,
  field: string,
  item: (entry: unknown, label: string) => T,
): T[] {
  if (!Array.isArray(value)) {
    throw new Error(`${field} must be an array`);
  }
  return (value as unknown[]).map((entry, index) =>
    item(entry, `${field}[${String(index)}]`),
  );
}

function conflict(entry: unknown, label: string): StateConflict {
  if (!isRecord(entry)) {
    throw new Error(`${label} must be an object`);
  }
  const kind = text(entry["kind"], `${label}.kind`);
  if (!CONFLICT_KINDS.includes(kind)) {
    throw new Error(
      `${label}.kind must be one of ${CONFLICT_KINDS.join(", ")}`,
    );
  }
  const hunks = entry["hunks"];
  if (typeof hunks !== "number" || !Number.isInteger(hunks) || hunks < 0) {
    throw new Error(`${label}.hunks must be a non-negative integer`);
  }
  return {
    path: relativePath(entry["path"], `${label}.path`),
    kind: kind as StateConflict["kind"],
    hunks,
  };
}

// EN: Validates the parsed state; every path in it is inside the repository, because later steps read, copy and remove
// EN: them. Unknown fields are ignored.
// RU: Проверяет разобранное состояние; каждый путь в нем внутри репозитория, потому что дальше их читают, копируют и
// RU: удаляют. Неизвестные поля игнорируются.
function validateState(parsed: unknown): UpgradeState {
  if (!isRecord(parsed)) {
    throw new Error("the state must be an object");
  }
  if (parsed["schema"] !== STATE_SCHEMA) {
    throw new Error(`unknown schema ${JSON.stringify(parsed["schema"])}`);
  }
  const source = text(parsed["source"], "source");
  if (!SOURCES.includes(source)) {
    throw new Error(`source must be one of ${SOURCES.join(", ")}`);
  }
  const npm = parsed["npm"];
  if (!isRecord(npm)) {
    throw new Error("npm must be an object");
  }
  if (typeof parsed["allow_drift"] !== "boolean") {
    throw new Error("allow_drift must be a boolean");
  }
  const pending = parsed["pending"];
  if (pending !== null && typeof pending !== "string") {
    throw new Error("pending must be a string or null");
  }
  return {
    schema: STATE_SCHEMA,
    ref: text(parsed["ref"], "ref"),
    source: source as UpgradeState["source"],
    version: text(parsed["version"], "version"),
    commit: text(parsed["commit"], "commit"),
    tree: text(parsed["tree"], "tree"),
    npm: {
      tarball_shasum: text(npm["tarball_shasum"], "npm.tarball_shasum"),
      git_head: text(npm["git_head"], "npm.git_head"),
    },
    fetched_at: text(parsed["fetched_at"], "fetched_at"),
    manifest_sha256: text(parsed["manifest_sha256"], "manifest_sha256"),
    allow_drift: parsed["allow_drift"],
    drifted: list(parsed["drifted"], "drifted", relativePath),
    pending,
    completed: list(parsed["completed"], "completed", text),
    conflicted: list(parsed["conflicted"], "conflicted", conflict),
    absent: list(parsed["absent"], "absent", relativePath),
  };
}

export async function readState(
  root: string,
): Promise<UpgradeState | undefined> {
  let source: string;
  try {
    source = await readFile(statePath(root), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
  try {
    return validateState(JSON.parse(source));
  } catch (error) {
    throw new ProvenanceError(
      `${WORK_DIR}/state.json is not a valid upgrade state: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

export async function writeState(
  root: string,
  state: UpgradeState,
): Promise<void> {
  await resolveInsideReal(root, WORK_DIR);
  await mkdir(join(root, WORK_DIR), { recursive: true });
  await writeAtomic(statePath(root), `${JSON.stringify(state, null, 2)}\n`);
}

export type Resolutions = Map<string, Map<string, Buffer>>;

const resolutionsPath = (root: string): string =>
  join(upgradeDir(root), "resolutions.json");

/**
 * EN: Contents of conflicts resolved by the user so far (patch id -> path -> content).
 * RU: Содержимое конфликтов, уже разрешенных пользователем (идентификатор патча -> путь -> содержимое).
 */
export async function readResolutions(root: string): Promise<Resolutions> {
  const out: Resolutions = new Map();
  let text: string;
  try {
    text = await readFile(resolutionsPath(root), "utf8");
  } catch {
    return out;
  }
  const parsed = JSON.parse(text) as Record<string, Record<string, string>>;
  for (const [id, files] of Object.entries(parsed)) {
    out.set(
      id,
      new Map(
        Object.entries(files).map(([path, data]) => [
          path,
          Buffer.from(data, "base64"),
        ]),
      ),
    );
  }
  return out;
}

export async function writeResolutions(
  root: string,
  resolutions: Resolutions,
): Promise<void> {
  const data: Record<string, Record<string, string>> = {};
  for (const [id, files] of resolutions) {
    data[id] = Object.fromEntries(
      [...files].map(([path, content]) => [path, content.toString("base64")]),
    );
  }
  await resolveInsideReal(root, `${WORK_DIR}/upgrade`);
  await mkdir(upgradeDir(root), { recursive: true });
  await writeAtomic(resolutionsPath(root), `${JSON.stringify(data)}\n`);
}

/**
 * EN: Copies the work file into the upgrade backup once; returns false when the file does not exist.
 * RU: Один раз копирует рабочий файл в резервную копию обновления; false, если файла нет.
 */
export async function backupOnce(root: string, path: string): Promise<boolean> {
  const source = await resolveInsideReal(root, path);
  const destination = await resolveInsideReal(
    root,
    posix.join(WORK_DIR, "upgrade", "backup", path),
  );
  const exists = await stat(destination).then(
    () => true,
    () => false,
  );
  if (exists) {
    return true;
  }
  const present = await stat(source).then(
    (info) => info.isFile(),
    () => false,
  );
  if (!present) {
    return false;
  }
  await mkdir(dirname(destination), { recursive: true });
  await cp(source, destination, { preserveTimestamps: true });
  return true;
}

/**
 * EN: Original content of a work file: the backup when one exists, otherwise the file itself.
 * RU: Исходное содержимое рабочего файла: резервная копия, если она есть, иначе сам файл.
 */
export async function originalOf(
  root: string,
  path: string,
): Promise<Buffer | undefined> {
  for (const candidate of [join(backupDir(root), path), join(root, path)]) {
    try {
      return await readFile(candidate);
    } catch {
      // EN: Try the next candidate. RU: Пробуем следующий вариант.
    }
  }
  return undefined;
}

async function listBackups(dir: string, relative = ""): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(join(dir, relative), { withFileTypes: true });
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const entry of entries) {
    const path = posix.join(relative, entry.name);
    if (entry.isSymbolicLink()) {
      throw new UsageError(
        `backup entry "${path}" is a symbolic link; refusing to restore it`,
      );
    }
    if (entry.isDirectory()) {
      out.push(...(await listBackups(dir, path)));
    } else {
      out.push(path);
    }
  }
  return out;
}

/**
 * EN: Restores every backed-up file and removes files that did not exist before the upgrade.
 * RU: Восстанавливает все файлы из резервной копии и удаляет файлы, которых не было до обновления.
 */
export async function restoreBackups(
  root: string,
  state: UpgradeState,
): Promise<void> {
  // EN: Every path is checked before the first write, so a refusal leaves the work tree as it was.
  // RU: Каждый путь проверяется до первой записи, поэтому отказ оставляет рабочее дерево как было.
  const restores: { from: string; to: string }[] = [];
  for (const path of await listBackups(backupDir(root))) {
    restores.push({
      from: join(backupDir(root), path),
      to: await resolveInsideReal(root, path),
    });
  }
  const removals: string[] = [];
  for (const path of state.absent) {
    removals.push(await resolveInsideReal(root, path));
  }
  for (const { from, to } of restores) {
    await mkdir(dirname(to), { recursive: true });
    await cp(from, to, { preserveTimestamps: true });
  }
  for (const target of removals) {
    await rm(target, { force: true });
  }
}

/**
 * EN: Removes the upgrade staging (`new/`, `upgrade/`, `state.json`); `.aidlc-sync` is removed when empty.
 * RU: Удаляет подготовку обновления (`new/`, `upgrade/`, `state.json`); `.aidlc-sync` удаляется, если пуст.
 */
export async function cleanupUpgrade(root: string): Promise<void> {
  await resolveInsideReal(root, WORK_DIR);
  await rm(newDir(root), { recursive: true, force: true });
  await rm(upgradeDir(root), { recursive: true, force: true });
  await rm(statePath(root), { force: true });
  await rmdir(join(root, WORK_DIR)).catch(() => undefined);
}
