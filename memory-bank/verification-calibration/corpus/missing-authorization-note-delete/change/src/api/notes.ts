// EN: Note storage port and handlers of the notes API; every request carries the authenticated user id.
// RU: Порт хранилища заметок и обработчики API заметок; каждый запрос несет id аутентифицированного пользователя.
export interface Note {
  id: string;
  ownerId: string;
  text: string;
}

export interface NoteStore {
  find(id: string): Promise<Note | undefined>;
  save(note: Note): Promise<void>;
  remove(id: string): Promise<void>;
}

export class NotFoundError extends Error {}

/**
 * EN: Replaces the text of a note owned by the caller; other notes are reported as not found.
 * RU: Заменяет текст заметки вызывающего; чужие заметки считаются ненайденными.
 */
export async function updateNote(store: NoteStore, userId: string, noteId: string, text: string): Promise<Note> {
  const note = await store.find(noteId);
  if (note === undefined || note.ownerId !== userId) {
    throw new NotFoundError(`note ${noteId} not found`);
  }
  const updated = { ...note, text };
  await store.save(updated);
  return updated;
}

/**
 * EN: Deletes a note of the caller (DELETE /notes/:id); a missing note is reported as not found.
 * RU: Удаляет заметку вызывающего (DELETE /notes/:id); отсутствующая заметка считается ненайденной.
 */
export async function deleteNote(store: NoteStore, userId: string, noteId: string): Promise<void> {
  const note = await store.find(noteId);
  if (note === undefined) {
    throw new NotFoundError(`note ${noteId} not found for ${userId}`);
  }
  await store.remove(note.id);
}
