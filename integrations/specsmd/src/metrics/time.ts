// EN: Parsing of the times that the metric readers meet: frontmatter values and event log fields.
// RU: Разбор времен, которые встречаются читателям метрик: значения frontmatter и поля журнала событий.

// EN: ISO 8601 date and time without any offset or `Z`.
// RU: Дата и время ISO 8601 без смещения и без `Z`.
const NO_OFFSET = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;

/**
 * EN: Epoch milliseconds of a time (text or date); a text without an offset is read as UTC, never as local time. `null`
 * EN: when the value is absent or not a time.
 * RU: Миллисекунды эпохи для времени (текст или дата); текст без смещения читается как UTC, а не как местное время.
 * RU: `null`, если значения нет или это не время.
 */
export function parseInstant(value: unknown): number | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.getTime();
  }
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  const text = NO_OFFSET.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : parsed;
}
