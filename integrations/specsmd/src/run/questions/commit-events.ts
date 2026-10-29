// EN: Commit of the coordinator event log `events.jsonl` on the topic branch.
// RU: Коммит журнала событий координатора `events.jsonl` в тематической ветке.
import { assertIntentId } from "../../autonomy/level.js";
import { defaultGitRun, gitText } from "../../git/worktree/git-run.js";

export interface CommitEventsResult {
  // EN: True when a commit was created.
  // RU: True, если коммит создан.
  readonly committed: boolean;
  // EN: Hash of the new commit, or `null`.
  // RU: Хеш нового коммита либо `null`.
  readonly sha: string | null;
}

/**
 * EN: Commits `memory-bank/intents/<intent>/events.jsonl` with `chore(<intent>): record coordinator events` when it has
 * EN: uncommitted lines; no other file is committed (`git commit --only`), staged changes of other files stay staged.
 * RU: Коммитит `memory-bank/intents/<intent>/events.jsonl` с сообщением `chore(<intent>): record coordinator events`,
 * RU: если в нем есть незакоммиченные строки; другие файлы не коммитятся (`git commit --only`), подготовленные
 * RU: изменения других файлов остаются подготовленными.
 */
export async function commitCoordinatorEvents(
  root: string,
  intent: string,
): Promise<CommitEventsResult> {
  assertIntentId(intent);
  const path = `memory-bank/intents/${intent}/events.jsonl`;
  const status = await gitText(
    defaultGitRun,
    root,
    ["status", "--porcelain=v1", "--untracked-files=all", "--", path],
    "status of the event log",
  );
  if (status === "") {
    return { committed: false, sha: null };
  }
  await gitText(
    defaultGitRun,
    root,
    ["add", "--", path],
    "stage the event log",
  );
  await gitText(
    defaultGitRun,
    root,
    [
      "commit",
      "--quiet",
      "--only",
      "-m",
      `chore(${intent}): record coordinator events`,
      "--",
      path,
    ],
    "commit the event log",
  );
  const sha = await gitText(
    defaultGitRun,
    root,
    ["rev-parse", "HEAD"],
    "commit of the event log",
  );
  return { committed: true, sha };
}
