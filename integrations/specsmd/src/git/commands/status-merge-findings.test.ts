// EN: Repro tests of the review findings f-bd6fd24f2ead and f-c1b2ecf5bf77: a stage branch is `integrated` when its tip
// EN: is a parent of a merge commit reachable from the topic branch, the topic branch when its tip is a parent of a
// EN: merge commit reachable from the remote base; a fast-forward or a rebase is not an integration, and a branch
// EN: checked out from a remote-tracking branch is judged by its commits, not by its reflog.
// RU: Тесты-воспроизведения замечаний ревью f-bd6fd24f2ead и f-c1b2ecf5bf77: ветка стадии `integrated`, если ее
// RU: вершина - родитель merge-коммита, достижимого из ветки topic, ветка topic - если ее вершина - родитель
// RU: merge-коммита, достижимого из удаленной базы; fast-forward и rebase не являются интеграцией, а ветка, выбранная
// RU: из remote-tracking ветки, оценивается по коммитам, а не по reflog.
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  advanceRemote,
  makeRealTempDir,
  makeRepoWithRemote,
  parseSingleJson,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const TOPIC = "feature/demo";
const INCEPTION = `${TOPIC}--inception--${INTENT_ID}`;
const REQUIREMENTS = `memory-bank/intents/${INTENT_ID}/requirements.md`;

interface Env {
  readonly repo: string;
  readonly topicDir: string;
  readonly inceptionDir: string;
}

// EN: Topic and inception branches with worktrees at origin/dev and the recorded git block.
// RU: Ветки topic и inception с worktree на origin/dev и записанный блок git.
function env(): Env {
  const { repo } = makeRepoWithRemote();
  const root = makeRealTempDir("aidlc-wtroot-");
  const topicDir = join(root, "feature-demo");
  const inceptionDir = join(root, `feature-demo--inception--${INTENT_ID}`);
  gitSync(repo, "worktree", "add", "-q", "-b", TOPIC, topicDir, "origin/dev");
  gitSync(repo, "worktree", "add", "-q", "-b", INCEPTION, inceptionDir, TOPIC);
  writeFiles(repo, {
    [REQUIREMENTS]: [
      "---",
      `intent: ${INTENT_ID}`,
      "phase: construction",
      "git:",
      `  topic_branch: ${TOPIC}`,
      "  base_branch: dev",
      `  topic_worktree: ${JSON.stringify(topicDir)}`,
      `  inception_branch: ${INCEPTION}`,
      `  inception_worktree: ${JSON.stringify(inceptionDir)}`,
      "  operations_branch: null",
      "  provider: git",
      "---",
      "",
      "# Requirements",
      "",
    ].join("\n"),
  });
  return { repo, topicDir, inceptionDir };
}

function commitIn(dir: string, file: string): void {
  writeFiles(dir, { [file]: `${file}\n` });
  gitSync(dir, "add", "-A");
  gitSync(dir, "commit", "-q", "-m", `add ${file}`);
}

async function states(
  repo: string,
): Promise<{ topic: string | undefined; inception: string | undefined }> {
  const result = await runGitCli(repo, [
    "status",
    "--intent",
    INTENT_ID,
    "--json",
  ]);
  expect(result.code, result.err).toBe(0);
  const intent = (
    parseSingleJson(result.out)["result"] as {
      intents: Array<{
        topic: { state: string } | null;
        inception: { state: string } | null;
      }>;
    }
  ).intents[0];
  return { topic: intent?.topic?.state, inception: intent?.inception?.state };
}

// EN: Publishes `branch` and makes the remote `dev` a merge commit that has the tip of `branch` as its second parent.
// RU: Публикует `branch` и делает удаленную `dev` merge-коммитом, у которого вершина `branch` - второй родитель.
function mergeIntoRemoteDev(repo: string, branch: string): void {
  gitSync(repo, "push", "-q", "origin", branch);
  const tree = gitSync(repo, "rev-parse", `${branch}^{tree}`);
  const merge = gitSync(
    repo,
    "commit-tree",
    tree,
    "-p",
    "origin/dev",
    "-p",
    branch,
    "-m",
    "merge",
  );
  gitSync(repo, "push", "-q", "origin", `${merge}:refs/heads/dev`);
  gitSync(repo, "fetch", "-q", "origin");
}

// EN: Replaces the local branch by one checked out from its remote-tracking branch, as in a fresh clone.
// RU: Заменяет локальную ветку выбранной из ее remote-tracking ветки, как в свежем клоне.
function recheckoutFromRemote(repo: string, branch: string, dir: string): void {
  gitSync(repo, "push", "-q", "origin", branch);
  gitSync(repo, "fetch", "-q", "origin");
  gitSync(repo, "worktree", "remove", "--force", dir);
  gitSync(repo, "branch", "-D", branch);
  gitSync(repo, "worktree", "add", "-q", "-b", branch, dir, `origin/${branch}`);
}

describe("status integrated is decided by merge commits", () => {
  it("f-bd6fd24f2ead an inception branch that the topic branch only fast-forwarded to is unmerged", async () => {
    const e = env();
    commitIn(e.inceptionDir, "inception.txt");
    gitSync(e.topicDir, "merge", "-q", "--ff-only", INCEPTION);
    expect((await states(e.repo)).inception).toBe("unmerged");
  });

  it("f-bd6fd24f2ead an inception branch rebased onto the topic branch and fast-forwarded is unmerged", async () => {
    const e = env();
    commitIn(e.topicDir, "topic.txt");
    commitIn(e.inceptionDir, "inception.txt");
    gitSync(e.inceptionDir, "rebase", "-q", TOPIC);
    gitSync(e.topicDir, "merge", "-q", "--ff-only", INCEPTION);
    expect((await states(e.repo)).inception).toBe("unmerged");
  });

  it("f-bd6fd24f2ead an inception branch merged into the topic branch stays integrated after a fresh-clone style checkout", async () => {
    const e = env();
    commitIn(e.inceptionDir, "inception.txt");
    gitSync(e.topicDir, "merge", "-q", "--no-ff", "-m", "merge", INCEPTION);
    recheckoutFromRemote(e.repo, INCEPTION, e.inceptionDir);
    expect((await states(e.repo)).inception).toBe("integrated");
  });

  it("f-c1b2ecf5bf77 a topic branch that the remote base only fast-forwarded to is unmerged", async () => {
    const e = env();
    commitIn(e.topicDir, "topic.txt");
    gitSync(e.repo, "push", "-q", "origin", `${TOPIC}:refs/heads/dev`);
    gitSync(e.repo, "fetch", "-q", "origin");
    expect((await states(e.repo)).topic).toBe("unmerged");
  });

  it("f-c1b2ecf5bf77 a topic branch rebased onto the remote base and fast-forwarded is unmerged", async () => {
    const e = env();
    commitIn(e.topicDir, "topic.txt");
    const bare = gitSync(e.repo, "remote", "get-url", "origin");
    advanceRemote(bare, "dev", { "other.txt": "other\n" });
    gitSync(e.repo, "fetch", "-q", "origin");
    gitSync(e.topicDir, "rebase", "-q", "origin/dev");
    gitSync(e.repo, "push", "-q", "origin", `${TOPIC}:refs/heads/dev`);
    gitSync(e.repo, "fetch", "-q", "origin");
    expect((await states(e.repo)).topic).toBe("unmerged");
  });

  it("f-c1b2ecf5bf77 a topic branch merged into the remote base stays integrated after a fresh-clone style checkout", async () => {
    const e = env();
    commitIn(e.topicDir, "topic.txt");
    mergeIntoRemoteDev(e.repo, TOPIC);
    gitSync(e.repo, "worktree", "remove", "--force", e.inceptionDir);
    gitSync(e.repo, "branch", "-D", INCEPTION);
    recheckoutFromRemote(e.repo, TOPIC, e.topicDir);
    gitSync(
      e.repo,
      "worktree",
      "add",
      "-q",
      "-b",
      INCEPTION,
      e.inceptionDir,
      TOPIC,
    );
    expect((await states(e.repo)).topic).toBe("integrated");
  });
});
