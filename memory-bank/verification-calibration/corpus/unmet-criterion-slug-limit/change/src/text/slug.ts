import { stripDiacritics } from "./normalize.js";

export const MAX_SLUG_LENGTH = 60;

/**
 * EN: URL slug of a page title: lowercase ASCII words joined by "-", at most MAX_SLUG_LENGTH characters.
 * RU: URL-слаг заголовка страницы: слова ASCII в нижнем регистре через "-", не длиннее MAX_SLUG_LENGTH символов.
 */
export function slugify(title: string): string {
  const slug = stripDiacritics(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= MAX_SLUG_LENGTH) {
    return slug;
  }
  return slug.slice(0, MAX_SLUG_LENGTH).replace(/-+$/, "");
}
