// EN: Tests of the hardening bolt for `aidlc-git status` (deferred-findings-git-cli EC-23, EC-24, EC-26): an intent that
// EN: exists only on the tip of its topic branch, a branch tip that git cannot read and a malformed `bolt.md`.
// RU: Тесты bolt hardening для `aidlc-git status` (deferred-findings-git-cli EC-23, EC-24, EC-26): интент, который есть
// RU: только в вершине своей ветки topic, вершина ветки, которую git не может прочитать, и поврежденный `bolt.md`.
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INCEPTION_BRANCH,
  INTENT_ID,
  TOPIC,
  WORK_BRANCH,
  boltMd,
  commitAll,
  makeWorkEnv,
  parseSingleJson,
  runGitCli,
  type CliRun,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

interface StatusResult {
  readonly intents: {
    readonly intent: string;
    readonly legacy: boolean;
    readonly topic: { branch: string } | null;
  }[];
  readonly warnings: string[];
}

function resultOf(run: CliRun): StatusResult {
  return parseSingleJson(run.out)["result"] as StatusResult;
}

describe("an intent recorded only on the tip of its topic branch", () => {
  it("deferred-findings-git-cli#EC-23 the topic is listed from the git block of the tip and the intent is not legacy", async () => {
    const env = makeWorkEnv();
    for (const dir of [env.workDir, env.inceptionDir, env.topicDir]) {
      gitSync(env.repo, "worktree", "remove", "--force", dir);
    }
    gitSync(env.repo, "branch", "-D", WORK_BRANCH, INCEPTION_BRANCH);
    const other = join(env.root, "other");
    gitSync(
      env.repo,
      "worktree",
      "add",
      "-q",
      "-b",
      "feature/other",
      other,
      "origin/dev",
    );
    // EN: The tree of the current worktree has no record of the intent; only the topic tip holds it.
    // RU: В дереве текущего worktree записи интента нет; ее держит только вершина topic.
    for (const dir of [other, env.repo]) {
      gitSync(dir, "rm", "-r", "-q", `memory-bank/intents/${INTENT_ID}`);
      commitAll(dir, "docs(x): drop the intent record");
    }
    const run = await runGitCli(other, [
      "status",
      "--intent",
      INTENT_ID,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const intent = resultOf(run).intents[0];
    expect(intent?.legacy).toBe(false);
    expect(intent?.topic?.branch).toBe(TOPIC);
  });
});

describe("a branch tip that git cannot read", () => {
  it("deferred-findings-git-cli#EC-24 a recorded work branch whose tip object is missing gives a warning naming the branch", async () => {
    const env = makeWorkEnv();
    const broken = `${TOPIC}--construction--other-work--${INTENT_ID}`;
    // EN: Only branches recorded in a bolt record are read (integration-state-from-git#AC-7): the bolt records it.
    // RU: Читаются только ветки, записанные в записи болта (integration-state-from-git#AC-7): болт ее записывает.
    writeFiles(env.topicDir, {
      "memory-bank/bolts/other-work-1a2b3c4d/bolt.md": boltMd(
        { provider: "git", branch: broken, worktree: join(env.root, "gone") },
        { id: "other-work-1a2b3c4d" },
      ),
    });
    const commit = gitSync(
      env.repo,
      "commit-tree",
      "HEAD^{tree}",
      "-m",
      "docs(x): orphan tip",
    );
    gitSync(env.repo, "update-ref", `refs/heads/${broken}`, commit);
    const objects = join(env.repo, ".git", "objects", commit.slice(0, 2));
    rmSync(join(objects, commit.slice(2)));
    expect(readdirSync(objects)).not.toContain(commit.slice(2));
    const run = await runGitCli(env.topicDir, [
      "status",
      "--intent",
      INTENT_ID,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(resultOf(run).warnings.some((text) => text.includes(broken))).toBe(
      true,
    );
  });

  it("deferred-findings-git-cli#EC-24 a path that is absent in a readable tip stays silent", async () => {
    const env = makeWorkEnv();
    const run = await runGitCli(env.topicDir, [
      "status",
      "--intent",
      INTENT_ID,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(resultOf(run).warnings).toEqual([]);
  });
});

describe("a malformed bolt.md", () => {
  it("deferred-findings-git-cli#EC-26 a bolt.md without frontmatter is skipped with a warning naming the path and the other intent is listed", async () => {
    const env = makeWorkEnv();
    writeFiles(env.topicDir, {
      "memory-bank/bolts/broken-bolt-0a0a0a0a/bolt.md": "no frontmatter here\n",
    });
    const run = await runGitCli(env.topicDir, [
      "status",
      "--intent",
      INTENT_ID,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const result = resultOf(run);
    expect(result.intents.map((entry) => entry.intent)).toEqual([INTENT_ID]);
    expect(
      result.warnings.some((text) =>
        text.includes("broken-bolt-0a0a0a0a/bolt.md"),
      ),
    ).toBe(true);
  });

  it("deferred-findings-git-cli#EC-26 a bolt.md with invalid YAML is skipped with a warning naming the path", async () => {
    const env = makeWorkEnv();
    writeFiles(env.topicDir, {
      "memory-bank/bolts/broken-bolt-0a0a0a0a/bolt.md":
        "---\nid: [unclosed\n---\n",
    });
    const run = await runGitCli(env.topicDir, [
      "status",
      "--intent",
      INTENT_ID,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(
      resultOf(run).warnings.some((text) =>
        text.includes("broken-bolt-0a0a0a0a/bolt.md"),
      ),
    ).toBe(true);
  });
});
