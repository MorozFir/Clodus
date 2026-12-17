// EN: Repro test of f-0e13eb3f24f7 (deferred-findings-git-cli AC-2), updated for single-merge-integration: a local-merge
// EN: `integrate` under a commit.types list without `docs` and `merge` exits 0 and writes only the generated merge commit,
// EN: no record commit.
// RU: Репро-тест f-0e13eb3f24f7 (deferred-findings-git-cli AC-2), обновленный для single-merge-integration: `integrate`
// RU: в режиме local-merge при списке commit.types без `docs` и `merge` завершается с кодом 0 и пишет только
// RU: сгенерированный merge-коммит, без коммита записи.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INTENT_ID,
  commitMessage,
  headOf,
  makeWorkEnv,
  parseSingleJson,
  parentsOf,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

describe("integrate under a commit.types list without docs", () => {
  it("deferred-findings-git-cli#AC-2 f-0e13eb3f24f7 local-merge integrate exits 0 and the generated merge commit is the topic HEAD", async () => {
    const env = makeWorkEnv({
      configExtra: ["commit:", "  types: [feat, fix]"],
    });
    const run = await runGitCli(
      env.topicDir,
      ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID, "--json"],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(0);
    const result = parseSingleJson(run.out)["result"] as Record<
      string,
      unknown
    >;
    const merge = String(result["merge_commit"]);
    expect(headOf(env.topicDir)).toBe(merge);
    expect(parentsOf(env.topicDir, merge)).toEqual([env.preMerge, env.workTip]);
    expect(commitMessage(env.topicDir).split("\n")[0]).toBe(
      `merge(${INTENT_ID}): integrate bolt ${BOLT_ID}`,
    );
  });
});
