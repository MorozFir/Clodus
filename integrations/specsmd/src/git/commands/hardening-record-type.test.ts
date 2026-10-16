// EN: Repro test of f-0e13eb3f24f7 (deferred-findings-git-cli AC-2): the generated record subject of a local-merge
// EN: `integrate` is exempt from the commit.types rule, like the generated merge subject.
// RU: Репро-тест f-0e13eb3f24f7 (deferred-findings-git-cli AC-2): сгенерированный заголовок записи `integrate` в режиме
// RU: local-merge освобожден от правила commit.types, как и сгенерированный заголовок merge.
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  BOLT_PATH,
  INTENT_ID,
  commitMessage,
  gitBlockOf,
  headOf,
  makeWorkEnv,
  parseSingleJson,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

describe("record commit of integrate under a commit.types list without docs", () => {
  it("deferred-findings-git-cli#AC-2 f-0e13eb3f24f7 local-merge integrate exits 0 and keeps the merge and the generated record commit", async () => {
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
    expect(headOf(env.topicDir)).not.toBe(merge);
    expect(commitMessage(env.topicDir).split("\n")[0]).toMatch(
      /^docs\(.+\): record integration of bolt /,
    );
    expect(gitBlockOf(join(env.topicDir, BOLT_PATH))["integrated_commit"]).toBe(
      merge,
    );
  });
});
