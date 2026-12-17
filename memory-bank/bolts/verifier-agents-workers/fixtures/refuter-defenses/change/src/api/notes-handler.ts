import { InvalidNoteNameError, readNote } from '../notes/read-note.js';

// EN: Directory that holds all notes served by the API.
// RU: Каталог, в котором лежат все заметки, отдаваемые API.
const NOTES_ROOT = process.env.NOTES_ROOT ?? '/srv/notes';

export interface NoteRequest {
  query: Record<string, string | undefined>;
}

export interface NoteResponse {
  status: number;
  body: string;
}

// EN: GET /notes?name=<file>: returns the note body, 400 for an invalid name.
// RU: GET /notes?name=<file>: возвращает текст заметки, 400 для недопустимого имени.
export function getNote(req: NoteRequest): NoteResponse {
  const name = req.query.name ?? '';
  try {
    return { status: 200, body: readNote(NOTES_ROOT, name) };
  } catch (err) {
    if (err instanceof InvalidNoteNameError) {
      return { status: 400, body: 'invalid note name' };
    }
    throw err;
  }
}
