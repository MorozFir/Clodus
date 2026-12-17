import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatError } from "../../shared/errors.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { RefusalError } from "../errors.js";
import { parseGitBlock, type GitBlock } from "../state/git-state.js";
import type { GitRun } from "../worktree/types.js";

// EN: Git helpers of the commands that write commits: the private temporary files of a message, the status of a work
// EN: tree and the current branch.
// RU: Вспомогательные функции git команд, создающих коммиты: приватные временные файлы сообщения, состояние рабочего
// RU: дерева и текущая ветка.

export interface StatusEntry {
  /** EN: Two-letter status code of `git status --porcelain`. RU: Двухбуквенный код состояния `git status --porcelain`. */
  readonly code: string;
  readonly path: string;
}

/**
 * EN: Writes `files` into a private temporary directory (mode 0700, files 0600), passes their paths to `use` and
 * EN: removes the directory afterwards, also when `use` fails.
 * RU: Записывает `files` в приватный временный каталог (режим 0700, файлы 0600), передает их пути в `use` и затем
 * RU: удаляет каталог, в том числе при ошибке `use`.
 */
export async function withPrivateFiles<T>(
  files: Readonly<Record<string, string>>,
  use: (paths: Readonly<Record<string, string>>) => Promise<T>,
): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), "aidlc-git-"));
  try {
    const paths: Record<string, string> = {};
    for (const [name, content] of Object.entries(files)) {
      const path = join(directory, name);
      await writeFile(path, content, { mode: 0o600 });
      paths[name] = path;
    }
    return await use(paths);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/**
 * EN: Entries of `git status --porcelain -z` (renames reported as a deletion and an addition), untracked files one by
 * EN: one; limited to `pathspecs` when they are given.
 * RU: Записи `git status --porcelain -z` (переименования как удаление и добавление), неотслеживаемые файлы по одному;
 * RU: ограничены `pathspecs`, если они заданы.
 */
export async function statusEntries(
  run: GitRun,
  cwd: string,
  pathspecs: readonly string[] = [],
): Promise<StatusEntry[]> {
  const args = [
    "status",
    "--porcelain=v1",
    "-z",
    "--untracked-files=all",
    "--no-renames",
    ...(pathspecs.length === 0 ? [] : ["--", ...pathspecs]),
  ];
  const result = await run(args, { cwd });
  if (result.status !== 0) {
    throw new RefusalError(
      `read the status of ${cwd}: git ${args.join(" ")} exited with ${String(result.status)}: ${result.stderr.trim()}`,
    );
  }
  return result.stdout
    .split("\0")
    .filter((record) => record.length > 3)
    .map((record) => ({ code: record.slice(0, 2), path: record.slice(3) }));
}

/**
 * EN: Name of the checked-out branch, or undefined for a detached `HEAD`.
 * RU: Имя выбранной ветки либо undefined для отсоединенного `HEAD`.
 */
export async function currentBranch(
  run: GitRun,
  cwd: string,
): Promise<string | undefined> {
  const result = await run(["symbolic-ref", "--quiet", "--short", "HEAD"], {
    cwd,
  });
  const name = result.stdout.trim();
  return result.status === 0 && name !== "" ? name : undefined;
}

/**
 * EN: Pathspec that names exactly one path, whatever characters it has.
 * RU: Pathspec, который называет ровно один путь, какие бы символы в нем ни были.
 */
export function literalPathspec(path: string): string {
  return `:(top,literal)${path}`;
}

/**
 * EN: Output of a failed git call as one text: standard error, then standard output.
 * RU: Вывод неудачного вызова git одним текстом: стандартный поток ошибок, затем стандартный вывод.
 */
export function gitOutput(result: {
  readonly stdout: string;
  readonly stderr: string;
}): string {
  return [result.stderr.trim(), result.stdout.trim()]
    .filter((part) => part !== "")
    .join("\n");
}

export interface BoltRecord {
  readonly id: string;
  readonly intent: string;
  readonly unit: string;
  /** EN: The `status` key; undefined when it is absent or not a string. RU: Ключ `status`; undefined, если его нет или это не строка. */
  readonly status: string | undefined;
  readonly ownedPaths: string[];
  readonly git: GitBlock | undefined;
  readonly file: string;
}

const UNIT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * EN: The `bolt.md` of `bolt` in the work tree `tree`: the owning intent, the unit, `owned_paths` and the `git:` block;
 * EN: undefined when the file does not exist, a refusal (exit 3) when it cannot be read or has an invalid unit or entry.
 * RU: `bolt.md` болта `bolt` в рабочем дереве `tree`: интент, модуль, `owned_paths` и блок `git:`; undefined, если файла
 * RU: нет, отказ (код 3), если его нельзя прочитать или модуль либо запись недопустимы.
 */
export async function readBoltRecord(
  tree: string,
  bolt: string,
): Promise<BoltRecord | undefined> {
  const file = join(tree, "memory-bank", "bolts", bolt, "bolt.md");
  let document: Awaited<ReturnType<typeof readFrontmatter>>;
  try {
    document = await readFrontmatter(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw new RefusalError(`cannot read ${file}: ${formatError(error)}`, {
      cause: error,
    });
  }
  const intent = document.get("intent");
  const unit = document.get("unit");
  const status = document.get("status");
  const owned = document.get("owned_paths") ?? [];
  if (typeof intent !== "string") {
    throw new RefusalError(`bolt ${bolt}: ${file} has no intent`);
  }
  if (typeof unit !== "string" || !UNIT.test(unit)) {
    throw new RefusalError(
      `bolt ${bolt}: the unit ${JSON.stringify(unit)} in ${file} is not a kebab-case slug`,
    );
  }
  if (
    !Array.isArray(owned) ||
    !owned.every((entry): entry is string => typeof entry === "string")
  ) {
    throw new RefusalError(
      `bolt ${bolt}: owned_paths in ${file} must be a list of strings`,
    );
  }
  return {
    id: bolt,
    intent,
    unit,
    status: typeof status === "string" ? status : undefined,
    ownedPaths: owned,
    git: parseGitBlock(document.get("git")),
    file,
  };
}

/**
 * EN: Ids of the bolts in `tree` whose `bolt.md` names `intent`; directories with a name that is not a valid
 * EN: identifier and unreadable or invalid records are skipped.
 * RU: Идентификаторы болтов в `tree`, чей `bolt.md` указывает `intent`; каталоги с именем, не являющимся допустимым
 * RU: идентификатором, и нечитаемые либо неверные записи пропускаются.
 */
export async function listIntentBolts(
  tree: string,
  intent: string,
): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(join(tree, "memory-bank", "bolts"));
  } catch {
    return [];
  }
  const found: string[] = [];
  for (const name of names.sort()) {
    if (!UNIT.test(name)) {
      continue;
    }
    try {
      if ((await readBoltRecord(tree, name))?.intent === intent) {
        found.push(name);
      }
    } catch {
      // EN: An unreadable or invalid record is not part of the commit; its files are reported as warnings.
      // RU: Нечитаемая или неверная запись не входит в коммит; ее файлы попадают в предупреждения.
    }
  }
  return found;
}
