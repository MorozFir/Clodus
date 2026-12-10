import { NotImplementedError } from "../../metrics/types.js";

// EN: Invisible and bidirectional control characters in the added lines of the staged changes (`pre-commit`).
// RU: Невидимые и управляющие двунаправленные символы в добавленных строках индексированных изменений (`pre-commit`).

/**
 * EN: Whether the repository path (relative, `/` separated) is covered by the rule.
 * RU: Охватывается ли правилом путь репозитория (относительный, разделитель `/`).
 */
export function isUnicodeScoped(path: string): boolean {
  throw new NotImplementedError(
    `not implemented for ${String(path.length)} characters`,
  );
}

/**
 * EN: First listed character of the line as `U+XXXX`, or undefined when there is none.
 * RU: Первый символ строки из списка в виде `U+XXXX` или undefined, если таких нет.
 */
export function findInvisible(line: string): string | undefined {
  throw new NotImplementedError(
    `not implemented for ${String(line.length)} characters`,
  );
}
