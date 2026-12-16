// EN: Package version, the single source for `clodus --version` and the install records.
// RU: Версия пакета, единственный источник для `clodus --version` и записей установки.
import { readFileSync } from "node:fs";

// EN: Two levels above both `src/cli/` and `dist/cli/`.
// RU: Двумя уровнями выше как `src/cli/`, так и `dist/cli/`.
const PACKAGE_JSON_URL = new URL("../../package.json", import.meta.url);

/**
 * EN: Returns the `version` field of the package.json of this package.
 * RU: Возвращает поле `version` из package.json этого пакета.
 */
export function packageVersion(): string {
  const data = JSON.parse(readFileSync(PACKAGE_JSON_URL, "utf8")) as {
    version?: unknown;
  };
  if (typeof data.version !== "string" || data.version === "") {
    throw new Error("package.json has no version");
  }
  return data.version;
}
