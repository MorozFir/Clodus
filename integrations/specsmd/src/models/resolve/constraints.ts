// EN: Project constraints applied after the merge: tier bounds and model lists.
// RU: Ограничения проекта, применяемые после слияния: границы уровня и списки моделей.
import { ModelConfigError } from "../config/errors.js";
import { TIERS, compareTier, type Tier } from "../config/scales.js";
import type {
  EffectiveProfile,
  PersonalSettings,
  ProjectRules,
} from "../config/types.js";

export interface TierBounds {
  readonly min: Tier;
  readonly max: Tier;
}

/**
 * EN: Bounds of a stage; defaults `fast`..`deep`; `min_tier` above `max_tier` is a `ModelConfigError`.
 * RU: Границы стадии; по умолчанию `fast`..`deep`; `min_tier` выше `max_tier` - это `ModelConfigError`.
 */
export function stageBounds(project: ProjectRules, stage: string): TierBounds {
  const constraint = Object.hasOwn(project.constraints.stages, stage)
    ? project.constraints.stages[stage]
    : undefined;
  const min = constraint?.min_tier ?? "fast";
  const max = constraint?.max_tier ?? "deep";
  if (compareTier(min, max) > 0) {
    throw new ModelConfigError("models.yaml", [
      {
        path: `constraints.stages.${stage}`,
        message: `min_tier ${min} is above max_tier ${max}`,
      },
    ]);
  }
  return { min, max };
}

/**
 * EN: Tier inside the bounds and the note `clamped: <from> -> <to> (min_tier|max_tier)`; `null` when unchanged.
 * RU: Уровень внутри границ и примечание `clamped: <from> -> <to> (min_tier|max_tier)`; `null`, если без изменений.
 */
export function clampTier(
  tier: Tier,
  bounds: TierBounds,
): { tier: Tier; note: string | null } {
  if (compareTier(tier, bounds.min) < 0) {
    return {
      tier: bounds.min,
      note: `clamped: ${tier} -> ${bounds.min} (min_tier)`,
    };
  }
  if (compareTier(tier, bounds.max) > 0) {
    return {
      tier: bounds.max,
      note: `clamped: ${tier} -> ${bounds.max} (max_tier)`,
    };
  }
  return { tier, note: null };
}

// EN: Name of the first list that rejects the model, or `null` when every list accepts it.
// RU: Имя первого списка, отвергающего модель, или `null`, если все списки ее принимают.
function rejectingList(
  model: string,
  project: ProjectRules,
  personal: PersonalSettings,
): string | null {
  const { forbidden_models, allowed_models } = project.constraints;
  if (forbidden_models.includes(model)) {
    return "forbidden_models";
  }
  if (allowed_models !== null && !allowed_models.includes(model)) {
    return "allowed_models";
  }
  if (personal.unavailable_models.includes(model)) {
    return "unavailable_models";
  }
  if (
    personal.available_models !== null &&
    !personal.available_models.includes(model)
  ) {
    return "available_models";
  }
  return null;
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
  const list = model === null ? null : rejectingList(model, project, personal);
  return list === null
    ? { model, note: null }
    : { model: null, note: `dropped: ${String(model)} (${list})` };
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
  return models.filter(
    (model) => rejectingList(model, project, personal) === null,
  );
}

/**
 * EN: Note `dropped: <model> (min_tier|max_tier)` when the profile lists the model only in tiers outside the bounds;
 * EN: `null` for a model listed inside the bounds or in no tier.
 * RU: Примечание `dropped: <model> (min_tier|max_tier)`, если профиль перечисляет модель только в уровнях вне границ;
 * RU: `null` для модели, перечисленной внутри границ или ни в одном уровне.
 */
export function checkModelBounds(
  model: string,
  profile: EffectiveProfile,
  bounds: TierBounds,
): string | null {
  const tiers = TIERS.filter((tier) => {
    const entry = profile.tiers[tier];
    return entry?.unsupported !== true && (entry?.models ?? []).includes(model);
  });
  if (
    tiers.length === 0 ||
    tiers.some(
      (tier) =>
        compareTier(tier, bounds.min) >= 0 &&
        compareTier(tier, bounds.max) <= 0,
    )
  ) {
    return null;
  }
  const below = tiers.some((tier) => compareTier(tier, bounds.min) < 0);
  return `dropped: ${model} (${below ? "min_tier" : "max_tier"})`;
}
