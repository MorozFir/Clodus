// EN: Commit of the coordinator event log `events.jsonl` on the topic branch.
// RU: Коммит журнала событий координатора `events.jsonl` в тематической ветке.
import { NotImplementedError } from "./types.js";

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
 * EN: uncommitted lines; no other file is committed.
 * RU: Коммитит `memory-bank/intents/<intent>/events.jsonl` с сообщением `chore(<intent>): record coordinator events`,
 * RU: если в нем есть незакоммиченные строки; другие файлы не коммитятся.
 */
export const commitCoordinatorEvents: (
  root: string,
  intent: string,
) => Promise<CommitEventsResult> = () =>
  Promise.reject(new NotImplementedError("commitCoordinatorEvents"));
