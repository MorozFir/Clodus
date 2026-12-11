// EN: Personal absolute paths in the added lines of the staged changes (`pre-commit`). Matched values are never printed.
// RU: Личные абсолютные пути в добавленных строках индексированных изменений (`pre-commit`). Совпавшие значения не выводятся.

const ROOTS = ["docs/", ".claude/", "agents/", "deploy/", "scripts/"];
const README_FILE = /^README.*\.md$/;
// EN: A drive path, or a `/home` or `/Users` path that does not continue a longer word or URL path. The captured name
// EN: starts with a letter or digit, so `<name>`, `$USER` and the like never match; trailing dots and hyphens stay out.
// RU: Путь с буквой диска либо путь `/home` или `/Users`, не продолжающий более длинное слово или путь URL. Имя
// RU: начинается с буквы или цифры, поэтому `<name>`, `$USER` и подобные не совпадают; точки и дефисы в конце не входят.
const HOME_PATH =
  /(?:[A-Za-z]:(?:\\{1,2}|\/)Users(?:\\{1,2}|\/)|(?<![\p{L}\p{N}_.-])\/(?:home|Users)\/)([\p{L}\p{N}](?:[\p{L}\p{M}\p{N}_.-]*[\p{L}\p{M}\p{N}_])?)/gu;
const PLACEHOLDER_NAMES: ReadonlySet<string> = new Set([
  "user",
  "username",
  "name",
  "you",
  "yourname",
  "your-name",
  "youruser",
  "example",
  "public",
  "shared",
]);

/**
 * EN: Whether the repository path (relative, `/` separated) is covered by the rule.
 * RU: Охватывается ли правилом путь репозитория (относительный, разделитель `/`).
 */
export function isPersonalPathScoped(path: string): boolean {
  if (path.startsWith("memory-bank/")) {
    return false;
  }
  return (
    ROOTS.some((root) => path.startsWith(root)) ||
    README_FILE.test(path.slice(path.lastIndexOf("/") + 1))
  );
}

/**
 * EN: Whether the line holds a home directory path with a name that is not a placeholder.
 * RU: Содержит ли строка путь домашнего каталога с именем, не являющимся заполнителем.
 */
export function hasPersonalPath(line: string): boolean {
  for (const match of line.matchAll(HOME_PATH)) {
    if (!PLACEHOLDER_NAMES.has((match[1] ?? "").toLowerCase())) {
      return true;
    }
  }
  return false;
}
