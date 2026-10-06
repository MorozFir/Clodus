/**
 * EN: Removes diacritics: "Crème brûlée" -> "Creme brulee".
 * RU: Удаляет диакритические знаки: "Crème brûlée" -> "Creme brulee".
 */
export function stripDiacritics(text: string): string {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "");
}
