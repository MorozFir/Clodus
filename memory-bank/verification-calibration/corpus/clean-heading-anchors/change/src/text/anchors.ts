const HEADING = /^#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^(```|~~~)/;

/**
 * EN: Anchor text of one heading: lowercase, characters other than letters, digits, spaces and "-" removed,
 * EN: whitespace runs replaced by "-".
 * RU: Текст якоря одного заголовка: нижний регистр, удалены символы кроме букв, цифр, пробелов и "-",
 * RU: последовательности пробелов заменены на "-".
 */
export function anchorSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

/**
 * EN: Anchors of the headings of a Markdown document in order; repeated anchors get the first free suffix -1, -2, ...
 * EN: Lines inside fenced code blocks are not headings.
 * RU: Якоря заголовков документа Markdown по порядку; повторы получают первый свободный суффикс -1, -2, ...
 * RU: Строки внутри огороженных блоков кода заголовками не являются.
 */
export function headingAnchors(markdown: string): string[] {
  const used = new Set<string>();
  const anchors: string[] = [];
  let fence: string | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const marker = FENCE.exec(line)?.[1];
    if (marker !== undefined) {
      if (fence === null) {
        fence = marker;
      } else if (marker === fence) {
        fence = null;
      }
      continue;
    }
    if (fence !== null) {
      continue;
    }
    const text = HEADING.exec(line)?.[1];
    const base = text === undefined ? "" : anchorSlug(text);
    if (!/[\p{L}\p{N}]/u.test(base)) {
      continue;
    }
    let anchor = base;
    for (let n = 1; used.has(anchor); n += 1) {
      anchor = `${base}-${n}`;
    }
    used.add(anchor);
    anchors.push(anchor);
  }
  return anchors;
}
