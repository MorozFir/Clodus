// EN: Invisible and bidirectional control characters in the added lines of the staged changes (`pre-commit`).
// RU: Невидимые и управляющие двунаправленные символы в добавленных строках индексированных изменений (`pre-commit`).

const ROOTS = [
  ".claude/",
  ".codex/",
  ".specsmd/",
  "agents/",
  "memory-bank/standards/",
];
const INSTRUCTIONS_FILE = "CLAUDE.md";
const INVISIBLE =
  /[\u061C\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/u;

/**
 * EN: Whether the repository path (relative, `/` separated) is covered by the rule.
 * RU: Охватывается ли правилом путь репозитория (относительный, разделитель `/`).
 */
export function isUnicodeScoped(path: string): boolean {
  return (
    ROOTS.some((root) => path.startsWith(root)) ||
    path.slice(path.lastIndexOf("/") + 1) === INSTRUCTIONS_FILE
  );
}

/**
 * EN: First listed character of the line as `U+XXXX`, or undefined when there is none.
 * RU: Первый символ строки из списка в виде `U+XXXX` или undefined, если таких нет.
 */
export function findInvisible(line: string): string | undefined {
  const point = INVISIBLE.exec(line)?.[0].codePointAt(0);
  return point === undefined
    ? undefined
    : `U+${point.toString(16).toUpperCase().padStart(4, "0")}`;
}
