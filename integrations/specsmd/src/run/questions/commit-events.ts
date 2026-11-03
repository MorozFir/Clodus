// EN: Commit of the coordinator event log `events.jsonl` on the topic branch, under the event log lock.
// RU: Коммит журнала событий координатора `events.jsonl` в тематической ветке под блокировкой журнала событий.
import { withEventLock } from "../../autonomy/events.js";
import { assertIntentId, intentExists } from "../../autonomy/level.js";
import { defaultGitRun } from "../../git/worktree/git-run.js";
import { AidlcError, type AidlcErrorOptions } from "../../shared/errors.js";
import { LOG_LOCK_TIMEOUT_MS } from "./log.js";
import { topicBranch } from "./worktrees.js";

export interface CommitEventsResult {
  // EN: True when a commit was created.
  // RU: True, если коммит создан.
  readonly committed: boolean;
  // EN: Hash of the new commit, or `null`.
  // RU: Хеш нового коммита либо `null`.
  readonly sha: string | null;
}

/**
 * EN: The event log could not be committed: a git step of the commit failed, or the work tree is not on the topic
 * EN: branch of the intent. A class of its own, not a refusal, so a caller that tolerates refusals does not hide it; the
 * EN: message names the event log, the work tree and the git command and its output or both branches; exit code 1.
 * RU: Журнал событий не удалось закоммитить: шаг git коммита завершился сбоем или рабочее дерево не на тематической
 * RU: ветке намерения. Собственный класс, а не отказ, поэтому вызывающий, допускающий отказы, его не скрывает;
 * RU: сообщение называет журнал событий, рабочее дерево и команду git с ее выводом либо обе ветки; код завершения 1.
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

// EN: Refuses the commit when `requirements.md` names `git.topic_branch` and the work tree is on another branch;
// EN: without the key (legacy intents) the branch is not checked.
// RU: Отклоняет коммит, если `requirements.md` называет `git.topic_branch`, а рабочее дерево на другой ветке; без ключа
// RU: (старые намерения) ветка не проверяется.
async function checkBranch(
  root: string,
  intent: string,
  path: string,
): Promise<void> {
  const topic = await topicBranch(root, intent);
  if (topic === null) {
    return;
  }
  const current = await gitStep(
    root,
    path,
    ["rev-parse", "--abbrev-ref", "HEAD"],
    "the current branch",
  );
  if (current !== topic) {
    throw new CommitEventsError(
      `events commit of ${path} in ${root} refused: the work tree is on branch ${current}, but git.topic_branch of intent ${intent} is ${topic}`,
    );
  }
}

/**
 * EN: Commits `memory-bank/intents/<intent>/events.jsonl` with `chore(<intent>): record coordinator events` when it has
 * EN: uncommitted lines; no other file is committed (`git commit --only`), staged changes of other files stay staged.
 * EN: Status, staging and commit run while the event log lock is held (the wait of the log lock), so no line is
 * EN: appended between them. When `git.topic_branch` of the intent is set, a work tree on another branch is refused
 * EN: with a `CommitEventsError` naming both branches and nothing is staged. A failing git step rejects with a
 * EN: `CommitEventsError`. Without the intent directory there is nothing to commit.
 * RU: Коммитит `memory-bank/intents/<intent>/events.jsonl` с сообщением `chore(<intent>): record coordinator events`,
 * RU: если в нем есть незакоммиченные строки; другие файлы не коммитятся (`git commit --only`), подготовленные
 * RU: изменения других файлов остаются подготовленными. Статус, подготовка и коммит выполняются под блокировкой
 * RU: журнала событий (с ожиданием блокировки журнала), поэтому между ними строки не дописываются. Если задан
 * RU: `git.topic_branch` намерения, рабочее дерево на другой ветке отклоняется с `CommitEventsError`, называющей обе
 * RU: ветки, и ничего не подготавливается. Сбой шага git отклоняется с `CommitEventsError`. Без каталога намерения
 * RU: коммитить нечего.
 */
export async function commitCoordinatorEvents(
  root: string,
  intent: string,
): Promise<CommitEventsResult> {
  assertIntentId(intent);
  if (!(await intentExists(root, intent))) {
    return { committed: false, sha: null };
  }
  const path = `memory-bank/intents/${intent}/events.jsonl`;
  return withEventLock(
    root,
    intent,
    async () => {
      const status = await gitStep(
        root,
        path,
        ["status", "--porcelain=v1", "--untracked-files=all", "--", path],
        "the status of the event log",
      );
      if (status === "") {
        return { committed: false, sha: null };
      }
      await checkBranch(root, intent, path);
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
    },
    { timeoutMs: LOG_LOCK_TIMEOUT_MS },
  );
}
