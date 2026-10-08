import Database from 'better-sqlite3';

const db = new Database(process.env.USER_DB ?? 'users.db');

export function all(sql: string, ...params: unknown[]): unknown[] {
  return db.prepare(sql).all(...params);
}
