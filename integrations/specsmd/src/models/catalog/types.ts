// EN: Typed shapes of the built-in stage catalogue (design 2.2) and of the results of its consumers.
// RU: Типизированные формы встроенного каталога стадий (дизайн 2.2) и результатов его потребителей.
import type { ClientDescriptor } from "../config/types.js";
import type { Complexity, Effort, Tier } from "../config/scales.js";

// EN: Sentinel raised by function bodies that are not implemented yet.
// RU: Сентинел, который выбрасывают еще не реализованные тела функций.
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`not implemented: ${what}`);
    this.name = "NotImplementedError";
  }
}

// EN: Raises the sentinel; the arguments are accepted so stub parameters stay used.
// RU: Выбрасывает сентинел; аргументы принимаются, чтобы параметры заглушек оставались использованными.
export function notImplemented(
  what: string,
  ...args: readonly unknown[]
): never {
  throw new NotImplementedError(`${what}/${String(args.length)}`);
}

export interface StageEntry {
  readonly tier?: Tier;
  readonly by_complexity?: Readonly<Record<Complexity, Tier>>;
  readonly effort?: Effort;
  readonly interactive?: boolean;
}

export interface Catalogue {
  readonly schema: string;
  readonly tier_effort: Readonly<Record<Tier, Effort>>;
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
}
