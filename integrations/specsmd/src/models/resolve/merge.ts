// EN: Layer merge of tier, effort and model for one stage, before constraints and availability.
// RU: Слияние слоев уровня, усилия и модели для одной стадии до ограничений и доступности.
import type { Catalogue } from "../catalog/types.js";
import type { Complexity, Effort, Tier } from "../config/scales.js";
import type { PersonalSettings, ProjectRules } from "../config/types.js";
import { notImplemented } from "./errors.js";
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

/**
 * EN: Last layer wins per field (catalogue, project, pin, personal); provenance names the layer.
 * RU: По каждому полю побеждает последний слой (каталог, проект, пин, персональный); источник называет слой.
 */
export function mergeStage(input: MergeInput): MergeResult {
  return notImplemented("mergeStage", input);
}
