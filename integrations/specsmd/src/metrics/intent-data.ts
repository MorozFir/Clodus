// EN: Reader of the intent and bolt documents of `memory-bank` in the work tree.
// EN: Documents with unreadable frontmatter are left out: they carry no metric.
// RU: Чтение документов интентов и болтов `memory-bank` в рабочем дереве.
// RU: Документы с нечитаемым frontmatter пропускаются: метрик они не дают.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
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

async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function readDirectory(path: string): Promise<string[]> {
  try {
    return (await readdir(path, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

function parseDocument(content: string): Record<string, unknown> | null {
  try {
    return FrontmatterDocument.parse(content, { allowMissing: true }).data;
  } catch {
    return null;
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
  return readDirectory(join(root, "memory-bank", "intents"));
}

// EN: A bolt id usable as one path segment: a slug without separators or parent segments.
// RU: Идентификатор болта, пригодный как один сегмент пути: slug без разделителей и родительских сегментов.
const SAFE_BOLT_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function boltIdOf(declared: string | null, directory: string): string {
  return declared !== null &&
    SAFE_BOLT_ID.test(declared) &&
    !declared.includes("..")
    ? declared
    : directory;
}

/**
 * EN: Bolt documents of `memory-bank/bolts`, sorted by id.
 * RU: Документы болтов из `memory-bank/bolts`, по возрастанию идентификатора.
 */
export async function readAllBolts(root: string): Promise<BoltDoc[]> {
  const bolts: BoltDoc[] = [];
  for (const directory of await readDirectory(
    join(root, "memory-bank", "bolts"),
  )) {
    const content = await readText(
      join(root, "memory-bank", "bolts", directory, "bolt.md"),
    );
    const data = content === null ? null : parseDocument(content);
    const intent = text(data?.["intent"]);
    if (data === null || intent === null) {
      continue;
    }
    const git = record(data["git"]);
    bolts.push({
      id: boltIdOf(text(data["id"]), directory),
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

async function markdownFiles(directory: string): Promise<string[]> {
  const files: string[] = [];
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return files;
    }
    throw error;
  }
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await markdownFiles(path)));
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
  const requirements = await readText(join(directory, "requirements.md"));
  const data = requirements === null ? null : parseDocument(requirements);
  const events: GitEvent[] = [];
  for (const file of await markdownFiles(directory)) {
    const content = await readText(file);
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
 * EN: Text of a file below the work tree, or `null` when it does not exist.
 * RU: Текст файла в рабочем дереве либо `null`, если его нет.
 */
export function readOptionalText(path: string): Promise<string | null> {
  return readText(path);
}
