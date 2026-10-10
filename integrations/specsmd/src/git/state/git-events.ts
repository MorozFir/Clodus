// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.

/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/require-await */
// EN: Git events table of `inception-log.md` and `construction-log.md`.
// RU: Таблица событий git в `inception-log.md` и `construction-log.md`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface GitEvent {
  /** EN: ISO 8601 UTC with seconds precision. RU: ISO 8601 UTC с точностью до секунд. */
  readonly timestamp: string;
  readonly event: string;
  readonly branch: string;
  readonly worktree: string;
  readonly commit: string;
}

/**
 * EN: Appends a row to the table `| Timestamp | Event | Branch | Worktree | Commit |`, creating the table when absent.
 * RU: Добавляет строку в таблицу `| Timestamp | Event | Branch | Worktree | Commit |`, создавая таблицу при отсутствии.
 */
export async function appendGitEvent(
  _logFile: string,
  _event: GitEvent,
): Promise<void> {
  throw new NotImplementedError();
}
