// EN: Shared paths and types of the installer tests.
// RU: Общие пути и типы тестов установщика.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * EN: Exit status and combined output of one build step.
 * RU: Код выхода и объединенный вывод одного шага сборки.
 */
export interface StepResult {
  readonly status: number | null;
  readonly output: string;
}

/**
 * EN: Repository root (four levels above test/cli).
 * RU: Корень репозитория (четыре уровня выше test/cli).
 */
export const REPO_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/**
 * EN: Directory of the installer package.
 * RU: Каталог пакета установщика.
 */
export const INSTALLER_DIR = join(REPO_ROOT, "integrations", "installer");

/**
 * EN: The template manifest of the package.
 * RU: Манифест шаблонов пакета.
 */
export const MANIFEST_PATH = join(
  INSTALLER_DIR,
  "src",
  "templates",
  "manifest.json",
);

/**
 * EN: The aidlc-* tools the package must carry.
 * RU: Инструменты aidlc-*, которые должен содержать пакет.
 */
export const TOOL_NAMES = [
  "aidlc-git",
  "aidlc-gate",
  "aidlc-run",
  "aidlc-models",
  "aidlc-hook",
  "aidlc-metrics",
  "aidlc-sync",
] as const;

/**
 * EN: The fields of integrations/installer/package.json the tests read.
 * RU: Поля integrations/installer/package.json, которые читают тесты.
 */
export interface InstallerPackageJson {
  readonly name: string;
  readonly version: string;
  readonly bin: Readonly<Record<string, string>>;
}

/**
 * EN: Reads integrations/installer/package.json.
 * RU: Читает integrations/installer/package.json.
 */
export function readInstallerPackageJson(): InstallerPackageJson {
  return JSON.parse(
    readFileSync(join(INSTALLER_DIR, "package.json"), "utf8"),
  ) as InstallerPackageJson;
}
