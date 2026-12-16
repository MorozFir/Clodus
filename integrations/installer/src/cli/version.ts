// EN: Package version, the single source for `clodus --version` and the install records.
// RU: Версия пакета, единственный источник для `clodus --version` и записей установки.
import { NotImplementedError } from "./manifest.js";

/**
 * EN: Returns the `version` field of the package.json of this package.
 * RU: Возвращает поле `version` из package.json этого пакета.
 */
export function packageVersion(): string {
  throw new NotImplementedError("packageVersion");
}
