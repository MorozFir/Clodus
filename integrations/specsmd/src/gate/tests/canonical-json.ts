// EN: Deterministic JSON serialization: object keys are sorted, arrays keep their order.
// RU: Детерминированная сериализация JSON: ключи объектов отсортированы, порядок массивов сохраняется.

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => sortKeys(item));
  }
  if (typeof value === "object" && value !== null) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = sortKeys((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

/**
 * EN: Two-space indented JSON with sorted keys and a trailing newline.
 * RU: JSON с отступом в два пробела, отсортированными ключами и завершающим переводом строки.
 */
export function canonicalJson(value: unknown): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}
