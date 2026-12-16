// EN: Package assembly: runs the manifest check, then copies the built tools to `<outDir>/tools/` and the listed
// EN: template sources to `<outDir>/templates/<target>` with the manifest at `<outDir>/templates/manifest.json`.
// RU: Сборка пакета: выполняет проверку манифеста, затем копирует собранные инструменты в `<outDir>/tools/`, а
// RU: перечисленные источники шаблонов в `<outDir>/templates/<target>`, манифест - в `<outDir>/templates/manifest.json`.
import {
  chmodSync,
  copyFileSync,
  cpSync,
  mkdirSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  ManifestCheckError,
  PACKED_MANIFEST_NAME,
  checkManifest,
  loadManifest,
} from "./manifest.js";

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

// EN: Test files and test helpers that a stale tools build may still hold are not packed.
// RU: Тесты и тестовые хелперы, которые могли остаться в старой сборке инструментов, не упаковываются.
function isPackedToolPath(path: string): boolean {
  return !/\.test\.|^test-helpers\.|^(test|testdata|coverage)$/.test(
    basename(path),
  );
}

/**
 * EN: Assembles the package; throws ManifestCheckError before writing anything when the check reports problems.
 * RU: Собирает пакет; выбрасывает ManifestCheckError до любой записи, если проверка находит проблемы.
 */
export function buildPackage(options: BuildOptions): void {
  const { repoRoot, manifestPath, toolsDir, outDir } = options;
  const manifest = loadManifest(manifestPath);
  const problems = checkManifest(manifest, repoRoot);
  if (problems.length > 0) {
    throw new ManifestCheckError(problems);
  }
  if (statSync(toolsDir, { throwIfNoEntry: false })?.isDirectory() !== true) {
    throw new Error(`built tools not found at ${toolsDir}`);
  }

  const toolsOut = join(outDir, "tools");
  const templatesOut = join(outDir, "templates");
  rmSync(toolsOut, { recursive: true, force: true });
  rmSync(templatesOut, { recursive: true, force: true });

  cpSync(toolsDir, toolsOut, { recursive: true, filter: isPackedToolPath });
  mkdirSync(templatesOut, { recursive: true });
  for (const { source, target } of manifest.entries) {
    if (source === undefined) {
      continue;
    }
    const destination = join(templatesOut, target);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(join(repoRoot, source), destination);
  }
  copyFileSync(manifestPath, join(templatesOut, PACKED_MANIFEST_NAME));
}

// EN: Assembles the package of this repository; paths are relative to the compiled `dist/cli/build.js`.
// RU: Собирает пакет этого репозитория; пути заданы относительно скомпилированного `dist/cli/build.js`.
function buildRepositoryPackage(): void {
  const packageDir = fileURLToPath(new URL("../../", import.meta.url));
  const repoRoot = join(packageDir, "..", "..");
  const outDir = join(packageDir, "dist");
  buildPackage({
    repoRoot,
    manifestPath: join(packageDir, "src", "templates", PACKED_MANIFEST_NAME),
    toolsDir: join(repoRoot, "integrations", "specsmd", "dist"),
    outDir,
  });
  chmodSync(join(outDir, "cli", "main.js"), 0o755);
}

function isEntryPoint(): boolean {
  const script = process.argv[1];
  return (
    script !== undefined &&
    import.meta.url === pathToFileURL(realpathSync(script)).href
  );
}

if (isEntryPoint()) {
  try {
    buildRepositoryPackage();
  } catch (error) {
    const lines =
      error instanceof ManifestCheckError
        ? error.problems.map(({ kind, path }) => `${kind} ${path}`)
        : [];
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write([message, ...lines, ""].join("\n"));
    process.exitCode = 1;
  }
}
