import { existsSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { RefusalError } from "../errors.js";
import { worktreeDirName } from "../rules/branch-names.js";
import {
  assertContained,
  commitOf,
  defaultGitRun,
  deleteBranch,
  gitText,
} from "./git-run.js";
import { assertRefName } from "./refs.js";
import type {
  GitRun,
  RemoveOptions,
  WorktreeEntry,
  WorktreeProvider,
  WorktreeRecord,
  WorktreeRequest,
} from "./types.js";

// EN: Git provider: `git worktree add -b <branch> <root>/<branch with / as -> <base>`.
// RU: Провайдер git: `git worktree add -b <ветка> <корень>/<ветка с / как -> <основа>`.

export interface GitProviderOptions {
  /** EN: Repository whose worktrees are managed. RU: Репозиторий, чьими worktree управляют. */
  readonly root: string;
  /** EN: Directory that holds the created worktrees. RU: Каталог, в котором создаются worktree. */
  readonly worktreeRoot: string;
  readonly git?: GitRun;
}

/**
 * EN: Path of the worktree of `branch` below `worktreeRoot`; refuses a name that would leave the directory.
 * RU: Путь worktree ветки `branch` внутри `worktreeRoot`; отказывает, если имя выводит за пределы каталога.
 */
export function gitWorktreePath(worktreeRoot: string, branch: string): string {
  const base = resolve(worktreeRoot);
  const path = resolve(base, worktreeDirName(branch));
  const inside = relative(base, path);
  if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) {
    throw new RefusalError(
      `worktree path of branch ${branch} leaves the worktree root ${base}`,
    );
  }
  return path;
}

function sameDirectory(left: string, right: string): boolean {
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
 * EN: Worktrees of the repository from `git worktree list --porcelain`.
 * RU: Worktree репозитория из `git worktree list --porcelain`.
 */
export async function listGitWorktrees(
  run: GitRun,
  root: string,
): Promise<WorktreeEntry[]> {
  const text = await gitText(
    run,
    root,
    ["worktree", "list", "--porcelain"],
    "list worktrees",
  );
  const entries: WorktreeEntry[] = [];
  for (const block of text.split("\n\n")) {
    let path = "";
    let head = "";
    let branch: string | null = null;
    let bare = false;
    for (const line of block.split("\n")) {
      if (line.startsWith("worktree ")) {
        path = line.slice("worktree ".length);
      } else if (line.startsWith("HEAD ")) {
        head = line.slice("HEAD ".length);
      } else if (line.startsWith("branch refs/heads/")) {
        branch = line.slice("branch refs/heads/".length);
      } else if (line === "bare") {
        bare = true;
      }
    }
    if (path !== "" && !bare) {
      entries.push({ path, branch, head });
    }
  }
  return entries;
}

/**
 * EN: Refuses unless `record` is a worktree of the repository that has the recorded branch checked out.
 * RU: Отказывает, если `record` не является worktree репозитория с выбранной записанной веткой.
 */
export async function assertRegistered(
  run: GitRun,
  root: string,
  record: WorktreeRecord,
): Promise<void> {
  const entries = await listGitWorktrees(run, root);
  const found = entries.some(
    (entry) =>
      entry.branch === record.branch &&
      sameDirectory(entry.path, record.worktree),
  );
  if (!found) {
    throw new RefusalError(
      `worktree ${record.worktree} is not registered with branch ${record.branch}; nothing removed`,
    );
  }
}

export function createGitProvider(
  options: GitProviderOptions,
): WorktreeProvider {
  const run = options.git ?? defaultGitRun;
  const { root } = options;
  return {
    name: "git",
    async create(request: WorktreeRequest): Promise<WorktreeRecord> {
      await assertRefName(request.branch, "branch name");
      const path = gitWorktreePath(options.worktreeRoot, request.branch);
      if (existsSync(path)) {
        throw new RefusalError(
          `worktree path ${path} of branch ${request.branch} already exists`,
        );
      }
      const baseCommit = await commitOf(run, root, request.base);
      if (baseCommit === undefined) {
        throw new RefusalError(
          `base ${request.base} of branch ${request.branch} is not a commit`,
        );
      }
      await gitText(
        run,
        root,
        ["worktree", "add", "-b", request.branch, path, baseCommit],
        `create worktree ${path} for branch ${request.branch}`,
      );
      return {
        provider: "git",
        branch: request.branch,
        worktree: path,
        base_commit: baseCommit,
      };
    },
    async remove(
      record: WorktreeRecord,
      removal: RemoveOptions,
    ): Promise<void> {
      await assertContained(run, root, record, removal.target);
      await assertRegistered(run, root, record);
      await gitText(
        run,
        root,
        ["worktree", "remove", record.worktree],
        `remove worktree ${record.worktree}`,
      );
      await deleteBranch(run, root, record.branch);
    },
    list: () => listGitWorktrees(run, root),
  };
}
