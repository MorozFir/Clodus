// EN: Reader of the intent and bolt documents of `memory-bank` in the work tree.
// EN: Documents with unreadable frontmatter, symbolic links and read errors are refused, not left out.
// RU: Чтение документов интентов и болтов `memory-bank` в рабочем дереве.
// RU: Документы с нечитаемым frontmatter, символические ссылки и ошибки чтения отклоняются, а не пропускаются.
import { lstat, readFile, readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { MetricsRefusalError } from "./errors.js";
import { parseGitEvents, type GitEvent } from "../git/state/git-events.js";
import { FrontmatterDocument } from "../shared/frontmatter.js";

// EN: `git:` block of `requirements.md`; absent members are `null`.
// RU: Блок `git:` в `requirements.md`; отсутствующие члены равны `null`.
export interface GitBlock {
  readonly topic_branch: string | null;
  readonly base_branch: string | null;
  readonly topic_worktree: string | null;
  readonly inception_branch: string | null;
  readonly operations_branch: string | null;
}

export interface BoltDoc {
  readonly id: string;
  readonly intent: string;
  readonly status: string | null;
  readonly started: unknown;
  readonly completed: unknown;
  readonly work_branch: string | null;
  readonly git_branch: string | null;
  readonly git_worktree: string | null;
}

export interface IntentDoc {
  readonly id: string;
  readonly git: GitBlock | null;
  readonly bolts: readonly BoltDoc[];
  /** EN: Rows of every git events table below the intent directory. RU: Строки всех таблиц событий git в каталоге интента. */
  readonly events: readonly GitEvent[];
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

const record = (value: unknown): Readonly<Record<string, unknown>> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : null;

// EN: Path of `path` below `root` in the form that messages name it: relative, with `/` separators.
// RU: Путь `path` внутри `root` в том виде, в каком его называют сообщения: относительный, с разделителями `/`.
function displayPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}

// EN: A path that does not exist, or whose parent is not a directory, is absent; any other failure is an error.
// RU: Путь, которого нет или чей родитель не каталог, отсутствует; любой другой сбой - ошибка.
const isAbsent = (error: unknown): boolean => {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
};

function unreadable(display: string, error: unknown): MetricsRefusalError {
  const detail = error instanceof Error ? error.message : String(error);
  return new MetricsRefusalError(`cannot read ${display}: ${detail}`, {
    cause: error,
  });
}

async function readText(root: string, path: string): Promise<string | null> {
  const display = displayPath(root, path);
  try {
    if ((await lstat(path)).isSymbolicLink()) {
      throw new MetricsRefusalError(
        `${display} is a symbolic link, symbolic links are not read`,
      );
    }
    return await readFile(path, "utf8");
  } catch (error) {
    if (error instanceof MetricsRefusalError) {
      throw error;
    }
    if (isAbsent(error)) {
      return null;
    }
    throw unreadable(display, error);
  }
}

async function readDirectory(root: string, path: string): Promise<string[]> {
  try {
    return (await readdir(path, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (isAbsent(error)) {
      return [];
    }
    throw unreadable(displayPath(root, path), error);
  }
}

// EN: Frontmatter data of a document; a document that does not parse is refused, naming the file.
// RU: Данные frontmatter документа; документ, который не разбирается, отклоняется с названием файла.
function parseDocument(
  root: string,
  path: string,
  content: string,
): Record<string, unknown> {
  try {
    return FrontmatterDocument.parse(content, { allowMissing: true }).data;
  } catch (error) {
    throw new MetricsRefusalError(
      `cannot parse the frontmatter of ${displayPath(root, path)}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

function toGitBlock(value: unknown): GitBlock | null {
  const block = record(value);
  if (block === null) {
    return null;
  }
  return {
    topic_branch: text(block["topic_branch"]),
    base_branch: text(block["base_branch"]),
    topic_worktree: text(block["topic_worktree"]),
    inception_branch: text(block["inception_branch"]),
    operations_branch: text(block["operations_branch"]),
  };
}

/**
 * EN: Identifiers of the intents that have a directory below `memory-bank/intents`, sorted.
 * RU: Идентификаторы интентов, у которых есть каталог в `memory-bank/intents`, по возрастанию.
 */
export function listIntentIds(root: string): Promise<string[]> {
  return readDirectory(root, join(root, "memory-bank", "intents"));
}

/**
 * EN: Bolt documents of `memory-bank/bolts`, sorted by directory name; a bolt is addressed by its directory name, which
 * EN: is also the name of its run record directory. A document with unparseable frontmatter is refused.
 * RU: Документы болтов из `memory-bank/bolts`, по возрастанию имени каталога; болт адресуется именем своего каталога,
 * RU: которое же служит именем каталога его записей запусков. Документ с нечитаемым frontmatter отклоняется.
 */
export async function readAllBolts(root: string): Promise<BoltDoc[]> {
  const bolts: BoltDoc[] = [];
  for (const directory of await readDirectory(
    root,
    join(root, "memory-bank", "bolts"),
  )) {
    const path = join(root, "memory-bank", "bolts", directory, "bolt.md");
    const content = await readText(root, path);
    const data = content === null ? null : parseDocument(root, path, content);
    const intent = text(data?.["intent"]);
    if (data === null || intent === null) {
      continue;
    }
    const git = record(data["git"]);
    bolts.push({
      id: directory,
      intent,
      status: text(data["status"]),
      started: data["started"],
      completed: data["completed"],
      work_branch: text(data["work_branch"]),
      git_branch: text(git?.["branch"]),
      git_worktree: text(git?.["worktree"]),
    });
  }
  return bolts;
}

async function markdownFiles(
  root: string,
  directory: string,
): Promise<string[]> {
  const files: string[] = [];
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (isAbsent(error)) {
      return files;
    }
    throw unreadable(displayPath(root, directory), error);
  }
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await markdownFiles(root, path)));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(path);
    }
  }
  return files;
}

/**
 * EN: The intent document set: `git:` block, its bolts and the rows of its git events tables.
 * RU: Набор документов интента: блок `git:`, его болты и строки таблиц событий git.
 */
export async function readIntent(
  root: string,
  id: string,
  allBolts: readonly BoltDoc[],
): Promise<IntentDoc> {
  const directory = join(root, "memory-bank", "intents", id);
  const requirementsPath = join(directory, "requirements.md");
  const requirements = await readText(root, requirementsPath);
  const data =
    requirements === null
      ? null
      : parseDocument(root, requirementsPath, requirements);
  const events: GitEvent[] = [];
  for (const file of await markdownFiles(root, directory)) {
    const content = await readText(root, file);
    if (content !== null) {
      events.push(...parseGitEvents(content));
    }
  }
  return {
    id,
    git: toGitBlock(data?.["git"]),
    bolts: allBolts.filter((bolt) => bolt.intent === id),
    events,
  };
}

/**
 * EN: Text of a file below the work tree `root`, or `null` when it does not exist. A symbolic link and any other read
 * EN: error are refused (exit 3), naming the path and the cause.
 * RU: Текст файла в рабочем дереве `root` либо `null`, если его нет. Символическая ссылка и любая другая ошибка чтения
 * RU: отклоняются (код 3) с названием пути и причины.
 */
export function readOptionalText(
  root: string,
  path: string,
): Promise<string | null> {
  return readText(root, path);
}
