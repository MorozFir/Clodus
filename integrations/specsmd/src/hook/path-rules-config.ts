// EN: Check configuration (linter and type-check settings) that role runs may change only when their bolt owns it.
// RU: Конфигурация проверок (настройки линтера и проверки типов), которую запуски ролей меняют только при владении болтом.

class NotImplementedError extends Error {
  override name = "NotImplementedError";
}

/**
 * EN: True when the basename of the repository-relative path is a check configuration file.
 * RU: True, если базовое имя пути относительно репозитория - файл конфигурации проверки.
 */
export function isCheckConfigPath(_relPath: string): boolean {
  throw new NotImplementedError("isCheckConfigPath");
}

/**
 * EN: Check configuration paths of `paths` that no `owned_paths` entry covers, in the given order.
 * RU: Пути конфигурации проверок из `paths`, не покрытые ни одной записью `owned_paths`, в исходном порядке.
 */
export function uncoveredCheckConfigs(
  _paths: readonly string[],
  _ownedPaths: readonly string[],
): string[] {
  throw new NotImplementedError("uncoveredCheckConfigs");
}
