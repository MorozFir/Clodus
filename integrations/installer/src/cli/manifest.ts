// EN: Template manifest: the list of toolkit files with their source path, target path and kind, and the build check.
// RU: Манифест шаблонов: список файлов инструментария с исходным путем, целевым путем и видом, и проверка сборки.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";

/**
 * EN: File name of the manifest inside the assembled templates directory; no entry may target it.
 * RU: Имя файла манифеста в собранном каталоге шаблонов; ни одна запись не может использовать его как target.
 */
export const PACKED_MANIFEST_NAME = "manifest.json";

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
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isKind(value: unknown): value is ManifestKind {
  return MANIFEST_KINDS.some((kind) => kind === value);
}

// EN: Accepts only a relative path that cannot leave its base directory; backslashes are refused.
// RU: Принимает только относительный путь, не выходящий за базовый каталог; обратные слеши запрещены.
function parsePath(value: unknown, label: string): string {
  if (typeof value !== "string" || value === "") {
    throw new ManifestError(`${label}: a non-empty string is required`);
  }
  const isUnsafe =
    value.startsWith("/") ||
    /^[A-Za-z]:/.test(value) ||
    value.includes("\\") ||
    value.includes("\0") ||
    value.split("/").includes("..") ||
    posix.normalize(value) === "./" ||
    posix.normalize(value) === ".";
  if (isUnsafe) {
    throw new ManifestError(`${label}: unsafe path ${JSON.stringify(value)}`);
  }
  return value;
}

function parseEntry(value: unknown, index: number): ManifestEntry {
  const label = `entry ${String(index)}`;
  if (!isRecord(value)) {
    throw new ManifestError(`${label}: an object is required`);
  }
  const { source, kind } = value;
  if (!isKind(kind)) {
    throw new ManifestError(`${label}: unknown kind ${JSON.stringify(kind)}`);
  }
  const target = parsePath(value["target"], `${label} target`);
  if (kind === "overlay-dir") {
    if (source !== undefined) {
      throw new ManifestError(`${label}: an overlay-dir entry has no source`);
    }
    return { target, kind };
  }
  return { source: parsePath(source, `${label} source`), target, kind };
}

/**
 * EN: Parses and validates a manifest text; throws ManifestError on a malformed entry, an unsafe path or a target
 * EN: that is repeated or reserved.
 * RU: Разбирает и проверяет текст манифеста; выбрасывает ManifestError на некорректной записи, небезопасном пути,
 * RU: повторяющемся или зарезервированном target.
 */
export function parseManifest(text: string): Manifest {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (cause) {
    throw new ManifestError("manifest is not valid JSON", { cause });
  }
  if (!isRecord(data) || !Array.isArray(data["entries"])) {
    throw new ManifestError("manifest requires an entries array");
  }
  const entries = data["entries"].map(parseEntry);
  const targets = new Set<string>();
  for (const { target } of entries) {
    const normalized = posix.normalize(target);
    if (normalized === PACKED_MANIFEST_NAME || targets.has(normalized)) {
      throw new ManifestError(`reserved or repeated target ${target}`);
    }
    targets.add(normalized);
  }
  return { entries };
}

/**
 * EN: Reads and parses the manifest file at `path`.
 * RU: Читает и разбирает файл манифеста по пути `path`.
 */
export function loadManifest(path: string): Manifest {
  return parseManifest(readFileSync(path, "utf8"));
}

// EN: Repository-relative POSIX paths of all non-directory items below `dir`; empty when `dir` is absent.
// RU: Пути (POSIX, от корня репозитория) всех объектов ниже `dir`, кроме каталогов; пусто, если `dir` отсутствует.
function listFiles(repoRoot: string, dir: string): string[] {
  const path = join(repoRoot, dir);
  if (statSync(path, { throwIfNoEntry: false }) === undefined) {
    return [];
  }
  return readdirSync(path, { withFileTypes: true }).flatMap((item) => {
    const child = `${dir}/${item.name}`;
    return item.isDirectory() ? listFiles(repoRoot, child) : [child];
  });
}

/**
 * EN: Build check: reports missing sources and files of MANAGED_DIRS under `repoRoot` that no entry lists.
 * RU: Проверка сборки: сообщает об отсутствующих источниках и файлах MANAGED_DIRS в `repoRoot`, не указанных в записях.
 */
export function checkManifest(
  manifest: Manifest,
  repoRoot: string,
): ManifestProblem[] {
  const sources = new Set<string>();
  const problems: ManifestProblem[] = [];
  for (const { source } of manifest.entries) {
    if (source === undefined || sources.has(source)) {
      continue;
    }
    sources.add(source);
    const stats = statSync(join(repoRoot, source), { throwIfNoEntry: false });
    if (stats?.isFile() !== true) {
      problems.push({ kind: "missing-source", path: source });
    }
  }
  for (const file of MANAGED_DIRS.flatMap((dir) => listFiles(repoRoot, dir))) {
    if (!sources.has(file)) {
      problems.push({ kind: "unlisted", path: file });
    }
  }
  return problems;
}
