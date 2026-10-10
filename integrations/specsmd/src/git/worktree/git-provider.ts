// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { GitRun, WorktreeProvider } from "./types.js";
/* eslint-disable @typescript-eslint/no-unused-vars */

// EN: Git provider: `git worktree add -b <branch> <root>/<branch with / as -> <base>`.
// RU: Провайдер git: `git worktree add -b <ветка> <корень>/<ветка с / как -> <основа>`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface GitProviderOptions {
  /** EN: Repository whose worktrees are managed. RU: Репозиторий, чьими worktree управляют. */
  readonly root: string;
  /** EN: Directory that holds the created worktrees. RU: Каталог, в котором создаются worktree. */
  readonly worktreeRoot: string;
  readonly git?: GitRun;
}

export function createGitProvider(
  _options: GitProviderOptions,
): WorktreeProvider {
  throw new NotImplementedError();
}
