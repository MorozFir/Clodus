// EN: Typed shapes of the built-in stage catalogue (design 2.2) and of the results of its consumers.
// RU: Типизированные формы встроенного каталога стадий (дизайн 2.2) и результатов его потребителей.
import type { ClientDescriptor } from "../config/types.js";
import type { Complexity, Effort, Tier } from "../config/scales.js";

export interface StageEntry {
  readonly tier?: Tier;
  readonly by_complexity?: Readonly<Record<Complexity, Tier>>;
  readonly effort?: Effort;
  readonly interactive?: boolean;
}

export interface Catalogue {
  readonly schema: string;
  readonly tier_effort: Readonly<Record<Tier, Effort>>;
  // EN: Effort of a stage without a declared effort, by bolt complexity; absent in older catalogues (then
  // EN: `tier_effort` applies).
  // RU: Усилие стадии без объявленного усилия по сложности болта; отсутствует в старых каталогах (тогда
  // RU: действует `tier_effort`).
  readonly effort_by_complexity?: Readonly<Record<Complexity, Effort>>;
  readonly clients: Readonly<Record<string, ClientDescriptor>>;
  readonly stages: Readonly<Record<string, StageEntry>>;
}

// EN: Default of one stage at one complexity.
// RU: Значение по умолчанию одной стадии при одной сложности.
export interface StageDefault {
  readonly tier: Tier;
  readonly effort: Effort;
  readonly interactive: boolean;
}

// EN: Result of the definition fallback of a `verify.*` role.
// RU: Результат запасного разрешения роли `verify.*` по ее определению.
export interface DefinitionResolution {
  readonly stage: string;
  readonly tier: Tier;
  readonly effort: Effort;
  readonly model: string;
  readonly source: "definition";
}

export interface CoverageResult {
  // EN: Keys mapped from a definition but absent from the catalogue.
  // RU: Ключи, на которые отображается определение, но которых нет в каталоге.
  readonly missing: string[];
  // EN: Catalogue keys that no definition maps to.
  // RU: Ключи каталога, на которые не отображается ни одно определение.
  readonly orphans: string[];
  // EN: Definitions without a mapping entry.
  // RU: Определения без записи в таблице отображения.
  readonly unmapped: string[];
  // EN: Exempt catalogue keys that are absent from the catalogue or mapped by a definition.
  // RU: Исключенные ключи каталога, которых нет в каталоге или на которые отображается определение.
  readonly staleExemptions: string[];
}
