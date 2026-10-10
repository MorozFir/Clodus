import { RefusalError } from "../errors.js";
import type { GitRun } from "../worktree/types.js";
import { parseNameStatus, type Change } from "./changes.js";

// EN: Reading of the diffs that the messages list.
// RU: Чтение diff, которые перечисляют сообщения.

async function readChanges(
  run: GitRun,
  cwd: string,
  args: readonly string[],
  what: string,
): Promise<Change[]> {
  const result = await run(args, { cwd });
  if (result.status !== 0) {
    const detail = result.stderr.trim();
    throw new RefusalError(
      `${what}: git ${args.join(" ")} exited with ${String(result.status)}${detail === "" ? "" : `: ${detail}`}`,
    );
  }
  return parseNameStatus(result.stdout);
}

/**
 * EN: Staged changes below `pathspecs`: `git diff --cached --name-status -z --no-renames -- <pathspecs>`.
 * RU: Проиндексированные изменения в `pathspecs`: `git diff --cached --name-status -z --no-renames -- <pathspecs>`.
 */
export async function stagedChanges(
  run: GitRun,
  cwd: string,
  pathspecs: readonly string[],
): Promise<Change[]> {
  return readChanges(
    run,
    cwd,
    [
      "diff",
      "--cached",
      "--name-status",
      "-z",
      "--no-renames",
      "--",
      ...pathspecs,
    ],
    "read staged changes",
  );
}

/**
 * EN: Changes of `branch` against the merge base with `topic`: `git diff --name-status -z --no-renames <topic>...<branch>`.
 * RU: Изменения `branch` относительно общего предка с `topic`: `git diff --name-status -z --no-renames <topic>...<branch>`.
 */
export async function branchChanges(
  run: GitRun,
  cwd: string,
  topic: string,
  branch: string,
): Promise<Change[]> {
  for (const name of [topic, branch]) {
    if (name === "" || name.startsWith("-")) {
      throw new RefusalError(`invalid branch name "${name}" for the diff`);
    }
  }
  return readChanges(
    run,
    cwd,
    ["diff", "--name-status", "-z", "--no-renames", `${topic}...${branch}`],
    `read changes of branch ${branch}`,
  );
}
