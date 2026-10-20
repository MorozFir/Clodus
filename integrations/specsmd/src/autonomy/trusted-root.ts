// EN: Trusted source of the autonomy level for a decision taken in a bolt worktree (branch `bolt/<id>`): the topic branch
// EN: and topic worktree come from `requirements.md` at the gate state's `base_commit`, the level from the topic worktree
// EN: (when checked out on the topic branch) or from the topic branch itself; files of the bolt worktree are ignored.
// EN: Any inconsistency fails closed.
// RU: Доверенный источник уровня автономии для решения в рабочем дереве болта (ветка `bolt/<id>`): тематическая ветка и
// RU: тематическое рабочее дерево берутся из `requirements.md` на `base_commit` состояния ворот, уровень - из
// RU: тематического рабочего дерева (если в нем выгружена тематическая ветка) или из самой тематической ветки; файлы
// RU: рабочего дерева болта игнорируются. Любое несоответствие приводит к отказу в безопасную сторону.
/* eslint-disable @typescript-eslint/no-unused-vars -- EN: stub parameters; RU: параметры заглушки */
import { NotImplementedError } from "../metrics/types.js";
import type { AutonomyLevel } from "./rules.js";

export type TrustedLevel =
  | {
      readonly status: "trusted";
      readonly level: AutonomyLevel;
      // EN: Where the level was read (work tree path or `<branch>:<file>`).
      // RU: Откуда прочитан уровень (путь рабочего дерева или `<branch>:<file>`).
      readonly source: string;
      // EN: Coordinator work tree for the event log, or `null` when only the branch could be read.
      // RU: Рабочее дерево координатора для журнала событий либо `null`, если прочитана только ветка.
      readonly coordinatorRoot: string | null;
    }
  | {
      readonly status: "fail-closed";
      // EN: Names the source that could not be read or did not match.
      // RU: Называет источник, который не удалось прочитать или который не совпал.
      readonly reason: string;
    };

/**
 * EN: Trusted level of `intent` for a decision taken in the work tree `root` (stub).
 * RU: Доверенный уровень намерения `intent` для решения, принимаемого в рабочем дереве `root` (заглушка).
 */
export function resolveTrustedLevel(
  _root: string,
  _intent: string,
): Promise<TrustedLevel> {
  return Promise.reject(new NotImplementedError("resolveTrustedLevel"));
}
