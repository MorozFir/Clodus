// EN: Project scope engine: install and upgrade of the toolkit files with local-modification detection.
// RU: Движок проектного скоупа: установка и обновление файлов инструментария с обнаружением локальных правок.

import { execFileSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { loadManifest, type ManifestEntry } from "../cli/manifest.js";
import { applyGitignoreBlock } from "./gitignore.js";
import {
  INSTALL_MANIFEST_PATH,
  INSTALL_MANIFEST_SCHEMA,
  hashBytes,
  readInstallManifest,
  resolveTarget,
  serializeInstallManifest,
  type InstallManifest,
} from "./install-manifest.js";

/**
 * EN: Target of the file written only when the Codex client is selected.
 * RU: Цель файла, который пишется только при выбранном клиенте Codex.
 */
export const AGENTS_TARGET = "AGENTS.md";

/**
 * EN: Client name that enables AGENTS.md.
 * RU: Имя клиента, включающего AGENTS.md.
 */
export const CODEX_CLIENT = "codex";

/**
 * EN: Options of an install or upgrade run.
 * RU: Параметры запуска установки или обновления.
 */
export interface ProjectOptions {
  readonly projectRoot: string;
  readonly force: boolean;
  readonly dryRun: boolean;
  readonly clients: readonly string[];
  readonly packageVersion: string;
  readonly templatesRoot: string;
  readonly out?: (line: string) => void;
}

/**
 * EN: Action taken (or planned in a dry run) for one path.
 * RU: Действие над одним путем (или запланированное при dry-run).
 */
export type ProjectAction =
  | "create"
  | "update"
  | "delete"
  | "unchanged"
  | "keep-modified"
  | "keep-existing"
  | "keep-removed-modified"
  | "keep-not-a-file";

/**
 * EN: One report item; `diff` is the command that shows a local modification.
 * RU: Один элемент отчета; `diff` - команда, показывающая локальную правку.
 */
export interface ProjectItem {
  readonly target: string;
  readonly action: ProjectAction;
  readonly diff?: string;
}

/**
 * EN: Result of a run: items, whether anything changed (or would change), and the new manifest.
 * RU: Результат запуска: элементы, есть ли (или будут ли) изменения, и новый манифест.
 */
export interface ProjectReport {
  readonly items: readonly ProjectItem[];
  readonly changed: boolean;
  readonly gitignoreChanged: boolean;
  readonly manifestChanged: boolean;
}

/**
 * EN: Raised when the directory is not inside a git repository.
 * RU: Выбрасывается, когда каталог не находится внутри git-репозитория.
 */
export class NotGitRepositoryError extends Error {
  constructor(path: string) {
    super(`not a git repository: ${path}`);
    this.name = "NotGitRepositoryError";
  }
}

/**
 * EN: Raised by upgrade when the project has no install manifest.
 * RU: Выбрасывается при обновлении, когда у проекта нет манифеста установки.
 */
export class NotInstalledError extends Error {
  constructor() {
    super(`no ${INSTALL_MANIFEST_PATH}: run install first`);
    this.name = "NotInstalledError";
  }
}

/**
 * EN: Throws NotGitRepositoryError unless `dir` is inside a git work tree.
 * RU: Выбрасывает NotGitRepositoryError, если `dir` не внутри рабочего дерева git.
 */
export function assertGitRepository(dir: string): void {
  try {
    const answer = execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    if (answer.trim() === "true") {
      return;
    }
  } catch {
    // EN: Falls through: git failed or is absent.
    // RU: Переход ниже: git завершился ошибкой или отсутствует.
  }
  throw new NotGitRepositoryError(dir);
}

// EN: State of a project path: regular file bytes, absent, or something else (directory, symlink).
// RU: Состояние пути проекта: байты обычного файла, отсутствие или иное (каталог, симлинк).
type Current = Buffer | "absent" | "other";

function readCurrent(path: string): Current {
  const stats = lstatSync(path, { throwIfNoEntry: false });
  if (stats === undefined) {
    return "absent";
  }
  return stats.isFile() ? readFileSync(path) : "other";
}

function writeFile(path: string, bytes: Uint8Array, mode: number): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes, { mode });
}

interface Template {
  readonly entry: ManifestEntry;
  readonly bytes: Buffer;
  readonly hash: string;
  readonly mode: number;
}

function wantedEntries(
  opts: ProjectOptions,
): { entries: ManifestEntry[]; skippedTargets: Set<string>; all: Set<string> } {
  const manifest = loadManifest(join(opts.templatesRoot, "manifest.json"));
  const codex = opts.clients.includes(CODEX_CLIENT);
  const entries: ManifestEntry[] = [];
  const skippedTargets = new Set<string>();
  const all = new Set<string>();
  for (const entry of manifest.entries) {
    all.add(entry.target);
    if (entry.kind === "overlay-dir") {
      continue;
    }
    if (entry.target === AGENTS_TARGET && !codex) {
      skippedTargets.add(entry.target);
      continue;
    }
    entries.push(entry);
  }
  return { entries, skippedTargets, all };
}

function loadTemplate(opts: ProjectOptions, entry: ManifestEntry): Template {
  const path = resolveTarget(opts.templatesRoot, entry.target);
  const stats = lstatSync(path);
  const bytes = readFileSync(path);
  return { entry, bytes, hash: hashBytes(bytes), mode: stats.mode & 0o777 };
}

function diffCommand(opts: ProjectOptions, target: string): string {
  return `diff -u ${target} ${join(opts.templatesRoot, target)}`;
}

// EN: Writes the gitignore block and the install manifest unless a dry run; returns what changed.
// RU: Записывает блок gitignore и манифест установки, кроме dry-run; возвращает, что изменилось.
function finish(
  opts: ProjectOptions,
  manifest: InstallManifest,
): { gitignoreChanged: boolean; manifestChanged: boolean } {
  const ignorePath = resolveTarget(opts.projectRoot, ".gitignore");
  const ignoreNow = readCurrent(ignorePath);
  const ignoreText = ignoreNow === "absent" ? "" : ignoreNow === "other" ? undefined : ignoreNow.toString("utf8");
  if (ignoreText === undefined) {
    throw new Error(".gitignore is not a regular file");
  }
  const ignoreNext = applyGitignoreBlock(ignoreText);
  const manifestPath = resolveTarget(opts.projectRoot, INSTALL_MANIFEST_PATH);
  const manifestNow = readCurrent(manifestPath);
  const manifestNext = serializeInstallManifest(manifest);
  const gitignoreChanged = ignoreNext !== ignoreText;
  const manifestChanged =
    manifestNow === "other" || manifestNow === "absent"
      ? true
      : manifestNow.toString("utf8") !== manifestNext;
  if (!opts.dryRun) {
    if (gitignoreChanged) {
      writeFile(ignorePath, Buffer.from(ignoreNext), 0o644);
    }
    if (manifestChanged) {
      writeFile(manifestPath, Buffer.from(manifestNext), 0o644);
    }
  }
  return { gitignoreChanged, manifestChanged };
}

function makeManifest(
  opts: ProjectOptions,
  files: Record<string, { hash: string }>,
): InstallManifest {
  return {
    schema: INSTALL_MANIFEST_SCHEMA,
    version: opts.packageVersion,
    clients: opts.clients,
    files,
  };
}

function report(
  items: ProjectItem[],
  extra: { gitignoreChanged: boolean; manifestChanged: boolean },
): ProjectReport {
  const changed =
    extra.gitignoreChanged ||
    extra.manifestChanged ||
    items.some((i) => ["create", "update", "delete"].includes(i.action));
  return { items, changed, ...extra };
}

/**
 * EN: Installs the managed and seed files. A differing managed file is kept unless `force`; a seed file is written
 * EN: only when absent; overlay directories are never written. Throws NotGitRepositoryError outside a repository.
 * RU: Устанавливает managed- и seed-файлы. Отличающийся managed-файл сохраняется, если нет `force`; seed-файл
 * RU: пишется только при отсутствии; overlay-каталоги не пишутся. Вне репозитория выбрасывает NotGitRepositoryError.
 */
export function installProject(opts: ProjectOptions): ProjectReport {
  assertGitRepository(opts.projectRoot);
  const { entries } = wantedEntries(opts);
  const items: ProjectItem[] = [];
  const files: Record<string, { hash: string }> = {};
  for (const entry of entries) {
    const tpl = loadTemplate(opts, entry);
    const path = resolveTarget(opts.projectRoot, entry.target);
    const current = readCurrent(path);
    if (current === "absent") {
      if (!opts.dryRun) {
        writeFile(path, tpl.bytes, tpl.mode);
      }
      items.push({ target: entry.target, action: "create" });
      files[entry.target] = { hash: tpl.hash };
    } else if (current === "other") {
      items.push({ target: entry.target, action: "keep-not-a-file" });
    } else if (hashBytes(current) === tpl.hash) {
      items.push({ target: entry.target, action: "unchanged" });
      files[entry.target] = { hash: tpl.hash };
    } else if (entry.kind === "seed") {
      items.push({ target: entry.target, action: "keep-existing" });
    } else if (opts.force) {
      if (!opts.dryRun) {
        writeFile(path, tpl.bytes, tpl.mode);
      }
      items.push({ target: entry.target, action: "update" });
      files[entry.target] = { hash: tpl.hash };
    } else {
      items.push({
        target: entry.target,
        action: "keep-modified",
        diff: diffCommand(opts, entry.target),
      });
    }
  }
  return report(items, finish(opts, makeManifest(opts, files)));
}

/**
 * EN: Upgrades installed files to the template set of the package. A managed file whose hash equals the recorded
 * EN: one is replaced; a modified one is kept and reported with a diff command; removed template files are deleted
 * EN: only when unmodified. Throws NotInstalledError without an install manifest.
 * RU: Обновляет установленные файлы до набора шаблонов пакета. Managed-файл с хэшем, равным записанному, заменяется;
 * RU: измененный сохраняется и сообщается с командой diff; удаленные из шаблонов файлы удаляются только
 * RU: неизмененными. Без манифеста установки выбрасывает NotInstalledError.
 */
export function upgradeProject(opts: ProjectOptions): ProjectReport {
  assertGitRepository(opts.projectRoot);
  const previous = readInstallManifest(opts.projectRoot);
  if (previous === undefined) {
    throw new NotInstalledError();
  }
  const { entries, skippedTargets, all } = wantedEntries(opts);
  const items: ProjectItem[] = [];
  const files: Record<string, { hash: string }> = {};
  for (const entry of entries) {
    const tpl = loadTemplate(opts, entry);
    const path = resolveTarget(opts.projectRoot, entry.target);
    const current = readCurrent(path);
    const recorded = previous.files[entry.target]?.hash;
    if (current === "absent") {
      if (!opts.dryRun) {
        writeFile(path, tpl.bytes, tpl.mode);
      }
      items.push({ target: entry.target, action: "create" });
      files[entry.target] = { hash: tpl.hash };
    } else if (current === "other") {
      items.push({ target: entry.target, action: "keep-not-a-file" });
    } else if (hashBytes(current) === tpl.hash) {
      items.push({ target: entry.target, action: "unchanged" });
      files[entry.target] = { hash: tpl.hash };
    } else if (entry.kind === "seed") {
      items.push({ target: entry.target, action: "keep-existing" });
    } else if (opts.force || recorded === hashBytes(current)) {
      if (!opts.dryRun) {
        writeFile(path, tpl.bytes, tpl.mode);
      }
      items.push({ target: entry.target, action: "update" });
      files[entry.target] = { hash: tpl.hash };
    } else {
      items.push({
        target: entry.target,
        action: "keep-modified",
        diff: diffCommand(opts, entry.target),
      });
      if (recorded !== undefined) {
        files[entry.target] = { hash: recorded };
      }
    }
  }
  for (const [target, { hash }] of Object.entries(previous.files)) {
    if (skippedTargets.has(target)) {
      files[target] = { hash };
      continue;
    }
    if (all.has(target)) {
      continue;
    }
    const path = resolveTarget(opts.projectRoot, target);
    const current = readCurrent(path);
    if (current === "absent") {
      continue;
    }
    if (current !== "other" && hashBytes(current) === hash) {
      if (!opts.dryRun) {
        rmSync(path);
      }
      items.push({ target, action: "delete" });
    } else {
      items.push({ target, action: "keep-removed-modified" });
    }
  }
  return report(items, finish(opts, makeManifest(opts, files)));
}
