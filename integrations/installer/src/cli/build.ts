// EN: Package assembly: runs the manifest check, then copies the built tools to `<outDir>/tools/` and the listed
// EN: template sources to `<outDir>/templates/<target>` with the manifest at `<outDir>/templates/manifest.json`.
// RU: Сборка пакета: выполняет проверку манифеста, затем копирует собранные инструменты в `<outDir>/tools/`, а
// RU: перечисленные источники шаблонов в `<outDir>/templates/<target>`, манифест - в `<outDir>/templates/manifest.json`.
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { NotImplementedError } from "./manifest.js";

/**
 * EN: Inputs of the assembly; all paths are absolute.
 * RU: Входные данные сборки; все пути абсолютные.
 */
export interface BuildOptions {
  readonly repoRoot: string;
  readonly manifestPath: string;
  readonly toolsDir: string;
  readonly outDir: string;
}

/**
 * EN: Assembles the package; throws ManifestCheckError before writing anything when the check reports problems.
 * RU: Собирает пакет; выбрасывает ManifestCheckError до любой записи, если проверка находит проблемы.
 */
export function buildPackage(_options: BuildOptions): void {
  throw new NotImplementedError("buildPackage");
}

function isEntryPoint(): boolean {
  const script = process.argv[1];
  return (
    script !== undefined &&
    import.meta.url === pathToFileURL(realpathSync(script)).href
  );
}

if (isEntryPoint()) {
  throw new NotImplementedError("build entry point");
}
