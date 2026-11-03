// EN: Commit of the coordinator event log `events.jsonl` on the topic branch.
// RU: Коммит журнала событий координатора `events.jsonl` в тематической ветке.
import { assertIntentId } from "../../autonomy/level.js";
import { defaultGitRun } from "../../git/worktree/git-run.js";
import { AidlcError, type AidlcErrorOptions } from "../../shared/errors.js";

export interface CommitEventsResult {
  // EN: True when a commit was created.
  // RU: True, если коммит создан.
  readonly committed: boolean;
  // EN: Hash of the new commit, or `null`.
  // RU: Хеш нового коммита либо `null`.
  readonly sha: string | null;
}

/**
 * EN: The event log could not be committed: a git step of the commit failed. A class of its own, not a refusal, so a
 * EN: caller that tolerates refusals does not hide it; the message names the event log, the work tree, the git command
 * EN: and its output; exit code 1.
 * RU: Журнал событий не удалось закоммитить: шаг git коммита завершился сбоем. Собственный класс, а не отказ, поэтому
 * RU: вызывающий, допускающий отказы, его не скрывает; сообщение называет журнал событий, рабочее дерево, команду git
 * RU: и ее вывод; код завершения 1.
 */
export class CommitEventsError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("events-commit", message, options);
  }
}

// EN: Runs one git step of the commit and returns its trimmed output; a non-zero exit is a `CommitEventsError`.
// RU: Выполняет один шаг git коммита и возвращает его вывод без краев; ненулевой код - `CommitEventsError`.
async function gitStep(
  root: string,
  path: string,
  args: readonly string[],
  what: string,
): Promise<string> {
  const result = await defaultGitRun(args, { cwd: root });
  if (result.status !== 0) {
    const detail = result.stderr.trim();
    throw new CommitEventsError(
      `events commit of ${path} in ${root} failed at ${what}: git ${args.join(" ")} exited with ${String(result.status)}${detail === "" ? "" : `: ${detail}`}`,
    );
  }
  return result.stdout.trim();
}

/**
 * EN: Commits `memory-bank/intents/<intent>/events.jsonl` with `chore(<intent>): record coordinator events` when it has
 * EN: uncommitted lines; no other file is committed (`git commit --only`), staged changes of other files stay staged.
 * EN: A failing git step rejects with a `CommitEventsError`.
 * RU: Коммитит `memory-bank/intents/<intent>/events.jsonl` с сообщением `chore(<intent>): record coordinator events`,
 * RU: если в нем есть незакоммиченные строки; другие файлы не коммитятся (`git commit --only`), подготовленные
 * RU: изменения других файлов остаются подготовленными. Сбой шага git отклоняется с `CommitEventsError`.
 */
export async function commitCoordinatorEvents(
  root: string,
  intent: string,
): Promise<CommitEventsResult> {
  assertIntentId(intent);
  const path = `memory-bank/intents/${intent}/events.jsonl`;
  const status = await gitStep(
    root,
    path,
    ["status", "--porcelain=v1", "--untracked-files=all", "--", path],
    "the status of the event log",
  );
  if (status === "") {
    return { committed: false, sha: null };
  }
  await gitStep(
    root,
    path,
    ["add", "--", path],
    "the staging of the event log",
  );
  await gitStep(
    root,
    path,
    [
      "commit",
      "--quiet",
      "--only",
      "-m",
      `chore(${intent}): record coordinator events`,
      "--",
      path,
    ],
    "the commit of the event log",
  );
  const sha = await gitStep(
    root,
    path,
    ["rev-parse", "HEAD"],
    "the hash of the new commit",
  );
  return { committed: true, sha };
}
