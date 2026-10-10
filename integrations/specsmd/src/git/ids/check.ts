// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
/* eslint-disable @typescript-eslint/no-unused-vars */
import type { GitConfig } from "../config/config.js";

// EN: Uniqueness check of ids against the work tree, the remote base branch, branch names and worktrees.
// RU: Проверка уникальности идентификаторов по рабочему дереву, удаленной базовой ветке, именам веток и worktree.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export type IdKind = "intent" | "unit" | "bolt" | "story";

export interface CheckIdOptions {
  readonly root: string;
  readonly kind: IdKind;
  readonly id: string;
  readonly intent?: string;
  readonly unit?: string;
  readonly config: GitConfig;
  /** EN: Run `git fetch --prune` first; default true. RU: Сначала выполнить `git fetch --prune`; по умолчанию true. */
  readonly fetch?: boolean;
}

export interface CheckIdResult {
  readonly status: "free" | "taken" | "incomplete";
  readonly locations: string[];
  readonly warnings: string[];
}

/**
 * EN: Reports whether `id` is free, taken (with every location) or not fully checked.
 * RU: Сообщает, свободен ли `id`, занят (со всеми местами) или проверен не полностью.
 */
// eslint-disable-next-line @typescript-eslint/require-await
export async function checkId(
  _options: CheckIdOptions,
): Promise<CheckIdResult> {
  throw new NotImplementedError();
}
