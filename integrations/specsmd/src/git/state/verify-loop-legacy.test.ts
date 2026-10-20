// EN: Tests of the deferred findings f-1b791c22b805 and f-a14bd50653ee (upstream-sync-policy#AC-3): the verify loop scan
// EN: of `sync` and `integrate` skips a bolt record that cannot be read only when its bolt id positively belongs to
// EN: another intent (an 8-hex hash that differs from the hash of the intent); a broken record of an intent without a
// EN: hash or of a bolt id without a hash, and a bolt directory whose `bolt.md` is missing while its
// EN: `verification/state.json` exists, are refused with exit 3 naming the file, and nothing is merged.
// RU: Тесты отложенных замечаний f-1b791c22b805 и f-a14bd50653ee (upstream-sync-policy#AC-3): проверка циклов
// RU: проверки в `sync` и `integrate` пропускает нечитаемую запись болта, только если id болта заведомо принадлежит
// RU: другому интенту (8-значный шестнадцатеричный хеш, отличный от хеша интента); испорченная запись интента без хеша
// RU: или болта с id без хеша и каталог болта, где `bolt.md` нет, а `verification/state.json` есть, отклоняются с кодом 3
// RU: с указанием файла, и ничего не сливается.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  OTHER_BOLT,
  STATE_V2,
  TOPIC_X,
  advanceRemote,
  boltFileOf,
  boltRefs,
  commitAll,
  completeIsolatedBolt,
  intentRequirementsMd,
  makeTopicEnv,
  mergeHeadOf,
  porcelain,
  runGitCli,
  verifyStateJson,
  verifyStatePath,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const LEGACY_INTENT = "model-selection";
const BROKEN = "---\nintent: [unclosed\nstatus: in-progress\n---\n";

function shapeOf(env: TopicEnv): Record<string, unknown> {
  return {
    topic: gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC_X}`),
    bolts: boltRefs(env.repo),
    status: porcelain(env.topicDir),
    mergeHead: mergeHeadOf(env.topicDir),
  };
}

// EN: The branch model fixture with `files` committed and `origin/dev` advanced by one commit that the topic lacks;
// EN: with `legacy` the unhashed intent `model-selection` with a v2 block on the topic is added.
// RU: Фикстура модели веток с закоммиченными `files` и `origin/dev`, продвинутой одним коммитом, которого нет в topic;
// RU: с `legacy` добавляется интент без хеша `model-selection` с блоком v2 на topic.
function upstreamEnv(files: Record<string, string>, legacy = false): TopicEnv {
  const env = makeTopicEnv();
  writeFiles(env.repo, {
    ...(legacy
      ? {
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
        }
      : {}),
    ...files,
  });
  commitAll(env.repo, "docs(core): record bolt records");
  advanceRemote(env.bare, "dev", { "upstream.txt": "from dev\n" });
  return env;
}

async function expectSyncRefused(
  env: TopicEnv,
  intent: string,
  fragment: string,
): Promise<void> {
  const before = shapeOf(env);
  const run = await runGitCli(
    env.topicDir,
    ["sync", "--intent", intent],
    {},
    env.deps,
  );
  expect(run.code, run.err).toBe(3);
  expect(run.err).toContain(fragment);
  expect(shapeOf(env)).toEqual(before);
}

describe("sync and broken records without the intent hash", () => {
  it("f-1b791c22b805 f-a14bd50653ee upstream-sync-policy#AC-3 sync of an intent without a hash with an unparsable bolt.md and an active state.json exits 3 naming the file and merges nothing", async () => {
    const env = upstreamEnv(
      {
        [boltFileOf("model-resolution-cli")]: BROKEN,
        [verifyStatePath("model-resolution-cli")]: verifyStateJson(
          "model-resolution-cli",
          "implementing",
        ),
      },
      true,
    );
    await expectSyncRefused(
      env,
      LEGACY_INTENT,
      boltFileOf("model-resolution-cli"),
    );
  });

  it("f-a14bd50653ee upstream-sync-policy#AC-3 sync of a hashed intent with an unparsable bolt.md of a bolt id without a hash and an active state.json exits 3 naming the file", async () => {
    const env = upstreamEnv({
      [boltFileOf("core-other")]: BROKEN,
      [verifyStatePath("core-other")]: verifyStateJson("core-other", "locking"),
    });
    await expectSyncRefused(env, INTENT_ID, boltFileOf("core-other"));
  });

  it("f-a14bd50653ee upstream-sync-policy#AC-3 sync of a hashed intent with a bolt directory of the intent hash whose bolt.md is missing next to an active state.json exits 3 naming the file", async () => {
    const env = upstreamEnv({
      [verifyStatePath("core-gone-1a2b3c4d")]: verifyStateJson(
        "core-gone-1a2b3c4d",
        "implementing",
      ),
    });
    await expectSyncRefused(
      env,
      INTENT_ID,
      "memory-bank/bolts/core-gone-1a2b3c4d",
    );
  });

  it("f-a14bd50653ee upstream-sync-policy#AC-3 sync of an intent without a hash with a bolt directory whose bolt.md is missing next to an active state.json exits 3 naming the file", async () => {
    const env = upstreamEnv(
      {
        [verifyStatePath("model-gone")]: verifyStateJson(
          "model-gone",
          "verifying",
        ),
      },
      true,
    );
    await expectSyncRefused(env, LEGACY_INTENT, "memory-bank/bolts/model-gone");
  });

  it("regression f-a14bd50653ee upstream-sync-policy#AC-3 an unparsable bolt.md with the hash of another intent and an active state.json is skipped and sync merges the target", async () => {
    const env = upstreamEnv({
      [boltFileOf("core-broken-9f8e7d6c")]: BROKEN,
      [verifyStatePath("core-broken-9f8e7d6c")]: verifyStateJson(
        "core-broken-9f8e7d6c",
        "implementing",
      ),
    });
    const run = await runGitCli(
      env.topicDir,
      ["sync", "--intent", INTENT_ID],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(0);
  });
});

describe("integrate and broken records without the intent hash", () => {
  it("f-a14bd50653ee upstream-sync-policy#AC-3 integrate of a complete bolt while a bolt directory of the intent has a state.json in a verify loop and no bolt.md exits 3 naming the file and merges nothing", async () => {
    const env = makeTopicEnv();
    const other = await completeIsolatedBolt(env, OTHER_BOLT);
    writeFiles(env.topicDir, {
      [verifyStatePath("core-gone-1a2b3c4d")]: verifyStateJson(
        "core-gone-1a2b3c4d",
        "implementing",
      ),
    });
    commitAll(env.topicDir, "docs(core): record a verify loop state");
    const before = shapeOf(env);
    const run = await runGitCli(
      env.topicDir,
      ["integrate", "--intent", INTENT_ID, "--bolt", OTHER_BOLT],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("memory-bank/bolts/core-gone-1a2b3c4d");
    expect(shapeOf(env)).toEqual(before);
    expect(gitSync(env.repo, "rev-parse", other.branch)).toBe(other.tip);
  });

  it("f-a14bd50653ee upstream-sync-policy#AC-3 integrate of a complete bolt while a bolt id without a hash has an unparsable bolt.md and an active state.json exits 3 naming the file", async () => {
    const env = makeTopicEnv();
    await completeIsolatedBolt(env, OTHER_BOLT);
    writeFiles(env.topicDir, {
      [boltFileOf("core-other")]: BROKEN,
      [verifyStatePath("core-other")]: verifyStateJson(
        "core-other",
        "triaging",
      ),
    });
    commitAll(env.topicDir, "docs(core): record a broken bolt record");
    const before = shapeOf(env);
    const run = await runGitCli(
      env.topicDir,
      ["integrate", "--intent", INTENT_ID, "--bolt", OTHER_BOLT],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(boltFileOf("core-other"));
    expect(shapeOf(env)).toEqual(before);
  });
});
