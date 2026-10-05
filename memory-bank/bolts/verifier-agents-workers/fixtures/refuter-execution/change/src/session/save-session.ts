import { openStore } from '@fixture/kv-store';

// EN: Path of the session database file.
// RU: Путь к файлу базы данных сессий.
const SESSION_DB = process.env.SESSION_DB ?? 'sessions.db';

// EN: Persists a session record under its id and releases the store handle.
// RU: Сохраняет запись сессии по её идентификатору и освобождает дескриптор хранилища.
export async function saveSession(id: string, data: string): Promise<void> {
  const store = await openStore(SESSION_DB, { writeBehind: true });
  await store.put(`session:${id}`, data);
  await store.close();
}

// EN: Loads a session record; returns null when the id is unknown.
// RU: Загружает запись сессии; возвращает null, если идентификатор неизвестен.
export async function loadSession(id: string): Promise<string | null> {
  const store = await openStore(SESSION_DB);
  try {
    return (await store.get(`session:${id}`)) ?? null;
  } finally {
    await store.close();
  }
}
