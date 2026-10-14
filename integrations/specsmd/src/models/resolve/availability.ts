// EN: Candidate selection and the fallback walk over tiers by the `on_unavailable` policy.
// RU: Выбор кандидата и обход уровней по политике `on_unavailable`.
import type { Tier } from "../config/scales.js";
import type {
  EffectiveProfile,
  OnUnavailable,
  PersonalSettings,
  ProjectRules,
} from "../config/types.js";
import type { TierBounds } from "./constraints.js";
import { notImplemented } from "./errors.js";

export interface SelectInput {
  readonly stage: string;
  readonly tier: Tier;
  readonly bounds: TierBounds;
  readonly policy: OnUnavailable;
  readonly profile: EffectiveProfile;
  readonly project: ProjectRules;
  readonly personal: PersonalSettings;
}

/**
 * EN: Models of a tier; empty for a missing tier, an unsupported tier and a tier without a `models` list.
 * RU: Модели уровня; пусто для отсутствующего уровня, неподдерживаемого уровня и уровня без списка `models`.
 */
export function tierCandidates(
  profile: EffectiveProfile,
  tier: Tier,
): string[] {
  return notImplemented("tierCandidates", profile, tier);
}

/**
 * EN: First available candidate of the tier, else the walk of the policy within the bounds, else `ResolutionError`.
 * RU: Первый доступный кандидат уровня, иначе обход по политике в границах, иначе `ResolutionError`.
 */
export function selectModel(input: SelectInput): {
  tier: Tier;
  model: string;
  note: string | null;
} {
  return notImplemented("selectModel", input);
}
