// EN: Repro test of the finding of fix round 2 for story status-worktree-sources (AC-1): status from the topic
// EN: worktree in the layout that topic start leaves, where the intent directory exists only in the inception worktree.
// RU: Репро-тест находки раунда исправлений 2 истории status-worktree-sources (AC-1): status из worktree topic в
// RU: раскладке после topic start, где каталог интента есть только в worktree inception.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INCEPTION_BRANCH,
  INTENT_ID,
  WORK_BRANCH,
  commitAll,
  makeWorkEnv,
  parseSingleJson,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

describe("status of an intent absent from the current tree", () => {
  it("status-worktree-sources AC-1 f-8cf8aa0f22cb status from the topic worktree lists the inception work branch when the intent directory exists only in the inception worktree", async () => {
    const env = makeWorkEnv({ block: "uncommitted" });
    gitSync(
      env.topicDir,
      "rm",
      "-r",
      "-q",
      `memory-bank/intents/${INTENT_ID}`,
    );
    commitAll(env.topicDir, "topic without the intent directory");
    const run = await runGitCli(env.topicDir, [
      "status",
      "--intent",
      INTENT_ID,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const result = parseSingleJson(run.out)["result"] as {
      intents: {
        inception: { branch: string; worktree: string | null } | null;
        bolts: { bolt: string; branch: string; worktree: string | null }[];
      }[];
    };
    const intent = result.intents[0];
    expect(intent?.inception).toMatchObject({
      branch: INCEPTION_BRANCH,
      worktree: env.inceptionDir,
    });
    expect(intent?.bolts).toContainEqual(
      expect.objectContaining({
        bolt: BOLT_ID,
        branch: WORK_BRANCH,
        worktree: env.workDir,
      }),
    );
  });
});
