// EN: Candidate selection and the fallback walk over tiers by the `on_unavailable` policy.
// RU: Выбор кандидата и обход уровней по политике `on_unavailable`.
import { compareTier, stepTier, type Tier } from "../config/scales.js";
import type {
  EffectiveProfile,
  OnUnavailable,
  PersonalSettings,
  ProjectRules,
} from "../config/types.js";
import type { TierBounds } from "./constraints.js";
import { filterCandidates } from "./constraints.js";
import { ResolutionError } from "./errors.js";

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
  const entry = profile.tiers[tier];
  return entry === undefined || entry.unsupported === true
    ? []
    : [...((entry.models as readonly string[] | undefined) ?? [])];
}

// EN: Tiers to try in order: the start tier, then its neighbours in the policy direction while inside the bounds.
// RU: Уровни для перебора по порядку: начальный, затем соседи в направлении политики, пока они внутри границ.
function walkOrder(
  tier: Tier,
  bounds: TierBounds,
  policy: OnUnavailable,
): Tier[] {
  const order = [tier];
  if (policy === "fail") {
    return order;
  }
  const delta = policy === "nearest-higher" ? 1 : -1;
  const limit = delta === 1 ? bounds.max : bounds.min;
  let next = stepTier(tier, delta);
  while (next !== null && compareTier(next, limit) * delta <= 0) {
    order.push(next);
    next = stepTier(next, delta);
  }
  return order;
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
  const excluded = new Set<string>();
  for (const candidate of walkOrder(input.tier, input.bounds, input.policy)) {
    const all = tierCandidates(input.profile, candidate);
    const usable = filterCandidates(all, input.project, input.personal);
    const model = usable[0];
    if (model !== undefined) {
      return {
        tier: candidate,
        model,
        note:
          candidate === input.tier
            ? null
            : `fallback: ${input.tier} -> ${candidate}`,
      };
    }
    for (const id of all) {
      excluded.add(id);
    }
  }
  const unavailable = [...excluded].sort();
  throw new ResolutionError(
    `stage ${input.stage}: no available model for tier ${input.tier} (unavailable: ${unavailable.length === 0 ? "none" : unavailable.join(", ")})`,
    { stage: input.stage, tier: input.tier, unavailable },
  );
}
