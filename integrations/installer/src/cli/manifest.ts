// EN: Template manifest: the list of toolkit files with their source path, target path and kind, and the build check.
// RU: Манифест шаблонов: список файлов инструментария с исходным путем, целевым путем и видом, и проверка сборки.

/**
 * EN: Raised by a function whose body is not written yet.
 * RU: Выбрасывается функцией, тело которой еще не написано.
 */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Entry kinds: `managed` is always written, `seed` only when absent, `overlay-dir` is never written.
 * RU: Виды записей: `managed` пишется всегда, `seed` только при отсутствии, `overlay-dir` не пишется никогда.
 */
export type ManifestKind = "managed" | "seed" | "overlay-dir";

/**
 * EN: Known entry kinds.
 * RU: Известные виды записей.
 */
export const MANIFEST_KINDS: readonly ManifestKind[] = [
  "managed",
  "seed",
  "overlay-dir",
];

/**
 * EN: Directories of the repository whose files must all be listed as manifest sources.
 * RU: Каталоги репозитория, все файлы которых должны быть перечислены как источники манифеста.
 */
export const MANAGED_DIRS: readonly string[] = [
  ".specsmd",
  ".claude/agents",
  ".claude/skills",
  ".claude/commands",
];

/**
 * EN: One manifest entry; paths are relative POSIX paths, `source` from the repository root, `target` from the
 * EN: project root. An `overlay-dir` entry has no `source`.
 * RU: Одна запись манифеста; пути относительные в стиле POSIX, `source` от корня репозитория, `target` от корня
 * RU: проекта. У записи `overlay-dir` нет `source`.
 */
export interface ManifestEntry {
  readonly source?: string;
  readonly target: string;
  readonly kind: ManifestKind;
}

/**
 * EN: Parsed manifest file `src/templates/manifest.json`.
 * RU: Разобранный файл манифеста `src/templates/manifest.json`.
 */
export interface Manifest {
  readonly entries: readonly ManifestEntry[];
}

/**
 * EN: One problem found by the build check; `path` is the manifest source or the repository-relative file.
 * RU: Одна проблема, найденная проверкой сборки; `path` - источник манифеста или путь файла от корня репозитория.
 */
export interface ManifestProblem {
  readonly kind: "missing-source" | "unlisted";
  readonly path: string;
}

/**
 * EN: Raised when a manifest text is malformed or contains an unsafe path.
 * RU: Выбрасывается, когда текст манифеста некорректен или содержит небезопасный путь.
 */
export class ManifestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ManifestError";
  }
}

/**
 * EN: Raised by the build when the manifest check reports problems.
 * RU: Выбрасывается сборкой, когда проверка манифеста находит проблемы.
 */
export class ManifestCheckError extends Error {
  readonly problems: readonly ManifestProblem[];

  constructor(problems: readonly ManifestProblem[]) {
    super(`manifest check failed: ${String(problems.length)} problem(s)`);
    this.name = "ManifestCheckError";
    this.problems = problems;
  }
}

/**
 * EN: Parses and validates a manifest text; throws ManifestError on a malformed entry or an unsafe path.
 * RU: Разбирает и проверяет текст манифеста; выбрасывает ManifestError на некорректной записи или небезопасном пути.
 */
export function parseManifest(_text: string): Manifest {
  throw new NotImplementedError("parseManifest");
}

/**
 * EN: Reads and parses the manifest file at `path`.
 * RU: Читает и разбирает файл манифеста по пути `path`.
 */
export function loadManifest(_path: string): Manifest {
  throw new NotImplementedError("loadManifest");
}

/**
 * EN: Build check: reports missing sources and files of MANAGED_DIRS under `repoRoot` that no entry lists.
 * RU: Проверка сборки: сообщает об отсутствующих источниках и файлах MANAGED_DIRS в `repoRoot`, не указанных в записях.
 */
export function checkManifest(
  _manifest: Manifest,
  _repoRoot: string,
): ManifestProblem[] {
  throw new NotImplementedError("checkManifest");
}
