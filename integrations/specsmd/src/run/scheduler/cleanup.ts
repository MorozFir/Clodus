// EN: Cleanup of an intent: stops the Orca workers of ended runs, then removes their bolt worktrees
// EN: (`git worktree remove`) and deletes their bolt branches (`git branch -d`), and marks the runs `cleaned`. Items of a
// EN: run without `ended` are kept (`running`), an unmerged branch (`unmerged`) and a worktree with changes (`dirty`)
// EN: too. Only worktrees registered in `git worktree list` on the branch `bolt/<id>` of a run of the intent are removed.
// RU: Очистка интента: останавливает воркеры Orca завершенных запусков, затем удаляет их worktree болтов
// RU: (`git worktree remove`) и ветки болтов (`git branch -d`) и помечает запуски `cleaned`. Элементы запуска без
// RU: `ended` сохраняются (`running`), как и неслитая ветка (`unmerged`) и worktree с изменениями (`dirty`). Удаляются
// RU: только worktree, зарегистрированные в `git worktree list` на ветке `bolt/<id>` запуска интента.
import { NotImplementedError } from "./errors.js";
import type { SchedulerPorts } from "./ports.js";
import type { CleanupResult } from "./types.js";

/**
 * EN: Context of the cleanup.
 * RU: Контекст очистки.
 */
export interface CleanupContext {
  readonly root: string;
  readonly now?: () => Date;
  readonly ports?: Partial<SchedulerPorts>;
}

/**
 * EN: Cleans the intent, or only `bolt` when given (stub).
 * RU: Очищает интент или только `bolt`, если он задан (заглушка).
 */
export function cleanupIntent(
  _ctx: CleanupContext,
  _options: { readonly intent: string; readonly bolt?: string },
): Promise<CleanupResult> {
  return Promise.reject(new NotImplementedError("cleanupIntent"));
}
