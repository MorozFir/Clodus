import { realpathSync } from "node:fs";
import { formatError } from "../../shared/errors.js";
import { RefusalError } from "../errors.js";
import {
  assertContained,
  branchExists,
  commitOf,
  defaultGitRun,
  deleteBranch,
  gitText,
} from "./git-run.js";
import { assertRegistered, listGitWorktrees } from "./git-provider.js";
import { OrcaCreateError, OrcaIndeterminateError } from "./orca-client.js";
import { assertRefName } from "./refs.js";
import type {
  GitRun,
  OrcaClient,
  OrcaWorktree,
  RemoveOptions,
  WorktreeEntry,
  WorktreeProvider,
  WorktreeRecord,
  WorktreeRequest,
} from "./types.js";

// EN: Orca provider: creates through `OrcaClient`, then verifies and renames the branch with git.
// RU: Провайдер Orca: создает через `OrcaClient`, затем проверяет и переименовывает ветку средствами git.

export interface OrcaProviderOptions {
  /** EN: Repository whose branches are verified. RU: Репозиторий, ветки которого проверяются. */
  readonly root: string;
  readonly orca: OrcaClient;
  readonly git?: GitRun;
}

function samePath(left: string, right: string): boolean {
  const real = (path: string): string => {
    try {
      return realpathSync(path);
    } catch {
      return path;
    }
  };
  return real(left) === real(right);
}

export function createOrcaProvider(
  options: OrcaProviderOptions,
): WorktreeProvider {
  const run = options.git ?? defaultGitRun;
  const { root, orca } = options;

  // EN: The branch Orca returned must be checked out in the returned path, start at the base and have no own commits.
  // RU: Ветка, возвращенная Orca, должна быть выбрана в возвращенном пути, начинаться с базы и не иметь своих коммитов.
  async function verify(
    created: OrcaWorktree,
    baseCommit: string,
  ): Promise<void> {
    const entries = await listGitWorktrees(run, root);
    const checkedOut = entries.find((entry) =>
      samePath(entry.path, created.path),
    );
    if (checkedOut?.branch !== created.branch) {
      throw new RefusalError(
        `orca created worktree ${created.path} with branch ${created.branch}, but git reports ${checkedOut?.branch ?? "no worktree"} there; nothing renamed or removed`,
      );
    }
    const head = await commitOf(run, root, `refs/heads/${created.branch}`);
    if (head !== baseCommit) {
      throw new RefusalError(
        `orca branch ${created.branch} has head ${head ?? "(none)"} instead of the base ${baseCommit} (own commits or another start point); nothing renamed or removed`,
      );
    }
  }

  return {
    name: "orca",
    async create(request: WorktreeRequest): Promise<WorktreeRecord> {
      await assertRefName(request.branch, "branch name");
      const baseCommit = await commitOf(run, root, request.base);
      if (baseCommit === undefined) {
        throw new RefusalError(
          `base ${request.base} of branch ${request.branch} is not a commit`,
        );
      }
      let created: OrcaWorktree;
      try {
        created = await orca.create({
          name: request.branch,
          baseBranch: request.base,
          ...(request.parent === undefined
            ? {}
            : { parentBranch: request.parent }),
        });
      } catch (error) {
        if (error instanceof OrcaIndeterminateError) {
          throw new RefusalError(
            `orca worktree create for branch ${request.branch} has an unknown outcome (${formatError(error)}); a worktree may exist, check \`orca worktree list\` and \`git worktree list\`; not retried with the git provider`,
            { cause: error },
          );
        }
        throw new OrcaCreateError(formatError(error), { cause: error });
      }
      await verify(created, baseCommit);
      if (created.branch !== request.branch) {
        if (await branchExists(run, root, request.branch)) {
          throw new RefusalError(
            `cannot rename orca branch ${created.branch} to ${request.branch}: the name is taken; nothing renamed or removed`,
          );
        }
        await gitText(
          run,
          root,
          ["branch", "-m", created.branch, request.branch],
          `rename orca branch ${created.branch} to ${request.branch}`,
        );
      }
      return {
        provider: "orca",
        branch: request.branch,
        worktree: created.path,
        base_commit: baseCommit,
      };
    },
    async remove(
      record: WorktreeRecord,
      removal: RemoveOptions,
    ): Promise<void> {
      await assertContained(run, root, record, removal.target);
      await assertRegistered(run, root, record);
      await orca.remove(record.worktree);
      await deleteBranch(run, root, record.branch);
    },
    async list(): Promise<WorktreeEntry[]> {
      return (await orca.list()).map((item) => ({
        path: item.path,
        branch: item.branch,
        head: item.head,
      }));
    },
  };
}
