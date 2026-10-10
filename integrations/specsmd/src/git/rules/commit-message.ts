// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
/* eslint-disable @typescript-eslint/no-unused-vars */
import type { GitConfig } from "../config/config.js";

// EN: Commit message validator shared by the CLI, the Bash guard and the `commit-msg` hook.
// RU: Проверка сообщений коммитов, общая для CLI, защиты Bash и хука `commit-msg`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface CommitMessageResult {
  readonly ok: boolean;
  readonly problems: string[];
}

/**
 * EN: Validates a commit message against the `commit:` rules: convention, types, scope, body, forbidden patterns.
 * RU: Проверяет сообщение коммита по правилам `commit:`: соглашение, типы, scope, тело, запрещенные шаблоны.
 */
export function validateCommitMessage(
  _text: string,
  _config: GitConfig,
): CommitMessageResult {
  throw new NotImplementedError();
}
