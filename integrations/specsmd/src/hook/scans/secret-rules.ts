/**
 * EN: Portable secret rule in the shared catalog.
 * RU: Переносимое правило секрета из общего каталога.
 */
export interface SecretRule {
  readonly id: string;
  readonly pattern: string;
  readonly flags?: string;
  readonly accept?: "mixed-value";
}

/**
 * EN: Loads portable rules from versioned catalog text.
 * RU: Загружает переносимые правила из текста версионированного каталога.
 */
export function loadSecretRules(data: string): readonly SecretRule[];
export function loadSecretRules(): readonly SecretRule[] {
  throw new Error("NotImplementedError");
}

/**
 * EN: Returns the first matching rule id, or undefined for harmless text.
 * RU: Возвращает идентификатор первого совпавшего правила либо undefined для безопасного текста.
 */
export function scanSecretText(
  text: string,
  rules: readonly SecretRule[],
): string | undefined;
export function scanSecretText(): string | undefined {
  throw new Error("NotImplementedError");
}
