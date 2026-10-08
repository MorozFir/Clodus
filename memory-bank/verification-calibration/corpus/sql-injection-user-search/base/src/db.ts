// EN: Minimal database port used by the API handlers; implemented over SQLite in production.
// RU: Минимальный порт базы данных для обработчиков API; в продукте реализован поверх SQLite.
export interface Database {
  all<T>(sql: string, params: readonly unknown[]): Promise<T[]>;
  get<T>(sql: string, params: readonly unknown[]): Promise<T | undefined>;
}

export interface User {
  id: number;
  name: string;
  email: string;
}
