// EN: Tests of story integration-state-from-git (EC-5) for finding f-ab9721a5bb38: when the history walk of the topic
// EN: branch fails (a commit object is missing), `bolt start` with a required bolt and `intent finish` exit 3 and change
// EN: nothing, and `status` reports the bolt as `unknown` with the failure of git in its warning. Real temporary git.
// RU: Тесты истории integration-state-from-git (EC-5) для замечания f-ab9721a5bb38: при сбое обхода истории ветки topic
// RU: (нет объекта коммита) `bolt start` с требуемым болтом и `intent finish` завершаются с кодом 3 и ничего не меняют,
// RU: а `status` сообщает болт как `unknown` со сбоем git в предупреждении. Настоящие временные репозитории.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  OTHER_BOLT,
  PLANNED_BOLT,
  boltFileOf,
  boltTrailers,
  commitAll,
  completeIsolatedBolt,
  completeTopic,
  dropCommitObject,
  headsAndWorktrees,
  makeDeliveryEnv,
  makeTopicEnv,
  parseSingleJson,
  plannedBoltMd,
  runGitCli,
  trailerMerge,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

describe("a history walk of the topic branch that fails", () => {
  it("integration-state-from-git#EC-5 f-ab9721a5bb38 bolt start of a bolt with a required bolt exits 3 naming the failed history walk and creates nothing", async () => {
    const env = makeTopicEnv({
      files: {
        [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT, {
          requires: [OTHER_BOLT],
        }),
      },
    });
    writeFiles(env.topicDir, { "src/middle.ts": "export const m = 1;\n" });
    const middle = commitAll(env.topicDir, "feat(core): middle");
    writeFiles(env.topicDir, { "src/done.ts": "export const done = 1;\n" });
    gitSync(env.topicDir, "add", "-A");
    gitSync(
      env.topicDir,
      "commit",
      "-q",
      "-m",
      `docs(core): complete bolt ${OTHER_BOLT}`,
      "-m",
      boltTrailers(OTHER_BOLT),
    );
    dropCommitObject(env.repo, middle);
    const before = headsAndWorktrees(env.repo);
    const run = await runGitCli(
      env.topicDir,
      ["bolt", "start", PLANNED_BOLT, "--isolated"],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/history/i);
    expect(headsAndWorktrees(env.repo)).toEqual(before);
  });

  it("integration-state-from-git#EC-5 f-ab9721a5bb38 intent finish exits 3 when the history walk of the topic branch fails", async () => {
    const env = makeDeliveryEnv();
    const integrated = completeTopic(env);
    dropCommitObject(env.repo, integrated);
    const run = await runGitCli(
      env.topicDir,
      ["intent", "finish", INTENT_ID, "--no-fetch", "--json"],
      {},
      env.deps,
    );
    expect(run.code, `${run.out}\n${run.err}`).toBe(3);
    expect(`${run.out}\n${run.err}`).toMatch(/history/i);
  });

  it("integration-state-from-git#EC-5 f-ab9721a5bb38 status reports the bolt as unknown with a warning that names the bolt and the failure of the walk", async () => {
    const MERGED = "core-merged-1a2b3c4d";
    const env = makeTopicEnv({
      files: { [boltFileOf(MERGED)]: plannedBoltMd(MERGED) },
    });
    const bolt = await completeIsolatedBolt(env, MERGED, { keepLog: false });
    trailerMerge(env.topicDir, bolt.branch, MERGED);
    gitSync(env.repo, "worktree", "remove", "--force", bolt.dir);
    gitSync(env.repo, "branch", "-D", bolt.branch);
    dropCommitObject(env.repo, env.tip);
    const run = await runGitCli(
      env.topicDir,
      ["status", "--intent", INTENT_ID, "--json"],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(0);
    const result = (parseSingleJson(run.out)["result"] ?? {}) as {
      intents?: { bolts: { bolt: string; state: string }[] }[];
      warnings?: string[];
    };
    const entry = result.intents?.[0]?.bolts.find(
      (item) => item.bolt === MERGED,
    );
    expect(entry?.state).toBe("unknown");
    const warning = (result.warnings ?? []).find((text) =>
      text.includes(MERGED),
    );
    expect(warning).toBeDefined();
    expect(warning).toContain(env.tip);
  });
});
