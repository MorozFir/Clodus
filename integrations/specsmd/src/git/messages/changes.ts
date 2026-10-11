// EN: Change list of a name-status diff: parsing, modules and the text of the body of a message.
// RU: Список изменений name-status diff: разбор, модули и текст тела сообщения.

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

const KINDS: readonly string[] = ["A", "M", "D", "T", "U", "X"];

// EN: C0 and C1 control characters, DEL and the Unicode line and paragraph separators.
// RU: Управляющие символы C0 и C1, DEL и разделители строк и абзацев Unicode.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

function kindOf(letter: string): ChangeKind {
  return KINDS.includes(letter) ? (letter as ChangeKind) : "X";
}

/**
 * EN: Parses the output of `git diff --name-status -z --no-renames`: pairs of kind and path separated by NUL.
 * RU: Разбирает вывод `git diff --name-status -z --no-renames`: пары вида и пути, разделенные NUL.
 */
export function parseNameStatus(output: string): Change[] {
  const tokens = output.split("\0");
  if (tokens.at(-1) === "") {
    tokens.pop();
  }
  const changes: Change[] = [];
  for (let index = 0; index + 1 < tokens.length; index += 2) {
    changes.push({
      kind: kindOf(tokens[index] ?? ""),
      path: tokens[index + 1] ?? "",
    });
  }
  return changes;
}

/**
 * EN: Module of a path: its first two directory segments, `.` for a path without a directory.
 * RU: Модуль пути: его первые два сегмента каталога, `.` для пути без каталога.
 */
export function moduleOf(path: string): string {
  const directory = path.split("/").slice(0, -1).slice(0, 2).join("/");
  return directory === "" ? "." : directory;
}

/**
 * EN: Groups changes by module; modules are sorted by name, changes keep their order inside a module.
 * RU: Группирует изменения по модулям; модули отсортированы по имени, изменения сохраняют порядок внутри модуля.
 */
export function groupByModule(changes: readonly Change[]): ModuleGroup[] {
  const groups = new Map<string, Change[]>();
  for (const change of changes) {
    const name = moduleOf(change.path);
    const group = groups.get(name);
    if (group === undefined) {
      groups.set(name, [change]);
    } else {
      group.push(change);
    }
  }
  return [...groups.entries()]
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([module, items]) => ({ module, changes: items }));
}

/**
 * EN: Text as one line: a value with a control character is quoted with `JSON.stringify`, any other value is kept.
 * RU: Текст в одну строку: значение с управляющим символом заключается в кавычки через `JSON.stringify`, остальные
 * RU: значения сохраняются.
 */
export function oneLine(value: string): string {
  return CONTROL.test(value) ? JSON.stringify(value) : value;
}

/**
 * EN: Text of the change list: a line `<module>:` per module followed by a line `  <kind> <path>` per change; a path with
 * EN: a control character is quoted with `JSON.stringify` so that it stays on one line.
 * RU: Текст списка изменений: строка `<module>:` для каждого модуля и затем строка `  <kind> <path>` для каждого
 * RU: изменения; путь с управляющим символом заключается в кавычки через `JSON.stringify`, чтобы остаться в одной строке.
 */
export function renderChangeList(changes: readonly Change[]): string {
  const lines: string[] = [];
  for (const group of groupByModule(changes)) {
    lines.push(`${oneLine(group.module)}:`);
    for (const change of group.changes) {
      lines.push(`  ${change.kind} ${oneLine(change.path)}`);
    }
  }
  return lines.join("\n");
}
