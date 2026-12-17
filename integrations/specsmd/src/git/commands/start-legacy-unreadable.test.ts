// EN: Tests of the deferred finding f-f2956cc39b06 (session-bolt-on-topic#AC-5): the session check of `bolt start` skips
// EN: a `bolt.md` that cannot be read only when its bolt id positively belongs to another intent (it ends with an 8-hex
// EN: hash that differs from the hash of the intent); a broken record of a bolt id without a hash, or any broken record
// EN: of an intent without a hash, refuses the session bolt with exit 3 naming the file. Temporary repositories.
// RU: Тесты отложенного замечания f-f2956cc39b06 (session-bolt-on-topic#AC-5): проверка сессии `bolt start` пропускает
// RU: нечитаемый `bolt.md`, только если id его болта заведомо принадлежит другому интенту (оканчивается 8-значным
// RU: шестнадцатеричным хешем, отличным от хеша интента); испорченная запись болта с id без хеша или любая испорченная
// RU: запись интента без хеша отклоняет болт сессии с кодом 3 с указанием файла. Временные репозитории.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  PLANNED_BOLT,
  STATE_V2,
  TOPIC_X,
  boltFileOf,
  commitAll,
  headsAndWorktrees,
  intentRequirementsMd,
  makeTopicEnv,
  plannedBoltMd,
  runGitCli,
  workTreeFiles,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const LEGACY_INTENT = "legacy-intent";
const LEGACY_BOLT = "legacy-work";

// EN: A record that a session bolt left and that later got a YAML syntax error (an unclosed quote).
// RU: Запись, оставленная болтом сессии, в которую позже попала синтаксическая ошибка YAML (незакрытая кавычка).
function brokenRecord(id: string, intent: string): string {
  return [
    "---",
    `id: ${id}`,
    "unit: core",
    `intent: ${intent}`,
    'status: "in-progress',
    "git:",
    `  schema: ${STATE_V2}`,
    `  branch: ${TOPIC_X}`,
    "---",
    "",
  ].join("\n");
}

// EN: The branch model fixture plus the unhashed intent `legacy-intent` (v2 block on the topic) and its planned bolt.
// RU: Фикстура модели веток и интент без хеша `legacy-intent` (блок v2 на topic) с его запланированным болтом.
function withLegacyIntent(files: Record<string, string>): TopicEnv {
  const env = makeTopicEnv();
  writeFiles(env.repo, {
    [`memory-bank/intents/${LEGACY_INTENT}/requirements.md`]:
      intentRequirementsMd(
        {
          schema: STATE_V2,
          topic_branch: TOPIC_X,
          target_branch: "dev",
          topic_worktree: env.repo,
        },
        LEGACY_INTENT,
      ),
    [boltFileOf(LEGACY_BOLT)]: plannedBoltMd(LEGACY_BOLT, {
      intent: LEGACY_INTENT,
    }),
    ...files,
  });
  commitAll(env.repo, "docs(memory-bank): record the legacy intent");
  return env;
}

async function expectRefusedNaming(
  env: TopicEnv,
  bolt: string,
  file: string,
): Promise<void> {
  const refs = headsAndWorktrees(env.repo);
  const files = workTreeFiles(env.repo);
  const run = await runGitCli(env.repo, ["bolt", "start", bolt], {}, env.deps);
  expect(run.code, run.err).toBe(3);
  expect(run.err).toContain(file);
  expect(headsAndWorktrees(env.repo)).toEqual(refs);
  expect(workTreeFiles(env.repo)).toEqual(files);
}

describe("session bolt start and unreadable records without the intent hash", () => {
  it("f-f2956cc39b06 session-bolt-on-topic#AC-5 an unparsable record of the bolt core-other (no hash) of a hashed intent refuses the session bolt with exit 3 naming the file", async () => {
    const env = makeTopicEnv();
    writeFiles(env.repo, {
      [boltFileOf("core-other")]: brokenRecord("core-other", "alpha-1a2b3c4d"),
    });
    commitAll(env.repo, "docs(core): record a broken session record");
    await expectRefusedNaming(env, PLANNED_BOLT, boltFileOf("core-other"));
  });

  it("f-f2956cc39b06 session-bolt-on-topic#AC-5 an unparsable record of a bolt without a hash of an intent without a hash refuses the session bolt with exit 3 naming the file", async () => {
    const env = withLegacyIntent({
      [boltFileOf("legacy-broken")]: brokenRecord(
        "legacy-broken",
        LEGACY_INTENT,
      ),
    });
    await expectRefusedNaming(env, LEGACY_BOLT, boltFileOf("legacy-broken"));
  });

  it("regression f-f2956cc39b06 session-bolt-on-topic#AC-5 for an intent without a hash an unparsable record of a hashed bolt id belongs to another intent and is skipped", async () => {
    const env = withLegacyIntent({
      [boltFileOf("core-broken-1a2b3c4d")]: brokenRecord(
        "core-broken-1a2b3c4d",
        "alpha-1a2b3c4d",
      ),
    });
    const run = await runGitCli(
      env.repo,
      ["bolt", "start", LEGACY_BOLT],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(0);
  });

  it("regression f-f2956cc39b06 session-bolt-on-topic#AC-5 an unparsable record whose id ends with the hash of another intent is skipped and the session bolt of the hashed intent starts", async () => {
    const env = makeTopicEnv();
    writeFiles(env.repo, {
      [boltFileOf("core-broken-9f8e7d6c")]: brokenRecord(
        "core-broken-9f8e7d6c",
        "beta-9f8e7d6c",
      ),
    });
    commitAll(env.repo, "docs(core): record a broken foreign record");
    const run = await runGitCli(
      env.repo,
      ["bolt", "start", PLANNED_BOLT],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(0);
  });
});
