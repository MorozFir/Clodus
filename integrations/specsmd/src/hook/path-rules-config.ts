// EN: Check configuration (linter and type-check settings) that role runs may change only when their bolt owns it.
// RU: Конфигурация проверок (настройки линтера и проверки типов), которую запуски ролей меняют только при владении болтом.
import { globMatch } from "../shared/glob.js";

const CHECK_CONFIG_NAME =
  /^(?:\.golangci\.(?:yml|yaml|toml|json)|eslint\.config\.(?:js|mjs|cjs|ts|mts|cts)|\.eslintrc(?:\.(?:js|cjs|json|yml|yaml))?|tsconfig.*\.json)$/s;

/**
 * EN: True when the basename of the repository-relative path is a check configuration file.
 * RU: True, если базовое имя пути относительно репозитория - файл конфигурации проверки.
 */
export function isCheckConfigPath(relPath: string): boolean {
  return CHECK_CONFIG_NAME.test(relPath.slice(relPath.lastIndexOf("/") + 1));
}

// EN: An entry covers a path that it matches as a glob, or whose name or parent directory it spells literally. An entry
// EN: that is not a valid glob covers only literally.
// RU: Запись покрывает путь, с которым совпадает как glob, или который (либо каталог которого) называет буквально.
// RU: Запись с неверным синтаксисом glob покрывает только буквально.
function covers(entry: string, path: string): boolean {
  const name = entry.replace(/^(?:\.\/)+/, "").replace(/\/+$/, "");
  if (name === "") {
    return false;
  }
  if (path === name || path.startsWith(`${name}/`)) {
    return true;
  }
  try {
    return globMatch(name, path);
  } catch {
    return false;
  }
}

/**
 * EN: Check configuration paths of `paths` that no `owned_paths` entry covers, in the given order.
 * RU: Пути конфигурации проверок из `paths`, не покрытые ни одной записью `owned_paths`, в исходном порядке.
 */
export function uncoveredCheckConfigs(
  paths: readonly string[],
  ownedPaths: readonly string[],
): string[] {
  return paths.filter(
    (path) =>
      isCheckConfigPath(path) &&
      !ownedPaths.some((entry) => covers(entry, path)),
  );
}
