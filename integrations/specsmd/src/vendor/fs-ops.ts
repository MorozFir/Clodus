import { withLock, type LockOptions } from "../shared/fs-atomic.js";
import { join } from "node:path";

// EN: Locking and staged all-or-nothing file replacement used by every `aidlc-sync` command.
// RU: Блокировка и поэтапная замена файлов по принципу «все или ничего» для всех команд `aidlc-sync`.

export const LOCK_DIR = "vendor/specsmd";

/**
 * EN: Runs `fn` while holding the exclusive lock `vendor/specsmd/.lock`.
 * RU: Выполняет `fn`, удерживая эксклюзивную блокировку `vendor/specsmd/.lock`.
 */
export function withSyncLock<T>(
  root: string,
  fn: () => T | Promise<T>,
  options: LockOptions = {},
): Promise<T> {
  return withLock(join(root, LOCK_DIR), fn, options);
}
