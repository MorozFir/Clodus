import {
  chmod,
  cp,
  lstat,
  mkdir,
  rename,
  rm,
  rmdir,
  writeFile,
} from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { UsageError } from "../shared/errors.js";
import { withLock, type LockOptions } from "../shared/fs-atomic.js";

// EN: Locking and staged all-or-nothing file replacement used by every `aidlc-sync` command.
// RU: Блокировка и поэтапная замена файлов по принципу «все или ничего» для всех команд `aidlc-sync`.

export const LOCK_DIR = "third_party/specsmd";

/**
 * EN: Runs `fn` while holding the exclusive lock `third_party/specsmd/.lock`.
 * RU: Выполняет `fn`, удерживая эксклюзивную блокировку `third_party/specsmd/.lock`.
 */
export function withSyncLock<T>(
  root: string,
  fn: () => T | Promise<T>,
  options: LockOptions = {},
): Promise<T> {
  return withLock(join(root, LOCK_DIR), fn, options);
}

export const WORK_DIR = ".aidlc-sync";

export interface ChangeFile {
  readonly content: Uint8Array;
  readonly mode: string;
}

export type Change =
  | ({ readonly kind: "write"; readonly path: string } & ChangeFile)
  | { readonly kind: "delete"; readonly path: string }
  | {
      readonly kind: "replaceDir";
      readonly path: string;
      readonly files: ReadonlyMap<string, ChangeFile>;
    };

export interface ApplyOptions {
  /** EN: Called after a change is staged (test seam for disk errors). RU: Вызывается после подготовки изменения (точка для имитации ошибок диска). */
  readonly onStaged?: (change: Change) => void | Promise<void>;
  /** EN: Called after a change is placed (test seam for failures while committing). RU: Вызывается после размещения изменения (точка для имитации сбоев при фиксации). */
  readonly onPlaced?: (change: Change) => void | Promise<void>;
}

function resolveInside(root: string, path: string): string {
  const full = resolve(root, path);
  const relation = relative(root, full);
  if (
    isAbsolute(path) ||
    relation === "" ||
    relation.startsWith("..") ||
    isAbsolute(relation)
  ) {
    throw new UsageError(`path "${path}" is outside the repository`);
  }
  return full;
}

/**
 * EN: Like `resolveInside`, and additionally refuses a path whose existing part (the target itself or any parent below the
 * EN: root) is a symbolic link, dangling links included, so a write cannot leave the repository through a link. A missing
 * EN: tail is fine. The root itself may be reached through a link.
 * RU: Как `resolveInside`, и дополнительно отклоняет путь, существующая часть которого (сама цель или любой родитель ниже
 * RU: корня) является символической ссылкой, включая висячие, чтобы запись не вышла из репозитория по ссылке. Отсутствующий
 * RU: хвост допустим. Сам корень может быть достигнут через ссылку.
 */
export async function resolveInsideReal(
  root: string,
  path: string,
): Promise<string> {
  const full = resolveInside(root, path);
  let current = resolve(root);
  for (const part of relative(resolve(root), full).split(sep)) {
    current = join(current, part);
    let info;
    try {
      info = await lstat(current);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "ENOTDIR") {
        break;
      }
      throw error;
    }
    if (info.isSymbolicLink()) {
      throw new UsageError(
        `path "${path}" goes through the symbolic link "${relative(resolve(root), current)}"; refusing to write through a link`,
      );
    }
  }
  return full;
}

async function exists(path: string): Promise<boolean> {
  return lstat(path).then(
    () => true,
    () => false,
  );
}

async function move(from: string, to: string): Promise<void> {
  await mkdir(dirname(to), { recursive: true });
  try {
    await rename(from, to);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EXDEV") {
      throw error;
    }
    await cp(from, to, { recursive: true, preserveTimestamps: true });
    await rm(from, { recursive: true, force: true });
  }
}

async function writeStaged(path: string, file: ChangeFile): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const mode = file.mode === "100755" ? 0o755 : 0o644;
  await writeFile(path, file.content, { mode });
  await chmod(path, mode);
}

async function removeIfEmpty(dir: string): Promise<void> {
  try {
    await rmdir(dir);
  } catch {
    // EN: Not empty or already gone. RU: Каталог не пуст или уже удален.
  }
}

/**
 * EN: Applies a list of file changes all-or-nothing: files are staged under `.aidlc-sync/stage`, originals are moved
 * EN: to `.aidlc-sync/rollback`, staged files are moved into place; any error restores the originals.
 * RU: Применяет список изменений файлов по принципу «все или ничего»: файлы готовятся в `.aidlc-sync/stage`, оригиналы
 * RU: переносятся в `.aidlc-sync/rollback`, подготовленные файлы перемещаются на место; при любой ошибке оригиналы восстанавливаются.
 */
export async function applyChanges(
  root: string,
  changes: readonly Change[],
  options: ApplyOptions = {},
): Promise<void> {
  if (changes.length === 0) {
    return;
  }
  const targets: string[] = [];
  for (const change of changes) {
    targets.push(await resolveInsideReal(root, change.path));
  }
  const work = await resolveInsideReal(root, WORK_DIR);
  const stage = await resolveInsideReal(root, `${WORK_DIR}/stage`);
  const rollback = await resolveInsideReal(root, `${WORK_DIR}/rollback`);
  await rm(stage, { recursive: true, force: true });
  await rm(rollback, { recursive: true, force: true });
  const placed: { index: number; hadOriginal: boolean }[] = [];
  try {
    for (const [index, change] of changes.entries()) {
      const staged = join(stage, String(index));
      if (change.kind === "write") {
        await writeStaged(staged, change);
      } else if (change.kind === "replaceDir") {
        await mkdir(staged, { recursive: true });
        for (const [path, file] of change.files) {
          await writeStaged(join(staged, path), file);
        }
      }
      await options.onStaged?.(change);
    }
    for (const [index, change] of changes.entries()) {
      const target = targets[index] as string;
      const hadOriginal = await exists(target);
      if (hadOriginal) {
        await move(target, join(rollback, String(index)));
      }
      placed.push({ index, hadOriginal });
      if (change.kind !== "delete") {
        await move(join(stage, String(index)), target);
      }
      await options.onPlaced?.(change);
    }
  } catch (error) {
    for (const { index, hadOriginal } of placed.reverse()) {
      const target = targets[index] as string;
      await rm(target, { recursive: true, force: true });
      if (hadOriginal) {
        await move(join(rollback, String(index)), target);
      }
    }
    await rm(stage, { recursive: true, force: true });
    await rm(rollback, { recursive: true, force: true });
    await removeIfEmpty(work);
    throw error;
  }
  await rm(stage, { recursive: true, force: true });
  await rm(rollback, { recursive: true, force: true });
  await removeIfEmpty(work);
}
