// EN: Project constraints applied after the merge: tier bounds and model lists.
// RU: Ограничения проекта, применяемые после слияния: границы уровня и списки моделей.
import type { Tier } from "../config/scales.js";
import type { PersonalSettings, ProjectRules } from "../config/types.js";
import { notImplemented } from "./errors.js";

export interface TierBounds {
  readonly min: Tier;
  readonly max: Tier;
}

/**
 * EN: Bounds of a stage; defaults `fast`..`deep`; `min_tier` above `max_tier` is a `ModelConfigError`.
 * RU: Границы стадии; по умолчанию `fast`..`deep`; `min_tier` выше `max_tier` - это `ModelConfigError`.
 */
export function stageBounds(project: ProjectRules, stage: string): TierBounds {
  return notImplemented("stageBounds", project, stage);
}

/**
 * EN: Tier inside the bounds and the note `clamped: <from> -> <to> (min_tier|max_tier)`; `null` when unchanged.
 * RU: Уровень внутри границ и примечание `clamped: <from> -> <to> (min_tier|max_tier)`; `null`, если без изменений.
 */
export function clampTier(
  tier: Tier,
  bounds: TierBounds,
): { tier: Tier; note: string | null } {
  return notImplemented("clampTier", tier, bounds);
}

/**
 * EN: Drops an explicit model that is forbidden, not allowed, unavailable or outside the available list;
 * EN: the note is `dropped: <model> (<list name>)`.
 * RU: Отбрасывает явную модель, если она запрещена, не разрешена, недоступна или вне списка доступных;
 * RU: примечание имеет вид `dropped: <model> (<имя списка>)`.
 */
export function checkExplicitModel(
  model: string | null,
  project: ProjectRules,
  personal: PersonalSettings,
): { model: string | null; note: string | null } {
  return notImplemented("checkExplicitModel", model, project, personal);
}

/**
 * EN: Models that survive the person's availability lists and the project's forbidden and allowed lists, in order.
 * RU: Модели, прошедшие списки доступности пользователя и списки запрещенных и разрешенных моделей проекта, по порядку.
 */
export function filterCandidates(
  models: readonly string[],
  project: ProjectRules,
  personal: PersonalSettings,
): string[] {
  return notImplemented("filterCandidates", models, project, personal);
}
