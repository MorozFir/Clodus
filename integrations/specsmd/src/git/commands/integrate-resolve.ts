/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/require-await */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { IntegrationTarget } from "../messages/templates.js";
import type { ProviderName } from "../worktree/types.js";
import type { StartEnvironment } from "./start-context.js";

// EN: Resolution of the work branch, its worktree and the topic worktree of an integration.
// RU: Определение рабочей ветки, ее worktree и worktree ветки topic для интеграции.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface ResolvedWork {
  readonly target: IntegrationTarget;
  readonly intent: string;
  /** EN: Unit of a bolt. RU: Модуль болта. */
  readonly unit?: string;
  readonly branch: string;
  readonly worktree: string;
  readonly provider: ProviderName;
  /** EN: True when the branch is recorded in a `git:` block, false when it is built from the ids. RU: Истина, если ветка записана в блоке `git:`, ложь, если она построена по идентификаторам. */
  readonly recorded: boolean;
}

export interface ResolvedTopic {
  readonly topic: string;
  readonly worktree: string;
}

/**
 * EN: The work branch of the target and the worktree that has it checked out (`git worktree list`); refuses (exit 3)
 * EN: when the branch or its worktree is missing or the bolt belongs to another intent.
 * RU: Рабочая ветка цели и worktree, в котором она выбрана (`git worktree list`); отказывает (код 3), если ветки или
 * RU: ее worktree нет либо болт принадлежит другому интенту.
 */
export async function resolveWorkBranch(
  _environment: StartEnvironment,
  _intent: string,
  _target: IntegrationTarget,
): Promise<ResolvedWork> {
  throw new NotImplementedError();
}

/**
 * EN: The recorded topic branch and its worktree, checked against `git worktree list`; refuses (exit 3) otherwise.
 * RU: Записанная ветка topic и ее worktree, сверенные с `git worktree list`; иначе отказ (код 3).
 */
export async function resolveTopicWorktree(
  _environment: StartEnvironment,
  _intent: string,
): Promise<ResolvedTopic> {
  throw new NotImplementedError();
}
