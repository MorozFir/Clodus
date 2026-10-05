import {
  cp,
  mkdir,
  readFile,
  readdir,
  rm,
  rmdir,
  stat,
} from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { writeAtomic } from "../shared/fs-atomic.js";
import { WORK_DIR } from "./fs-ops.js";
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

export async function readState(
  root: string,
): Promise<UpgradeState | undefined> {
  let text: string;
  try {
    text = await readFile(statePath(root), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
  try {
    const parsed = JSON.parse(text) as { schema?: unknown } & UpgradeState;
    if ((parsed.schema as unknown) !== STATE_SCHEMA) {
      throw new Error(`unknown schema ${JSON.stringify(parsed.schema)}`);
    }
    return parsed;
  } catch (error) {
    throw new ProvenanceError(
      `${WORK_DIR}/state.json is not a valid upgrade state`,
      { cause: error },
    );
  }
}

export async function writeState(
  root: string,
  state: UpgradeState,
): Promise<void> {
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
  await mkdir(upgradeDir(root), { recursive: true });
  await writeAtomic(resolutionsPath(root), `${JSON.stringify(data)}\n`);
}

/**
 * EN: Copies the work file into the upgrade backup once; returns false when the file does not exist.
 * RU: Один раз копирует рабочий файл в резервную копию обновления; false, если файла нет.
 */
export async function backupOnce(root: string, path: string): Promise<boolean> {
  const destination = join(backupDir(root), path);
  const exists = await stat(destination).then(
    () => true,
    () => false,
  );
  if (exists) {
    return true;
  }
  const source = join(root, path);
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
  for (const path of await listBackups(backupDir(root))) {
    const destination = join(root, path);
    await mkdir(dirname(destination), { recursive: true });
    await cp(join(backupDir(root), path), destination, {
      preserveTimestamps: true,
    });
  }
  for (const path of state.absent) {
    await rm(join(root, path), { force: true });
  }
}

/**
 * EN: Removes the upgrade staging (`new/`, `upgrade/`, `state.json`); `.aidlc-sync` is removed when empty.
 * RU: Удаляет подготовку обновления (`new/`, `upgrade/`, `state.json`); `.aidlc-sync` удаляется, если пуст.
 */
export async function cleanupUpgrade(root: string): Promise<void> {
  await rm(newDir(root), { recursive: true, force: true });
  await rm(upgradeDir(root), { recursive: true, force: true });
  await rm(statePath(root), { force: true });
  await rmdir(join(root, WORK_DIR)).catch(() => undefined);
}
