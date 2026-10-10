// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { GitRun, OrcaClient, WorktreeProvider } from "./types.js";
/* eslint-disable @typescript-eslint/no-unused-vars */

// EN: Orca provider: creates through `OrcaClient`, then verifies and renames the branch with git.
// RU: Провайдер Orca: создает через `OrcaClient`, затем проверяет и переименовывает ветку средствами git.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface OrcaProviderOptions {
  /** EN: Repository whose branches are verified. RU: Репозиторий, ветки которого проверяются. */
  readonly root: string;
  readonly orca: OrcaClient;
  readonly git?: GitRun;
}

export function createOrcaProvider(
  _options: OrcaProviderOptions,
): WorktreeProvider {
  throw new NotImplementedError();
}
