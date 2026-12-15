// EN: Ordered scales of tiers, efforts and complexities with comparison and stepping helpers.
// RU: Упорядоченные шкалы уровней, усилий и сложности с функциями сравнения и перехода к соседу.

export type Tier = "fast" | "standard" | "deep";
export type Effort = "low" | "medium" | "high" | "max";
export type Complexity = "low" | "medium" | "high";

// EN: Tier of a client profile: a stage tier or `free`, the tier of models that cost nothing; stages never resolve to it.
// RU: Уровень профиля клиента: уровень стадии или `free` - уровень бесплатных моделей; стадии на него не разрешаются.
export const FREE_TIER = "free";
export type ClientTier = Tier | typeof FREE_TIER;

// EN: Ordered low -> high.
// RU: Порядок от низкого к высокому.
export const TIERS: readonly Tier[] = ["fast", "standard", "deep"];
export const EFFORTS: readonly Effort[] = ["low", "medium", "high", "max"];
export const COMPLEXITIES: readonly Complexity[] = ["low", "medium", "high"];

const isMember = <T extends string>(
  scale: readonly T[],
  value: unknown,
): value is T => typeof value === "string" && scale.some((v) => v === value);

const compareIn = <T extends string>(scale: readonly T[], a: T, b: T): number =>
  scale.indexOf(a) - scale.indexOf(b);

const stepIn = <T extends string>(
  scale: readonly T[],
  value: T,
  delta: 1 | -1,
): T | null => {
  const index = scale.indexOf(value);
  if (index === -1) {
    return null;
  }
  return scale[index + delta] ?? null;
};

/** EN: True only for the exact lower-case scale value. RU: Истина только для точного значения шкалы в нижнем регистре. */
export function isTier(value: unknown): value is Tier {
  return isMember(TIERS, value);
}
export function isEffort(value: unknown): value is Effort {
  return isMember(EFFORTS, value);
}
export function isComplexity(value: unknown): value is Complexity {
  return isMember(COMPLEXITIES, value);
}

/** EN: Negative, zero or positive by scale order. RU: Отрицательное число, ноль или положительное по порядку шкалы. */
export function compareTier(a: Tier, b: Tier): number {
  return compareIn(TIERS, a, b);
}
export function compareEffort(a: Effort, b: Effort): number {
  return compareIn(EFFORTS, a, b);
}
export function compareComplexity(a: Complexity, b: Complexity): number {
  return compareIn(COMPLEXITIES, a, b);
}

/** EN: Neighbour in direction `delta`, or `null` beyond an end. RU: Сосед в направлении `delta` или `null` за краем. */
export function stepTier(value: Tier, delta: 1 | -1): Tier | null {
  return stepIn(TIERS, value, delta);
}
export function stepEffort(value: Effort, delta: 1 | -1): Effort | null {
  return stepIn(EFFORTS, value, delta);
}
export function stepComplexity(
  value: Complexity,
  delta: 1 | -1,
): Complexity | null {
  return stepIn(COMPLEXITIES, value, delta);
}
