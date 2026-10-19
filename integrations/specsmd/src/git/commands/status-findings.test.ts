// EN: Repro test of the review finding f-f48f9f3a0f70 (report-git-status AC-1): `integrated` of the topic branch means
// EN: merged into the remote base; a branch without own commits is never `integrated`. The stage branch tests were
// EN: removed with the stage branches (remove-stage-branches).
// RU: Тест-воспроизведение замечания ревью f-f48f9f3a0f70 (report-git-status AC-1): `integrated` для ветки topic
// RU: означает слияние в удаленную базу; ветка без собственных коммитов никогда не `integrated`. Тесты веток стадий
// RU: удалены вместе с ветками стадий (remove-stage-branches).
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  makeRealTempDir,
  makeRepoWithRemote,
  parseSingleJson,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const TOPIC = "feature/demo";
const INCEPTION = `${TOPIC}--inception--${INTENT_ID}`;
const OPERATIONS = `${TOPIC}--operations--${INTENT_ID}`;
const REQUIREMENTS = `memory-bank/intents/${INTENT_ID}/requirements.md`;

interface BranchJson {
  readonly branch: string;
  readonly state: string;
}

interface IntentJson {
  readonly topic: BranchJson | null;
}

async function statusOf(cwd: string): Promise<IntentJson> {
  const result = await runGitCli(cwd, [
    "status",
    "--intent",
    INTENT_ID,
    "--json",
  ]);
  expect(result.code, result.err).toBe(0);
  const json = parseSingleJson(result.out);
  const intents = (json["result"] as { intents: IntentJson[] }).intents;
  const intent = intents[0];
  expect(intent).toBeDefined();
  return intent as IntentJson;
}

interface Env {
  readonly repo: string;
  readonly topicDir: string;
  readonly inceptionDir: string;
  readonly operationsDir: string;
}

// EN: Topic, inception and operations branches with their worktrees, all at origin/dev, and the recorded git block.
// RU: Ветки topic, inception и operations с worktree, все на origin/dev, и записанный блок git.
function branchesEnv(): Env {
  const { repo } = makeRepoWithRemote();
  const root = makeRealTempDir("aidlc-wtroot-");
  const topicDir = join(root, "feature-demo");
  const inceptionDir = join(root, `feature-demo--inception--${INTENT_ID}`);
  const operationsDir = join(root, `feature-demo--operations--${INTENT_ID}`);
  gitSync(repo, "worktree", "add", "-q", "-b", TOPIC, topicDir, "origin/dev");
  gitSync(repo, "worktree", "add", "-q", "-b", INCEPTION, inceptionDir, TOPIC);
  gitSync(
    repo,
    "worktree",
    "add",
    "-q",
    "-b",
    OPERATIONS,
    operationsDir,
    TOPIC,
  );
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
      `  operations_branch: ${OPERATIONS}`,
      `  operations_worktree: ${JSON.stringify(operationsDir)}`,
      "  provider: git",
      "---",
      "",
      "# Requirements",
      "",
    ].join("\n"),
  });
  gitSync(repo, "add", "-A");
  gitSync(repo, "commit", "-q", "-m", "record artifacts");
  return { repo, topicDir, inceptionDir, operationsDir };
}

describe("status integrated means merged into the integration target", () => {
  it("f-f48f9f3a0f70 a topic branch that starts at origin/dev is not integrated and the old stage branches give no entry", async () => {
    const env = branchesEnv();
    const intent = await statusOf(env.repo);
    expect(intent.topic?.state).toBe("unmerged");
    expect(intent).not.toHaveProperty("inception");
    expect(intent).not.toHaveProperty("operations");
  });
});
