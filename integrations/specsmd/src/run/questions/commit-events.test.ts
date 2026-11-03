// EN: Commit of the coordinator event log on the topic branch (`commitCoordinatorEvents`).
// RU: Коммит журнала событий координатора в тематической ветке (`commitCoordinatorEvents`).
// EN: A refused commit is a named error of its own class (story run-finish-integration-state AC-3).
// RU: Отказ коммита - именованная ошибка собственного класса (история run-finish-integration-state AC-3).
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RefusalError } from "../../git/errors.js";
import { AidlcError } from "../../shared/errors.js";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import { commitCoordinatorEvents } from "./commit-events.js";
import {
  at,
  eventsFile,
  INTENT,
  makeQuestionsRepo,
  questionLine,
  shownLine,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const MESSAGE = `chore(${INTENT}): record coordinator events`;
const EVENTS = `memory-bank/intents/${INTENT}/events.jsonl`;

function topicRepo(): string {
  const root = makeQuestionsRepo();
  gitSync(root, "checkout", "-q", "-b", "feature/demo");
  return root;
}

describe("commit of coordinator events", () => {
  it("commits uncommitted lines of events.jsonl on the topic branch with the record message and nothing else", async () => {
    const root = topicRepo();
    writeFileSync(
      eventsFile(root),
      `${JSON.stringify(questionLine({ id: "q-0000000a" }))}\n`,
    );
    gitSync(root, "add", EVENTS);
    gitSync(root, "commit", "-q", "-m", "seed");
    appendFileSync(
      eventsFile(root),
      `${JSON.stringify(shownLine("q-0000000a", at(10)))}\n`,
    );
    writeFileSync(join(root, "README.md"), "changed and not staged\n");
    const head = gitSync(root, "rev-parse", "HEAD");

    const result = await commitCoordinatorEvents(root, INTENT);

    expect(result.committed).toBe(true);
    const newHead = gitSync(root, "rev-parse", "HEAD");
    expect(newHead).not.toBe(head);
    expect(result.sha).toBe(newHead);
    expect(gitSync(root, "log", "-1", "--format=%s")).toBe(MESSAGE);
    expect(gitSync(root, "rev-parse", "--abbrev-ref", "HEAD")).toBe(
      "feature/demo",
    );
    expect(
      gitSync(root, "diff-tree", "--no-commit-id", "--name-only", "-r", "HEAD"),
    ).toBe(EVENTS);
    expect(gitSync(root, "status", "--porcelain", "--", EVENTS)).toBe("");
    expect(gitSync(root, "status", "--porcelain", "--", "README.md")).toBe(
      "M README.md",
    );
  });

  it("commits a new untracked events.jsonl", async () => {
    const root = topicRepo();
    writeFileSync(
      eventsFile(root),
      `${JSON.stringify(questionLine({ id: "q-0000000a" }))}\n`,
    );

    const result = await commitCoordinatorEvents(root, INTENT);

    expect(result.committed).toBe(true);
    expect(gitSync(root, "log", "-1", "--format=%s")).toBe(MESSAGE);
    expect(gitSync(root, "status", "--porcelain", "--", EVENTS)).toBe("");
  });

  it("creates no commit when events.jsonl has no uncommitted lines", async () => {
    const root = topicRepo();
    writeFileSync(
      eventsFile(root),
      `${JSON.stringify(questionLine({ id: "q-0000000a" }))}\n`,
    );
    gitSync(root, "add", EVENTS);
    gitSync(root, "commit", "-q", "-m", "seed");
    const head = gitSync(root, "rev-parse", "HEAD");

    const result = await commitCoordinatorEvents(root, INTENT);

    expect(result).toEqual({ committed: false, sha: null });
    expect(gitSync(root, "rev-parse", "HEAD")).toBe(head);
  });

  it("run-finish-integration-state#AC-3 a refused commit of the event log is a named error, not a RefusalError, that names the event log and the topic worktree", async () => {
    // EN: Arrange: uncommitted event lines and a held index lock, so git refuses to stage and commit them.
    // RU: Подготовка: незакоммиченные строки событий и занятая блокировка индекса, поэтому git отказывается их
    // RU: подготовить и закоммитить.
    const root = topicRepo();
    writeFileSync(
      eventsFile(root),
      `${JSON.stringify(questionLine({ id: "q-0000000a" }))}\n`,
    );
    writeFileSync(join(root, ".git", "index.lock"), "");
    const head = gitSync(root, "rev-parse", "HEAD");

    // EN: Act.
    // RU: Действие.
    const outcome = await commitCoordinatorEvents(root, INTENT).then(
      (result): unknown => result,
      (error: unknown) => error,
    );

    // EN: Assert: a typed error of its own class that callers swallowing a `RefusalError` cannot hide; it names the
    // EN: event log and the work tree; nothing was committed.
    // RU: Проверка: типизированная ошибка своего класса, которую не скроют вызывающие, глотающие `RefusalError`; она
    // RU: называет журнал событий и рабочее дерево; ничего не закоммичено.
    const message = outcome instanceof Error ? outcome.message : "";
    expect(outcome, message).toBeInstanceOf(AidlcError);
    expect(outcome, message).not.toBeInstanceOf(RefusalError);
    expect(message).toContain(EVENTS);
    expect(message).toContain(root);
    expect(gitSync(root, "rev-parse", "HEAD")).toBe(head);
  });
});
