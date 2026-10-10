/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.

// EN: Change list of a name-status diff: parsing, modules and the text of the body of a message.
// RU: Список изменений name-status diff: разбор, модули и текст тела сообщения.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Change kind as printed by git; `U` and `X` are unmerged and unknown entries.
 * RU: Вид изменения, как его печатает git; `U` и `X` - неслитые и неизвестные записи.
 */
export type ChangeKind = "A" | "M" | "D" | "T" | "U" | "X";

export interface Change {
  readonly kind: ChangeKind;
  readonly path: string;
}

export interface ModuleGroup {
  readonly module: string;
  readonly changes: Change[];
}

/**
 * EN: Parses the output of `git diff --name-status -z --no-renames`: pairs of kind and path separated by NUL.
 * RU: Разбирает вывод `git diff --name-status -z --no-renames`: пары вида и пути, разделенные NUL.
 */
export function parseNameStatus(_output: string): Change[] {
  throw new NotImplementedError();
}

/**
 * EN: Module of a path: its first two directory segments, `.` for a path without a directory.
 * RU: Модуль пути: его первые два сегмента каталога, `.` для пути без каталога.
 */
export function moduleOf(_path: string): string {
  throw new NotImplementedError();
}

/**
 * EN: Groups changes by module; modules are sorted by name, changes keep their order inside a module.
 * RU: Группирует изменения по модулям; модули отсортированы по имени, изменения сохраняют порядок внутри модуля.
 */
export function groupByModule(_changes: readonly Change[]): ModuleGroup[] {
  throw new NotImplementedError();
}

/**
 * EN: Text of the change list: a line `<module>:` per module followed by a line `  <kind> <path>` per change; a path with
 * EN: a control character is quoted with `JSON.stringify` so that it stays on one line.
 * RU: Текст списка изменений: строка `<module>:` для каждого модуля и затем строка `  <kind> <path>` для каждого
 * RU: изменения; путь с управляющим символом заключается в кавычки через `JSON.stringify`, чтобы остаться в одной строке.
 */
export function renderChangeList(_changes: readonly Change[]): string {
  throw new NotImplementedError();
}
