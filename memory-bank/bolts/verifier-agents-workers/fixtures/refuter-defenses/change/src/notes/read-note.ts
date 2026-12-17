import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// EN: Accepted note names: lowercase letters, digits and dashes, with the .md extension.
// RU: Допустимые имена заметок: строчные буквы, цифры и дефисы, с расширением .md.
const NOTE_NAME = /^[a-z0-9-]+\.md$/;

// EN: Raised when a requested note name does not match NOTE_NAME.
// RU: Выбрасывается, когда запрошенное имя заметки не соответствует NOTE_NAME.
export class InvalidNoteNameError extends Error {
  constructor(name: string) {
    super(`invalid note name: ${name}`);
    this.name = 'InvalidNoteNameError';
  }
}

// EN: Reads a note from the notes root by its file name.
// RU: Читает заметку из корня заметок по имени файла.
export function readNote(root: string, name: string): string {
  if (!NOTE_NAME.test(name)) {
    throw new InvalidNoteNameError(name);
  }
  return readFileSync(join(root, name), 'utf8');
}
