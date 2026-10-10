/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/require-await */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { GitRun } from "../worktree/types.js";
import type { Change } from "./changes.js";

// EN: Reading of the diffs that the messages list.
// RU: Чтение diff, которые перечисляют сообщения.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Staged changes below `pathspecs`: `git diff --cached --name-status -z --no-renames -- <pathspecs>`.
 * RU: Проиндексированные изменения в `pathspecs`: `git diff --cached --name-status -z --no-renames -- <pathspecs>`.
 */
export async function stagedChanges(
  _run: GitRun,
  _cwd: string,
  _pathspecs: readonly string[],
): Promise<Change[]> {
  throw new NotImplementedError();
}

/**
 * EN: Changes of `branch` against the merge base with `topic`: `git diff --name-status -z --no-renames <topic>...<branch>`.
 * RU: Изменения `branch` относительно общего предка с `topic`: `git diff --name-status -z --no-renames <topic>...<branch>`.
 */
export async function branchChanges(
  _run: GitRun,
  _cwd: string,
  _topic: string,
  _branch: string,
): Promise<Change[]> {
  throw new NotImplementedError();
}
