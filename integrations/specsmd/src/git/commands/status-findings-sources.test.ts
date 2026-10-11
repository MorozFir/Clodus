// EN: Repro test of the finding of fix round 2 for story status-worktree-sources (AC-1): status from the topic
// EN: worktree in the layout that topic start leaves, where the intent directory exists only in the inception worktree.
// RU: Репро-тест находки раунда исправлений 2 истории status-worktree-sources (AC-1): status из worktree topic в
// RU: раскладке после topic start, где каталог интента есть только в worktree inception.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INCEPTION_BRANCH,
  INTENT_ID,
  REQUIREMENTS_PATH,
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
    gitSync(env.topicDir, "rm", "-r", "-q", `memory-bank/intents/${INTENT_ID}`);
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

describe("status of an intent recorded only uncommitted in the inception worktree", () => {
  it("status-worktree-sources AC-1 an intent recorded only uncommitted in the inception worktree is found from the topic worktree", async () => {
    // EN: No branch tip holds requirements.md, so only the lookup of the worktree directories can find the intent.
    // RU: Ни одна вершина ветки не содержит requirements.md, поэтому интент находит только просмотр каталогов worktree.
    const env = makeWorkEnv({ block: "uncommitted" });
    const record = readFileSync(
      join(env.inceptionDir, REQUIREMENTS_PATH),
      "utf8",
    );
    for (const dir of [env.topicDir, env.inceptionDir, env.workDir]) {
      gitSync(dir, "rm", "-r", "-q", `memory-bank/intents/${INTENT_ID}`);
      commitAll(dir, "no intent record on any branch");
    }
    writeFiles(env.inceptionDir, { [REQUIREMENTS_PATH]: record });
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
      }[];
    };
    expect(result.intents[0]?.inception).toMatchObject({
      branch: INCEPTION_BRANCH,
      worktree: env.inceptionDir,
    });
  });
});
