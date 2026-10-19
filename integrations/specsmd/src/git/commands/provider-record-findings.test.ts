// EN: Repro test of the review finding f-4881eb54dfab: `status` reports the provider of the topic entry from the key
// EN: `provider` of the git block of requirements.md. Stage entries no longer exist, so a block that still holds the
// EN: old stage keys yields no `inception` or `operations` entry (remove-stage-branches).
// RU: Тест-воспроизведение замечания ревью f-4881eb54dfab: `status` сообщает провайдера записи topic из ключа
// RU: `provider` блока git файла requirements.md. Записей стадий больше нет, поэтому блок со старыми ключами стадий не
// RU: дает записей `inception` и `operations` (remove-stage-branches).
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

describe("status reports the provider of the topic entry", () => {
  it("f-4881eb54dfab status reports the topic provider from its key and no stage entries", async () => {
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
        "  provider: orca",
        "  inception_provider: git",
        "  operations_provider: git",
        "---",
        "",
        "# Requirements",
        "",
      ].join("\n"),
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
        intents: Record<string, unknown>[];
      }
    ).intents[0];
    expect(intent?.["topic"]).toMatchObject({
      branch: TOPIC,
      provider: "orca",
    });
    expect(intent).not.toHaveProperty("inception");
    expect(intent).not.toHaveProperty("operations");
  });
});
