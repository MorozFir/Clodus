import { realpathSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { formatError } from "../../shared/errors.js";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { parseGitBlock, type GitBlock } from "../state/git-state.js";
import { listGitWorktrees } from "../worktree/git-provider.js";
import { defaultGitRun } from "../worktree/git-run.js";
import type { WorktreeEntry } from "../worktree/types.js";

// EN: Sources of `aidlc-git status`: the current tree, every worktree of `git worktree list` and the tips of the local
// EN: branches. A source that cannot be read gives a warning, never a failure.
// RU: Источники `aidlc-git status`: текущее дерево, каждый worktree из `git worktree list` и вершины локальных веток.
// RU: Источник, который нельзя прочитать, дает предупреждение, а не сбой.

export interface Source {
  readonly kind: "tree" | "tip";
  /** EN: Directory of a tree. RU: Каталог дерева. */
  readonly directory?: string;
  /** EN: Branch of a tip. RU: Ветка вершины. */
  readonly branch?: string;
}

function samePath(left: string, right: string): boolean {
  const real = (path: string): string => {
    try {
      return realpathSync(path);
    } catch {
      return resolve(path);
    }
  };
  return real(left) === real(right);
}

/**
 * EN: A worktree that holds the record of an intent: its path, the branch checked out in it and the `git:` block.
 * RU: Worktree, хранящий запись интента: его путь, извлеченная в нем ветка и блок `git:`.
 */
export interface RecordHolder {
  readonly path: string;
  readonly branch: string | null;
  readonly block: GitBlock | undefined;
}

/**
 * EN: Orders the worktrees that hold a record by the content of the records, never by the order of
 * EN: `git worktree list`: a block of schema `aidlc-git-state/v2` before another one, then the worktree that its block
 * EN: names as `topic_worktree` or has the topic branch of the block checked out, then the path.
 * RU: Упорядочивает worktree, хранящие запись, по содержимому записей, а не по порядку `git worktree list`: блок
 * RU: схемы `aidlc-git-state/v2` раньше прочих, затем worktree, который блок называет `topic_worktree` или в котором
 * RU: извлечена ветка topic блока, затем путь.
 */
export function orderHolders<T extends RecordHolder>(
  holders: readonly T[],
  isV2: (block: GitBlock | undefined) => boolean,
): T[] {
  const named = (holder: T): boolean => {
    const worktree = holder.block?.["topic_worktree"];
    const topic = holder.block?.["topic_branch"];
    return (
      (typeof worktree === "string" &&
        worktree !== "" &&
        samePath(worktree, holder.path)) ||
      (typeof topic === "string" && topic !== "" && holder.branch === topic)
    );
  };
  const rank = (holder: T): number =>
    (isV2(holder.block) ? 0 : 2) + (named(holder) ? 0 : 1);
  return [...holders].sort((left, right) => {
    const delta = rank(left) - rank(right);
    if (delta !== 0) {
      return delta;
    }
    return left.path < right.path ? -1 : left.path > right.path ? 1 : 0;
  });
}

/**
 * EN: First non-empty value of `key` among `blocks`; null when the key occurs only empty; undefined when it never occurs.
 * RU: Первое непустое значение `key` среди `blocks`; null, если ключ встречается только пустым; undefined, если его нет.
 */
function firstValue(
  blocks: readonly (GitBlock | undefined)[],
  key: string,
): string | null | undefined {
  let seen = false;
  for (const block of blocks) {
    const value = block?.[key];
    if (value === undefined) {
      continue;
    }
    seen = true;
    if (value !== null && value !== "") {
      return value;
    }
  }
  return seen ? null : undefined;
}

/**
 * EN: Merges `git:` blocks key by key: the first non-empty value wins, so a non-null value of any block counts. Returns
 * EN: undefined when no block exists.
 * RU: Объединяет блоки `git:` по ключам: побеждает первое непустое значение, поэтому значение любого блока, не равное
 * RU: null, учитывается. Возвращает undefined, если блоков нет.
 */
export function mergeBlocks(
  blocks: readonly (GitBlock | undefined)[],
): GitBlock | undefined {
  const present = blocks.filter(
    (block): block is GitBlock => block !== undefined,
  );
  if (present.length === 0) {
    return undefined;
  }
  const keys = new Set(present.flatMap((block) => Object.keys(block)));
  const merged: Record<string, string | null> = {};
  for (const key of keys) {
    merged[key] = firstValue(present, key) ?? null;
  }
  return merged;
}

/**
 * EN: Reads files from the sources with a cache; every unreadable file is reported once through `warn`.
 * RU: Читает файлы из источников с кэшем; каждый нечитаемый файл сообщается один раз через `warn`.
 */
export class SourceReader {
  readonly trees: Source[];
  readonly worktrees: WorktreeEntry[];
  private readonly warnedTips = new Set<string>();
  private readonly problems: { path: string; text: string }[] = [];
  private readonly texts = new Map<string, Promise<string | undefined>>();
  private readonly documents = new Map<
    string,
    Promise<FrontmatterDocument | undefined>
  >();

  private constructor(
    private readonly root: string,
    trees: Source[],
    worktrees: WorktreeEntry[],
    private readonly warn: (text: string) => void,
  ) {
    this.trees = trees;
    this.worktrees = worktrees;
  }

  /**
   * EN: The current tree first, then the other worktrees in the order of `git worktree list`.
   * RU: Сначала текущее дерево, затем остальные worktree в порядке `git worktree list`.
   */
  static async open(
    root: string,
    warn: (text: string) => void,
  ): Promise<SourceReader> {
    let worktrees: WorktreeEntry[] = [];
    try {
      worktrees = await listGitWorktrees(defaultGitRun, root);
    } catch (error) {
      warn(`cannot list worktrees: ${formatError(error)}`);
    }
    const trees: Source[] = [
      { kind: "tree", directory: root },
      ...worktrees
        .filter((entry) => !samePath(entry.path, root))
        .map((entry) => ({ kind: "tree" as const, directory: entry.path })),
    ];
    return new SourceReader(root, trees, worktrees, warn);
  }

  /**
   * EN: Names of the local branches.
   * RU: Имена локальных веток.
   */
  async localBranches(): Promise<string[]> {
    const result = await defaultGitRun(
      ["for-each-ref", "--format=%(refname)", "refs/heads"],
      { cwd: this.root },
    );
    if (result.status !== 0) {
      this.warn(`cannot list local branches: ${result.stderr.trim()}`);
      return [];
    }
    // EN: git skips a ref whose tip it cannot read and says so on stderr; every such ref gets a warning.
    // RU: git пропускает ссылку, вершину которой не может прочитать, и сообщает об этом в stderr; на каждую такую
    // RU: ссылку выдается предупреждение.
    for (const line of result.stderr.split("\n")) {
      const broken = /ignoring (?:broken|dangling) ref (refs\/heads\/\S+)/.exec(
        line,
      );
      if (broken?.[1] !== undefined) {
        this.warn(
          `cannot read the tip of branch ${broken[1].slice("refs/heads/".length)}: ${line.trim()}`,
        );
      }
    }
    return result.stdout
      .split("\n")
      .filter((line) => line.startsWith("refs/heads/"))
      .map((line) => line.slice("refs/heads/".length));
  }

  /**
   * EN: Names of the bolt directories of the current tree.
   * RU: Имена каталогов болтов текущего дерева.
   */
  async boltIds(): Promise<string[]> {
    try {
      const entries = await readdir(join(this.root, "memory-bank", "bolts"), {
        withFileTypes: true,
      });
      return entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "ENOTDIR") {
        return [];
      }
      this.warn(`cannot read the bolts of ${this.root}: ${formatError(error)}`);
      return [];
    }
  }

  private label(source: Source, path: string): string {
    return source.kind === "tree"
      ? join(source.directory ?? "", path)
      : `branch ${source.branch ?? ""}: ${path}`;
  }

  /**
   * EN: Text of `path` in the source, or undefined when the source has no such file.
   * RU: Текст `path` в источнике либо undefined, если такого файла в источнике нет.
   */
  text(source: Source, path: string): Promise<string | undefined> {
    const key = `${source.kind}:${source.directory ?? source.branch ?? ""}:${path}`;
    let cached = this.texts.get(key);
    if (cached === undefined) {
      cached = this.load(source, path);
      this.texts.set(key, cached);
    }
    return cached;
  }

  private async load(
    source: Source,
    path: string,
  ): Promise<string | undefined> {
    if (source.kind === "tip") {
      const result = await defaultGitRun(
        ["show", `refs/heads/${source.branch ?? ""}:${path}`],
        { cwd: this.root },
      );
      if (result.status === 0) {
        return result.stdout;
      }
      // EN: An absent path in a readable tip is silent; when the tip itself cannot be read, one warning per branch.
      // RU: Отсутствующий путь в читаемой вершине молчит; если нечитаема сама вершина - одно предупреждение на ветку.
      const key = source.branch ?? "";
      if (!this.warnedTips.has(key)) {
        const probe = await defaultGitRun(
          ["cat-file", "-e", `refs/heads/${key}^{commit}`],
          { cwd: this.root },
        );
        if (probe.status !== 0) {
          this.warnedTips.add(key);
          this.warn(
            `cannot read the tip of branch ${key}: ${result.stderr.trim() || probe.stderr.trim()}`,
          );
        }
      }
      return undefined;
    }
    try {
      return await readFile(join(source.directory ?? "", path), "utf8");
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "ENOTDIR") {
        return undefined;
      }
      const problem = `cannot read ${this.label(source, path)}: ${formatError(error)}`;
      this.problems.push({ path, text: problem });
      this.warn(problem);
      return undefined;
    }
  }

  /**
   * EN: Frontmatter of `path` in the source; undefined when the file is absent or cannot be parsed (a warning names it).
   * RU: Frontmatter файла `path` в источнике; undefined, если файла нет или его нельзя разобрать (предупреждение
   * RU: называет источник).
   */
  document(
    source: Source,
    path: string,
  ): Promise<FrontmatterDocument | undefined> {
    const key = `${source.kind}:${source.directory ?? source.branch ?? ""}:${path}`;
    let cached = this.documents.get(key);
    if (cached === undefined) {
      cached = this.parse(source, path);
      this.documents.set(key, cached);
    }
    return cached;
  }

  private async parse(
    source: Source,
    path: string,
  ): Promise<FrontmatterDocument | undefined> {
    const text = await this.text(source, path);
    if (text === undefined) {
      return undefined;
    }
    try {
      return FrontmatterDocument.parse(text, {
        file: this.label(source, path),
      });
    } catch (error) {
      const problem = `cannot parse ${this.label(source, path)}: ${formatError(error)}`;
      this.problems.push({ path, text: problem });
      this.warn(problem);
      return undefined;
    }
  }

  /**
   * EN: Read and parse problems met so far for `path`, in the order they were met.
   * RU: Проблемы чтения и разбора `path`, встреченные к этому моменту, в порядке появления.
   */
  problemsOf(path: string): string[] {
    return this.problems
      .filter((problem) => problem.path === path)
      .map((problem) => problem.text);
  }

  /**
   * EN: The branch checked out in the worktree at `directory`; null when none or the worktree is not registered.
   * RU: Ветка, извлеченная в worktree по пути `directory`; null, если ее нет или worktree не зарегистрирован.
   */
  branchOfTree(directory: string): string | null {
    return (
      this.worktrees.find((entry) => samePath(entry.path, directory))
        ?.branch ?? null
    );
  }

  /**
   * EN: The `git:` block of the frontmatter of `path` in the source.
   * RU: Блок `git:` во frontmatter файла `path` в источнике.
   */
  async block(source: Source, path: string): Promise<GitBlock | undefined> {
    return parseGitBlock((await this.document(source, path))?.get("git"));
  }
}
