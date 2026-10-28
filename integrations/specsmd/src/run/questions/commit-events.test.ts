// EN: Commit of the coordinator event log on the topic branch (`commitCoordinatorEvents`).
// RU: Коммит журнала событий координатора в тематической ветке (`commitCoordinatorEvents`).
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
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
});
