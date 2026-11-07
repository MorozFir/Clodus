import { constants } from "node:fs";
import { lstat, mkdir, open, type FileHandle } from "node:fs/promises";
import { dirname, isAbsolute, parse, relative, resolve, sep } from "node:path";
import { RunRefusedError } from "./types.js";

const MAX_RECORD_BYTES = 8192;

export const RECONCILIATION_INSTRUCTION =
  "inspect Orca terminal list and reconcile the created terminal before removing this record and retrying; the task was not sent";

// EN: Only bounded printable titles are diagnostic metadata; process output is never persisted or echoed.
// RU: Только ограниченные печатные заголовки служат диагностикой; вывод процесса не сохраняется и не печатается.
export function reconciliationTitle(value: unknown): string | undefined {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= 256 &&
    !/[\p{Cc}\p{Cf}]/u.test(value)
    ? value
    : undefined;
}

// EN: Validate every ancestor before filesystem access; descriptor no-follow protects the final component.
// RU: Проверяет всех предков до доступа; no-follow дескриптора защищает последний компонент.
async function checkAncestors(root: string, path: string): Promise<void> {
  if (root === "" || !isAbsolute(root) || !isAbsolute(path))
    throw new RunRefusedError(
      "reconciliation requires an absolute allowed root and record path",
    );
  const local = relative(resolve(root), resolve(path));
  if (
    local === "" ||
    local === ".." ||
    local.startsWith(`..${sep}`) ||
    isAbsolute(local)
  )
    throw new RunRefusedError(
      "reconciliation record is outside the allowed root",
    );
  const parent = dirname(resolve(path));
  let current = parse(parent).root;
  for (const part of parent.slice(current.length).split(sep).filter(Boolean)) {
    current = resolve(current, part);
    try {
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink())
        throw new RunRefusedError("unsafe reconciliation record ancestor");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      await mkdir(current);
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink())
        throw new RunRefusedError("unsafe reconciliation record ancestor");
    }
  }
}

async function existingTitle(
  path: string,
  command: readonly string[],
): Promise<string | undefined> {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size > MAX_RECORD_BYTES)
    return undefined;
  const file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const opened = await file.stat();
    if (
      !opened.isFile() ||
      opened.size > MAX_RECORD_BYTES ||
      opened.dev !== info.dev ||
      opened.ino !== info.ino
    )
      return undefined;
    const bytes = Buffer.alloc(MAX_RECORD_BYTES + 1);
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    if (bytesRead > MAX_RECORD_BYTES) return undefined;
    const record: unknown = JSON.parse(
      bytes.subarray(0, bytesRead).toString("utf8"),
    );
    if (typeof record !== "object" || record === null) return undefined;
    const data = record as Record<string, unknown>;
    if (
      data["schema"] !== "terminal-reconciliation/v1" ||
      data["state"] !== "creation ambiguous" ||
      JSON.stringify(data["command"]) !== JSON.stringify(command)
    )
      return undefined;
    return reconciliationTitle(data["title"]);
  } finally {
    await file.close();
  }
}

export async function reserveReconciliation(
  root: string,
  path: string,
  command: readonly string[],
): Promise<FileHandle> {
  const refuse = (title?: string): RunRefusedError =>
    new RunRefusedError(
      `terminal creation requires reconciliation at ${path}${title === undefined ? "" : `; title ${JSON.stringify(title)}`}; terminal create worktree ${JSON.stringify(command[command.indexOf("--worktree") + 1] ?? "unknown")}; ${RECONCILIATION_INSTRUCTION}`,
    );
  let title: string | undefined;
  try {
    await checkAncestors(root, path);
    try {
      return await open(
        path,
        constants.O_WRONLY |
          constants.O_CREAT |
          constants.O_EXCL |
          constants.O_NOFOLLOW,
        0o600,
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      try {
        title = await existingTitle(path, command);
      } catch {
        // EN: Unreadable or invalid records still block a retry without exposing their contents.
        // RU: Нечитаемые или неверные записи блокируют повтор без раскрытия содержимого.
      }
    }
  } catch {
    // EN: Filesystem failures block creation without reflecting untrusted error details.
    // RU: Ошибки файловой системы блокируют создание без вывода недоверенных подробностей.
  }
  throw refuse(title);
}
