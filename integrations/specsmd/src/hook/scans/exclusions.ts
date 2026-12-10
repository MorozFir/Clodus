import { parse } from "yaml";

// EN: Reviewed path exclusions of the staged secret scan.
// RU: Проверенные исключения путей для сканирования секретов в индексе.

export const EXCLUSIONS_PATH = "memory-bank/secret-scan-allow.yaml";

const SCHEMA = "secret-scan-allow/v1";

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// EN: A literal repository-relative path without `.`, `..` or empty components.
// RU: Буквальный путь относительно корня репозитория без компонентов `.`, `..` и пустых.
function literalPath(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const path = value.endsWith("/") ? value.slice(0, -1) : value;
  return path
    .split("/")
    .every((part) => part !== "" && part !== "." && part !== "..")
    ? path
    : null;
}

/**
 * EN: Excluded paths of the exclusion file text; throws on a malformed file, so that the commit is refused.
 * RU: Исключенные пути из текста файла исключений; на некорректном файле бросает ошибку, и коммит отклоняется.
 */
export function parseExclusions(text: string): readonly string[] {
  const document: unknown = parse(text);
  if (!isMapping(document) || document["schema"] !== SCHEMA) {
    throw new Error(`${EXCLUSIONS_PATH}: schema must be ${SCHEMA}`);
  }
  const entries = document["paths"];
  if (!Array.isArray(entries)) {
    throw new Error(`${EXCLUSIONS_PATH}: paths must be a list`);
  }
  return entries.map((entry: unknown, index) => {
    const where = `${EXCLUSIONS_PATH}: paths[${String(index)}]`;
    const path = isMapping(entry) ? literalPath(entry["path"]) : null;
    if (path === null) {
      throw new Error(`${where}: path must be a repository-relative path`);
    }
    const reason = isMapping(entry) ? entry["reason"] : undefined;
    if (typeof reason !== "string" || reason.trim() === "") {
      throw new Error(`${where}: reason is required`);
    }
    return path;
  });
}

/**
 * EN: Whether the path is an excluded file or lies inside an excluded directory.
 * RU: Является ли путь исключенным файлом или лежит внутри исключенного каталога.
 */
export function isExcluded(
  path: string,
  exclusions: readonly string[],
): boolean {
  return exclusions.some(
    (excluded) => path === excluded || path.startsWith(`${excluded}/`),
  );
}
