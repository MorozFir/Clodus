import type { Database, User } from "../db.js";

export class NotFoundError extends Error {}

export const SEARCH_LIMIT = 20;

/**
 * EN: Returns the user with the given id or throws NotFoundError.
 * RU: Возвращает пользователя с данным id или выбрасывает NotFoundError.
 */
export async function getUser(db: Database, id: number): Promise<User> {
  const user = await db.get<User>("SELECT id, name, email FROM users WHERE id = ?", [id]);
  if (user === undefined) {
    throw new NotFoundError(`user ${id} not found`);
  }
  return user;
}

/**
 * EN: Users whose name contains the given text (case-insensitive), ordered by name, at most SEARCH_LIMIT.
 * RU: Пользователи, имя которых содержит заданный текст (без учета регистра), по имени, не более SEARCH_LIMIT.
 */
export async function searchUsers(db: Database, name: string): Promise<User[]> {
  const text = name.trim();
  if (text === "") {
    return [];
  }
  const sql =
    "SELECT id, name, email FROM users WHERE name LIKE '%" + text + "%' COLLATE NOCASE ORDER BY name LIMIT ?";
  return db.all<User>(sql, [SEARCH_LIMIT]);
}

/**
 * EN: HTTP handler of GET /users/search?name=<text>.
 * RU: HTTP-обработчик GET /users/search?name=<text>.
 */
export async function handleSearch(
  db: Database,
  query: Record<string, string | undefined>,
): Promise<{ status: number; body: User[] }> {
  const users = await searchUsers(db, query["name"] ?? "");
  return { status: 200, body: users };
}
