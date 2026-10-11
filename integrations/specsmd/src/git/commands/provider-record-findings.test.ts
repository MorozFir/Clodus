// EN: Repro tests of the review findings f-0acd2b19546d and f-4881eb54dfab: the git block of requirements.md records
// EN: the provider of every entry (`provider` of the topic worktree, `inception_provider`, `operations_provider`);
// EN: `stage start` writes only the key of its own stage; `status` reports the provider of each entry from its key.
// RU: Тесты-воспроизведения замечаний ревью f-0acd2b19546d и f-4881eb54dfab: блок git файла requirements.md хранит
// RU: провайдера каждой записи (`provider` worktree topic, `inception_provider`, `operations_provider`);
// RU: `stage start` пишет только ключ своей стадии; `status` сообщает провайдера каждой записи из ее ключа.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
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
import { FakeOrca } from "../worktree/test-helpers.js";

afterEach(cleanupTempDirs);

const clock = (): Date => new Date("2026-10-10T12:00:00Z");
const TOPIC = "feature/demo";
const INCEPTION = `${TOPIC}--inception--${INTENT_ID}`;
const OPERATIONS = `${TOPIC}--operations--${INTENT_ID}`;
const REQUIREMENTS = `memory-bank/intents/${INTENT_ID}/requirements.md`;

function blockOf(file: string): Record<string, unknown> {
  const git = FrontmatterDocument.parse(readFileSync(file)).get("git");
  return (git ?? {}) as Record<string, unknown>;
}

function gitYaml(provider: "git" | "orca", root: string): string {
  return `schema: aidlc-git/v1\nworktree_provider: ${provider}\nworktree_root: ${JSON.stringify(root)}\n`;
}

function requirements(extra: readonly string[]): string {
  return [
    "---",
    `intent: ${INTENT_ID}`,
    "phase: construction",
    "git:",
    `  topic_branch: ${TOPIC}`,
    "  base_branch: dev",
    ...extra,
    "---",
    "",
    "# Requirements",
    "",
  ].join("\n");
}

// EN: A topic branch with its worktree that holds the recorded block and the configuration of the provider.
// RU: Ветка topic с worktree, где закоммитированы записанный блок и настройка провайдера.
function topicEnv(
  configured: "git" | "orca",
  extra: readonly string[],
): { repo: string; root: string; topicDir: string; orca: FakeOrca } {
  const { repo } = makeRepoWithRemote();
  const root = makeRealTempDir("aidlc-wtroot-");
  const topicDir = join(root, "feature-demo");
  gitSync(repo, "worktree", "add", "-q", "-b", TOPIC, topicDir, "origin/dev");
  writeFiles(topicDir, {
    "memory-bank/git.yaml": gitYaml(configured, root),
    [REQUIREMENTS]: requirements([
      `  topic_worktree: ${JSON.stringify(topicDir)}`,
      ...extra,
    ]),
  });
  gitSync(topicDir, "add", "-A");
  gitSync(topicDir, "commit", "-q", "-m", "record artifacts");
  const orca = new FakeOrca({ repo, root: makeRealTempDir("aidlc-orca-") });
  return { repo, root, topicDir, orca };
}

describe("provider recorded per entry by topic start and stage start", () => {
  it("f-0acd2b19546d topic start with the git provider records provider and inception_provider git", async () => {
    const root = makeRealTempDir("aidlc-wtroot-");
    const { repo } = makeRepoWithRemote({
      [REQUIREMENTS]: `---\nintent: ${INTENT_ID}\nphase: inception\n---\n\n# Requirements\n`,
      "memory-bank/git.yaml": gitYaml("git", root),
    });
    const result = await runGitCli(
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
        "--json",
      ],
      {},
      { now: clock },
    );
    expect(result.code, result.err).toBe(0);
    const inception = (
      parseSingleJson(result.out)["result"] as {
        inception: { worktree: string };
      }
    ).inception.worktree;
    expect(blockOf(join(inception, REQUIREMENTS))).toMatchObject({
      provider: "git",
      inception_provider: "git",
    });
  });

  it("f-0acd2b19546d topic start through Orca records provider and inception_provider orca", async () => {
    const root = makeRealTempDir("aidlc-wtroot-");
    const { repo } = makeRepoWithRemote({
      [REQUIREMENTS]: `---\nintent: ${INTENT_ID}\nphase: inception\n---\n\n# Requirements\n`,
      "memory-bank/git.yaml": gitYaml("orca", root),
    });
    const orca = new FakeOrca({ repo, root: makeRealTempDir("aidlc-orca-") });
    const result = await runGitCli(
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
        "--json",
      ],
      {},
      { orca, now: clock },
    );
    expect(result.code, result.err).toBe(0);
    const inception = (
      parseSingleJson(result.out)["result"] as {
        inception: { worktree: string };
      }
    ).inception.worktree;
    expect(blockOf(join(inception, REQUIREMENTS))).toMatchObject({
      provider: "orca",
      inception_provider: "orca",
    });
  });

  it("f-0acd2b19546d stage start through Orca keeps provider and inception_provider and records operations_provider orca", async () => {
    const env = topicEnv("orca", [
      "  provider: git",
      `  inception_branch: ${INCEPTION}`,
      "  inception_provider: git",
    ]);
    const result = await runGitCli(
      env.topicDir,
      ["stage", "start", "--intent", INTENT_ID, "--stage", "operations"],
      {},
      { orca: env.orca, now: clock },
    );
    expect(result.code, result.err).toBe(0);
    const path = env.orca.created[0]?.path ?? "";
    const block = blockOf(join(path, REQUIREMENTS));
    expect(block["operations_branch"]).toBe(OPERATIONS);
    expect(block["operations_provider"]).toBe("orca");
    expect(block["provider"]).toBe("git");
    expect(block["inception_provider"]).toBe("git");
  });

  it("f-4881eb54dfab stage start by the git provider keeps provider and inception_provider orca and records operations_provider git", async () => {
    const env = topicEnv("git", [
      "  provider: orca",
      `  inception_branch: ${INCEPTION}`,
      "  inception_provider: orca",
    ]);
    const result = await runGitCli(
      env.topicDir,
      ["stage", "start", "--intent", INTENT_ID, "--stage", "operations"],
      {},
      { orca: env.orca, now: clock },
    );
    expect(result.code, result.err).toBe(0);
    const path = join(env.root, `feature-demo--operations--${INTENT_ID}`);
    const block = blockOf(join(path, REQUIREMENTS));
    expect(block["operations_provider"]).toBe("git");
    expect(block["provider"]).toBe("orca");
    expect(block["inception_provider"]).toBe("orca");
  });
});

interface EntryJson {
  readonly provider: string | null;
}

// EN: Topic, inception and operations branches with worktrees and a block that records a provider for each of them.
// RU: Ветки topic, inception и operations с worktree и блок, записывающий провайдера для каждой из них.
describe("status reports the provider of each entry", () => {
  it("f-4881eb54dfab status reports the topic, inception and operations providers from their own keys", async () => {
    const { repo } = makeRepoWithRemote();
    const root = makeRealTempDir("aidlc-wtroot-");
    const topicDir = join(root, "feature-demo");
    const inceptionDir = join(root, `feature-demo--inception--${INTENT_ID}`);
    const operationsDir = join(root, `feature-demo--operations--${INTENT_ID}`);
    gitSync(repo, "worktree", "add", "-q", "-b", TOPIC, topicDir, "origin/dev");
    gitSync(
      repo,
      "worktree",
      "add",
      "-q",
      "-b",
      INCEPTION,
      inceptionDir,
      TOPIC,
    );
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
      [REQUIREMENTS]: requirements([
        `  topic_worktree: ${JSON.stringify(topicDir)}`,
        `  inception_branch: ${INCEPTION}`,
        `  inception_worktree: ${JSON.stringify(inceptionDir)}`,
        `  operations_branch: ${OPERATIONS}`,
        `  operations_worktree: ${JSON.stringify(operationsDir)}`,
        "  provider: git",
        "  inception_provider: orca",
        "  operations_provider: orca",
      ]),
    });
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
          topic: EntryJson;
          inception: EntryJson;
          operations: EntryJson;
        }>;
      }
    ).intents[0];
    expect(intent?.topic.provider).toBe("git");
    expect(intent?.inception.provider).toBe("orca");
    expect(intent?.operations.provider).toBe("orca");
  });
});
