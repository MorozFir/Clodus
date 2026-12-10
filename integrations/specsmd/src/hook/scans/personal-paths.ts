import { NotImplementedError } from "../../metrics/types.js";

// EN: Personal absolute paths in the added lines of the staged changes (`pre-commit`). Matched values are never printed.
// RU: Личные абсолютные пути в добавленных строках индексированных изменений (`pre-commit`). Совпавшие значения не выводятся.

/**
 * EN: Whether the repository path (relative, `/` separated) is covered by the rule.
 * RU: Охватывается ли правилом путь репозитория (относительный, разделитель `/`).
 */
export function isPersonalPathScoped(path: string): boolean {
  throw new NotImplementedError(
    `not implemented for ${String(path.length)} characters`,
  );
}

/**
 * EN: Whether the line holds a home directory path with a name that is not a placeholder.
 * RU: Содержит ли строка путь домашнего каталога с именем, не являющимся заполнителем.
 */
export function hasPersonalPath(line: string): boolean {
  throw new NotImplementedError(
    `not implemented for ${String(line.length)} characters`,
  );
}
