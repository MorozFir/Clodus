import type { Database, User } from "../db.js";

export class NotFoundError extends Error {}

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
