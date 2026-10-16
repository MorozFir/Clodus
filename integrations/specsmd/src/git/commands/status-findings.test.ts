// EN: Repro tests of the review findings f-1e46c1866d1e and f-f48f9f3a0f70 (report-git-status AC-1): `integrated` of
// EN: the topic, inception and operations branches means merged into the integration target of the branch (stage
// EN: branches into the topic branch, the topic branch into the remote base); a branch without own commits is never
// EN: `integrated`.
// RU: Тесты-воспроизведения замечаний ревью f-1e46c1866d1e и f-f48f9f3a0f70 (report-git-status AC-1): `integrated`
// RU: для веток topic, inception и operations означает слияние в целевую ветку интеграции (ветки стадий - в topic,
// RU: topic - в удаленную базу); ветка без собственных коммитов никогда не `integrated`.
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
  requirementsFor,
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
  readonly inception: BranchJson | null;
  readonly operations: BranchJson | null;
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

function commitIn(dir: string, file: string): void {
  writeFiles(dir, { [file]: `${file}\n` });
  gitSync(dir, "add", "-A");
  gitSync(dir, "commit", "-q", "-m", `add ${file}`);
}

describe("status integrated means merged into the integration target", () => {
  it("f-1e46c1866d1e a freshly started topic and inception branch without own commits are not integrated", async () => {
    const root = makeRealTempDir("aidlc-wtroot-");
    const { repo } = makeRepoWithRemote({
      [REQUIREMENTS]: requirementsFor(INTENT_ID),
      "memory-bank/git.yaml": `schema: aidlc-git/v1\nworktree_provider: git\nworktree_root: ${JSON.stringify(root)}\n`,
    });
    const started = await runGitCli(
      repo,
      [
        "topic",
        "start",
        "--type",
        "feature",
        "--name",
        "demo",
        "--intent",
        INTENT_ID,
      ],
      {},
      { now: () => new Date("2026-10-10T12:00:00Z") },
    );
    expect(started.code, started.err).toBe(0);
    const intent = await statusOf(
      join(root, `feature-demo--inception--${INTENT_ID}`),
    );
    expect(intent.topic?.state).toBe("unmerged");
    expect(intent.inception?.state).toBe("unmerged");
  });

  it("f-f48f9f3a0f70 topic, inception and operations branches that start at origin/dev are not integrated", async () => {
    const env = branchesEnv();
    const intent = await statusOf(env.repo);
    expect(intent.topic?.state).toBe("unmerged");
    expect(intent.inception?.state).toBe("unmerged");
    expect(intent.operations?.state).toBe("unmerged");
  });

  it("f-1e46c1866d1e an inception branch with own commits that is merged into the topic branch is integrated while the topic branch is not", async () => {
    const env = branchesEnv();
    commitIn(env.inceptionDir, "inception.txt");
    gitSync(env.topicDir, "merge", "-q", "--no-ff", "-m", "merge", INCEPTION);
    const intent = await statusOf(env.repo);
    expect(intent.inception?.state).toBe("integrated");
    expect(intent.topic?.state).toBe("unmerged");
    expect(intent.operations?.state).toBe("unmerged");
  });

  it("f-f48f9f3a0f70 an operations branch with own commits that is merged into the topic branch is integrated while the topic branch is not", async () => {
    const env = branchesEnv();
    commitIn(env.operationsDir, "operations.txt");
    gitSync(env.topicDir, "merge", "-q", "--no-ff", "-m", "merge", OPERATIONS);
    const intent = await statusOf(env.repo);
    expect(intent.operations?.state).toBe("integrated");
    expect(intent.topic?.state).toBe("unmerged");
    expect(intent.inception?.state).toBe("unmerged");
  });
});
