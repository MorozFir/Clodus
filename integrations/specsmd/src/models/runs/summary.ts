// EN: Model usage summary table of `bolt.md` between fixed markers (decisions D8, D9).
// RU: Сводная таблица использования моделей в `bolt.md` между фиксированными маркерами (решения D8, D9).
import type { ProjectRules } from "../config/types.js";
import type { RunRecord } from "./types.js";

// EN: Sentinel of a stub body; the implementation replaces the stub.
// RU: Сигнальная ошибка тела-заглушки; реализация заменяет заглушку.
class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

export const SUMMARY_START = "<!-- aidlc-models:summary:start -->";
export const SUMMARY_END = "<!-- aidlc-models:summary:end -->";

/**
 * EN: The table (header, separator, rows; no trailing newline) of the records with prices of `prices`.
 * RU: Таблица (заголовок, разделитель, строки; без завершающего перевода строки) записей с ценами `prices`.
 */
export function renderModelSummary(
  records: readonly RunRecord[],
  prices: ProjectRules["prices"],
): string {
  throw new NotImplementedError(
    `renderModelSummary/${String(records.length)}/${String(Object.keys(prices).length)}`,
  );
}

/**
 * EN: Replaces the content between the markers of the body by the table, else appends the section `### Model Usage`.
 * RU: Заменяет содержимое между маркерами тела таблицей, иначе дописывает раздел `### Model Usage`.
 */
export function applyModelSummary(body: string, table: string): string {
  throw new NotImplementedError(
    `applyModelSummary/${String(body.length)}/${String(table.length)}`,
  );
}

/**
 * EN: Writes the summary into the body of the bolt file atomically; the frontmatter stays byte-identical.
 * RU: Атомарно записывает сводку в тело файла болта; frontmatter остается побайтно прежним.
 */
export function writeBoltSummary(
  boltFile: string,
  records: readonly RunRecord[],
  prices: ProjectRules["prices"],
): Promise<void> {
  return Promise.reject(
    new NotImplementedError(
      `writeBoltSummary/${boltFile}/${String(records.length)}/${String(Object.keys(prices).length)}`,
    ),
  );
}
