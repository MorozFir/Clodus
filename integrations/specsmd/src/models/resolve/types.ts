// EN: Shapes of the resolution pipeline: layers, bolt models, assignments and the resolve context.
// RU: Формы конвейера разрешения: слои, модели болта, назначения и контекст разрешения.
import type { Catalogue } from "../catalog/types.js";
import type { Complexity, Effort, Tier } from "../config/scales.js";
import type { PersonalSettings, ProjectRules } from "../config/types.js";

// EN: Layers from the lowest to the highest precedence.
// RU: Слои от наименьшего приоритета к наибольшему.
export type Layer = "catalogue" | "project" | "pin" | "personal";
export type TierSource = Layer;
export type EffortSource = Layer | "personal-tier" | "tier_effort";
export type ModelSource =
  "project" | "pin" | "pin(legacy)" | "personal" | "profile" | "definition";
export type ComplexitySource = "rubric" | "override" | "defaulted";

export interface Pin {
  readonly tier?: Tier;
  readonly model?: string;
  readonly effort?: Effort;
  readonly stages?: readonly string[];
}

export interface BoltModels {
  readonly complexity: {
    readonly level: Complexity;
    readonly source: ComplexitySource;
  };
  readonly pin: Pin | null;
  // EN: Bolt type (`type` of `bolt.md`) when known; free routing excludes stages by it.
  // RU: Тип болта (`type` из `bolt.md`), если известен; по нему бесплатная маршрутизация исключает стадии.
  readonly type?: string;
  // EN: The pin comes from the legacy `executor` field; the model provenance is `pin(legacy)`.
  // RU: Пин получен из устаревшего поля `executor`; источник модели - `pin(legacy)`.
  readonly legacyPin?: boolean;
  // EN: Notes of the bolt reader, appended to the notes of every assignment.
  // RU: Примечания чтения болта, добавляемые к примечаниям каждого назначения.
  readonly notes?: readonly string[];
}

export interface Assignment {
  readonly stage: string;
  readonly client: string;
  readonly tier: Tier;
  readonly model: string;
  readonly effort: Effort;
  readonly client_effort: string | null;
  readonly complexity: {
    readonly level: Complexity;
    readonly source: ComplexitySource;
  };
  readonly provenance: {
    readonly tier: TierSource;
    readonly effort: EffortSource;
    readonly model: ModelSource;
  };
  readonly notes: readonly string[];
  readonly source: "resolved" | "definition" | "frozen";
}

export interface FrozenAssignment {
  readonly schema: "aidlc-model-assignment/v1";
  readonly bolt: string;
  readonly created: string;
  readonly stages: Readonly<Record<string, Assignment>>;
}

export interface ResolveContext {
  readonly catalogue: Catalogue;
  readonly project: ProjectRules;
  readonly personal: PersonalSettings;
  // EN: Directory of the role definitions (definition fallback).
  // RU: Каталог определений ролей (запасное разрешение по определению).
  readonly agentsDir: string;
  readonly client?: string;
  readonly bolt?: BoltModels;
  readonly frozen?: FrozenAssignment | null;
}
