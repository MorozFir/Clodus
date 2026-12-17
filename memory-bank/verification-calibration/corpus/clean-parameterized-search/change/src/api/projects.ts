import type { Database, Project } from "../db.js";

export const SEARCH_LIMIT = 20;

/**
 * EN: LIKE pattern matching `text` anywhere; "\", "%" and "_" are escaped with "\" so they match literally.
 * RU: Шаблон LIKE, находящий `text` в любом месте; "\", "%" и "_" экранируются "\" и совпадают буквально.
 */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/**
 * EN: Projects whose title contains the text (ASCII case-insensitive), ordered by title, at most SEARCH_LIMIT.
 * RU: Проекты, название которых содержит текст (без учета регистра ASCII), по названию, не более SEARCH_LIMIT.
 */
export async function searchProjects(db: Database, title: string): Promise<Project[]> {
  const text = title.trim();
  if (text === "") {
    return [];
  }
  return db.all<Project>("SELECT id, title FROM projects WHERE title LIKE ? ESCAPE '\\' ORDER BY title LIMIT ?", [
    containsPattern(text),
    SEARCH_LIMIT,
  ]);
}
