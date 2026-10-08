import { randomUUID } from "node:crypto";
import {
  link,
  mkdir,
  open,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { LockError, LockTimeoutError, type LockHolder } from "./errors.js";

// EN: Crash-safe writes and an exclusive directory lock with stale-lock detection.
// RU: Безопасная при сбоях запись и эксклюзивная блокировка каталога с обнаружением устаревших блокировок.

export interface WriteAtomicOptions {
  /** EN: File mode; defaults to the mode of the existing target or 0o644. RU: Режим файла; по умолчанию режим существующего файла или 0o644. */
  readonly mode?: number;
  /** EN: Called after the data is on disk and before the rename (test seam for crash simulation). RU: Вызывается после записи данных и до rename (точка для имитации сбоя в тестах). */
  readonly beforeRename?: () => void | Promise<void>;
}

/**
 * EN: Writes to a temporary file in the same directory, fsyncs it and renames it over the target,
 * EN: so readers see either the old or the new content.
 * RU: Пишет во временный файл в том же каталоге, вызывает fsync и переименовывает его поверх цели,
 * RU: поэтому читатели видят либо старое, либо новое содержимое.
 */
export async function writeAtomic(
  path: string,
  data: string | Uint8Array,
  options: WriteAtomicOptions = {},
): Promise<void> {
  const mode =
    options.mode ??
    (await stat(path).then(
      (info) => info.mode & 0o777,
      () => 0o644,
    ));
  const temporary = join(
    dirname(path),
    `.${basename(path)}.${String(process.pid)}.${randomUUID().slice(0, 8)}.tmp`,
  );
  const handle = await open(temporary, "wx", mode);
  try {
    try {
      await handle.writeFile(data);
      await handle.chmod(mode);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await options.beforeRename?.();
    await rename(temporary, path);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
  try {
    const directory = await open(dirname(path), "r");
    try {
      await directory.sync();
    } finally {
      await directory.close();
    }
  } catch {
    // EN: Directory fsync is best effort. RU: fsync каталога выполняется по возможности.
  }
}

export interface LockOptions {
  /** EN: Maximum wait for a taken lock. RU: Максимальное ожидание занятой блокировки. */
  readonly timeoutMs?: number;
  readonly pollMs?: number;
  /** EN: A lock older than this is stale even if its pid is alive (pid reuse). RU: Блокировка старше этого значения считается устаревшей, даже если pid жив (повторное использование pid). */
  readonly staleAfterMs?: number;
}

export const DEFAULT_LOCK_TIMEOUT_MS = 10_000;
export const DEFAULT_LOCK_POLL_MS = 50;
export const DEFAULT_LOCK_STALE_MS = 3_600_000;
const LOCK_FILE = ".lock";

/**
 * EN: True when a process with this pid exists.
 * RU: True, если процесс с таким pid существует.
 */
export function isProcessAlive(pid: number | undefined): boolean {
  if (pid === undefined || !Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

interface LockRecord extends LockHolder {
  readonly token: string;
}

function parseRecord(text: string): LockRecord | undefined {
  try {
    const value = JSON.parse(text) as Partial<LockRecord>;
    if (
      typeof value.pid === "number" &&
      typeof value.createdAt === "string" &&
      typeof value.token === "string"
    ) {
      return { pid: value.pid, createdAt: value.createdAt, token: value.token };
    }
  } catch {
    // EN: Unreadable content is treated as a stale lock. RU: Нечитаемое содержимое считается устаревшей блокировкой.
  }
  return undefined;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function tryCreate(
  lockPath: string,
  record: LockRecord,
): Promise<boolean> {
  // EN: The record is written to a private file first and linked into place, so the lock never appears empty.
  // RU: Запись сначала пишется в приватный файл и затем связывается жесткой ссылкой, поэтому блокировка не бывает пустой.
  const candidate = `${lockPath}.${record.token}.tmp`;
  try {
    await writeFile(candidate, JSON.stringify(record), { flag: "wx" });
    await link(candidate, lockPath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      return false;
    }
    throw new LockError(
      `cannot create lock ${lockPath}: ${(error as Error).message}`,
      { cause: error },
    );
  } finally {
    await unlink(candidate).catch(() => undefined);
  }
}

async function breakStale(lockPath: string, seenText: string): Promise<void> {
  // EN: Move the stale file aside atomically; put it back if it turned out to be a different lock.
  // RU: Атомарно переносим устаревший файл; возвращаем его, если это оказалась другая блокировка.
  const aside = `${lockPath}.stale-${randomUUID().slice(0, 8)}`;
  try {
    await rename(lockPath, aside);
  } catch {
    return;
  }
  const moved = await readFile(aside, "utf8").catch(() => "");
  if (moved === seenText) {
    await unlink(aside).catch(() => undefined);
    return;
  }
  await link(aside, lockPath).catch(() => undefined);
  await unlink(aside).catch(() => undefined);
}

/**
 * EN: Runs `fn` while holding `<dir>/.lock`. Waits up to the timeout, then throws `LockTimeoutError`.
 * EN: A lock whose pid is not alive, whose content is unreadable, or that is older than `staleAfterMs` is replaced.
 * RU: Выполняет `fn`, удерживая `<dir>/.lock`. Ждет до тайм-аута, затем бросает `LockTimeoutError`.
 * RU: Блокировка с неживым pid, нечитаемым содержимым или старше `staleAfterMs` заменяется.
 */
export async function withLock<T>(
  dir: string,
  fn: () => T | Promise<T>,
  options: LockOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
  const pollMs = options.pollMs ?? DEFAULT_LOCK_POLL_MS;
  const staleAfterMs = options.staleAfterMs ?? DEFAULT_LOCK_STALE_MS;
  const lockPath = join(dir, LOCK_FILE);
  try {
    await mkdir(dir, { recursive: true });
  } catch (error) {
    throw new LockError(
      `cannot create lock directory ${dir}: ${(error as Error).message}`,
      { cause: error },
    );
  }
  const mine: LockRecord = {
    pid: process.pid,
    createdAt: new Date().toISOString(),
    token: randomUUID(),
  };
  const deadline = Date.now() + timeoutMs;
  let holder: LockHolder | undefined;
  for (;;) {
    if (await tryCreate(lockPath, mine)) {
      break;
    }
    const text = await readFile(lockPath, "utf8").catch(() => undefined);
    if (text === undefined) {
      continue;
    }
    const record = parseRecord(text);
    const age =
      record === undefined
        ? Number.POSITIVE_INFINITY
        : Date.now() - Date.parse(record.createdAt);
    if (
      record === undefined ||
      !isProcessAlive(record.pid) ||
      age > staleAfterMs
    ) {
      await breakStale(lockPath, text);
      continue;
    }
    holder = { pid: record.pid, createdAt: record.createdAt };
    if (Date.now() >= deadline) {
      throw new LockTimeoutError(lockPath, timeoutMs, holder);
    }
    await sleep(pollMs);
  }
  try {
    return await fn();
  } finally {
    const text = await readFile(lockPath, "utf8").catch(() => undefined);
    if (text !== undefined && parseRecord(text)?.token === mine.token) {
      await unlink(lockPath).catch(() => undefined);
    }
  }
}
