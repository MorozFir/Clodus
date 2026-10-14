// EN: Layer merge of tier, effort and model for one stage, before constraints and availability.
// RU: Слияние слоев уровня, усилия и модели для одной стадии до ограничений и доступности.
import type { Catalogue } from "../catalog/types.js";
import type { Complexity, Effort, Tier } from "../config/scales.js";
import type { PersonalSettings, ProjectRules } from "../config/types.js";
import { ModelConfigError } from "../config/errors.js";
import type { Layer, Pin, TierSource } from "./types.js";

export interface MergeInput {
  readonly catalogue: Catalogue;
  readonly project: ProjectRules;
  readonly personal: PersonalSettings;
  readonly pin: Pin | null;
  readonly stage: string;
  readonly level: Complexity;
}

export interface MergeResult {
  readonly tier: Tier;
  readonly tierSource: TierSource;
  readonly effort: Effort | null;
  readonly effortSource: Layer | null;
  readonly model: string | null;
  readonly modelSource: "project" | "pin" | "personal" | null;
}

// EN: Fields a layer may set for a stage.
// RU: Поля, которые слой может задать для стадии.
interface LayerRule {
  readonly tier?: Tier | undefined;
  readonly effort?: Effort | undefined;
  readonly model?: string | undefined;
}

function ruleOf<T>(
  rules: Readonly<Record<string, T>>,
  stage: string,
): T | undefined {
  return Object.hasOwn(rules, stage) ? rules[stage] : undefined;
}

/**
 * EN: Last layer wins per field (catalogue, project, pin, personal); provenance names the layer.
 * EN: A layer's own `tier` beats its `by_complexity`; a pin with `stages` applies only to the listed stages.
 * RU: По каждому полю побеждает последний слой (каталог, проект, пин, персональный); источник называет слой.
 * RU: Собственный `tier` слоя важнее его `by_complexity`; пин со `stages` действует только на перечисленные стадии.
 */
export function mergeStage(input: MergeInput): MergeResult {
  const { stage, level } = input;
  const catalogueRule = ruleOf(input.catalogue.stages, stage);
  const projectRule = ruleOf(input.project.stages, stage);
  const personalRule = ruleOf(input.personal.stages, stage);
  const pinApplies =
    input.pin !== null &&
    (input.pin.stages === undefined || input.pin.stages.includes(stage));
  const layers: [Layer, LayerRule | undefined][] = [
    [
      "catalogue",
      catalogueRule && {
        ...catalogueRule,
        tier: catalogueRule.tier ?? catalogueRule.by_complexity?.[level],
      },
    ],
    [
      "project",
      projectRule && {
        ...projectRule,
        tier: projectRule.tier ?? projectRule.by_complexity?.[level],
      },
    ],
    ["pin", pinApplies ? input.pin : undefined],
    [
      "personal",
      personalRule && {
        ...personalRule,
        tier: personalRule.tier ?? personalRule.by_complexity?.[level],
      },
    ],
  ];
  let tier: { value: Tier; source: TierSource } | undefined;
  let effort: { value: Effort; source: Layer } | undefined;
  let model:
    { value: string; source: "project" | "pin" | "personal" } | undefined;
  for (const [layer, rule] of layers) {
    if (rule?.tier !== undefined) {
      tier = { value: rule.tier, source: layer };
    }
    if (rule?.effort !== undefined) {
      effort = { value: rule.effort, source: layer };
    }
    if (rule?.model !== undefined && layer !== "catalogue") {
      model = { value: rule.model, source: layer };
    }
  }
  if (tier === undefined) {
    throw new ModelConfigError("model-catalog.yaml", [
      {
        path: `stages.${stage}`,
        message: "no layer sets a tier for the stage",
      },
    ]);
  }
  return {
    tier: tier.value,
    tierSource: tier.source,
    effort: effort?.value ?? null,
    effortSource: effort?.source ?? null,
    model: model?.value ?? null,
    modelSource: model?.source ?? null,
  };
}
