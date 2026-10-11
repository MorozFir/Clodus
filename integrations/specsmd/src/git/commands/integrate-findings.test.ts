// EN: Repro tests of the findings of fix round 1 for story integrate-work-branch (AC-1, EC-9): stage integration in
// EN: the layout that topic start leaves, and the provider that removes a stage worktree.
// RU: Репро-тесты находок раунда исправлений 1 истории integrate-work-branch (AC-1, EC-9): интеграция стадии в
// RU: раскладке, которую оставляет topic start, и провайдер, удаляющий worktree стадии.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INCEPTION_BRANCH,
  INTENT_ID,
  OPERATIONS_BRANCH,
  REQUIREMENTS_PATH,
  TOPIC,
  commitAll,
  gitBlockOf,
  headOf,
  makeWorkEnv,
  parseSingleJson,
  requirementsMd,
  runGitCli,
  type WorkEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

// EN: The state that topic start leaves: the topic branch has no intent directory, the git block with the topic
// EN: data exists only in the inception worktree, whose branch starts from the topic tip.
// RU: Состояние после topic start: в ветке topic нет каталога интента, блок git с данными topic есть только в
// RU: worktree inception, ветка которого начинается от вершины topic.
function topicStartLayout(env: WorkEnv): string {
  gitSync(env.topicDir, "rm", "-q", REQUIREMENTS_PATH);
  const topicTip = commitAll(env.topicDir, "topic without the intent record");
  gitSync(env.inceptionDir, "reset", "-q", "--hard", topicTip);
  writeFiles(env.inceptionDir, {
    [REQUIREMENTS_PATH]: requirementsMd({
      topic_branch: TOPIC,
      base_branch: "dev",
      topic_worktree: env.topicDir,
      inception_branch: INCEPTION_BRANCH,
      inception_worktree: env.inceptionDir,
      inception_provider: "git",
      provider: "git",
    }),
    [`memory-bank/intents/${INTENT_ID}/stories/s1.md`]: "# Story 1\n",
  });
  commitAll(env.inceptionDir, "inception work");
  return topicTip;
}

function integrateInception(env: WorkEnv, cwd: string) {
  return runGitCli(
    cwd,
    ["integrate", "--intent", INTENT_ID, "--stage", "inception", "--json"],
    {},
    env.deps,
  );
}

describe("integrate of the inception stage after topic start", () => {
  it("integrate-work-branch AC-1 f-1d7d009602e0 the inception stage is integrated from the topic worktree when the git block exists only in the inception worktree", async () => {
    const env = makeWorkEnv();
    const topicTip = topicStartLayout(env);
    const result = await integrateInception(env, env.topicDir);
    expect(result.code, result.err).toBe(0);
    const json = parseSingleJson(result.out)["result"] as Record<
      string,
      unknown
    >;
    expect(json["branch"]).toBe(INCEPTION_BRANCH);
    const merge = String(json["merge_commit"]);
    expect(gitSync(env.topicDir, "rev-parse", `${merge}^1`)).toBe(topicTip);
    expect(
      gitBlockOf(join(env.topicDir, REQUIREMENTS_PATH))[
        "inception_integrated_commit"
      ],
    ).toBe(merge);
    expect(existsSync(env.inceptionDir)).toBe(false);
  });

  it("integrate-work-branch EC-9 f-b3b5d0e3b82b the inception stage record is written to the topic when only the inception worktree holds requirements.md", async () => {
    const env = makeWorkEnv();
    topicStartLayout(env);
    const result = await integrateInception(env, env.topicDir);
    expect(result.code, result.err).toBe(0);
    const json = parseSingleJson(result.out)["result"] as Record<
      string,
      unknown
    >;
    expect(json["target"]).toEqual({ kind: "stage", id: "inception" });
    expect(
      gitBlockOf(join(env.topicDir, REQUIREMENTS_PATH))[
        "inception_integrated_commit"
      ],
    ).toMatch(/^[0-9a-f]{40}$/);
    expect(headOf(env.topicDir)).toBe(String(json["record_commit"]));
  });
});

describe("integrate of the operations stage with its own provider", () => {
  it("integrate-work-branch AC-1 f-767af015f5c8 an operations worktree recorded with provider git is removed by git although the topic provider is orca", async () => {
    const env = makeWorkEnv({ provider: "orca", configProvider: "orca" });
    const dir = join(env.root, `feature-demo--operations--${INTENT_ID}`);
    gitSync(
      env.repo,
      "worktree",
      "add",
      "-q",
      "-b",
      OPERATIONS_BRANCH,
      dir,
      TOPIC,
    );
    writeFiles(dir, {
      [REQUIREMENTS_PATH]: requirementsMd({
        topic_branch: TOPIC,
        base_branch: "dev",
        topic_worktree: env.topicDir,
        inception_branch: INCEPTION_BRANCH,
        operations_branch: OPERATIONS_BRANCH,
        operations_worktree: dir,
        operations_provider: "git",
        provider: "orca",
      }),
      [`memory-bank/intents/${INTENT_ID}/operations-log.md`]: "# Operations\n",
    });
    commitAll(dir, "operations work");
    const result = await runGitCli(
      env.topicDir,
      ["integrate", "--intent", INTENT_ID, "--stage", "operations"],
      {},
      env.deps,
    );
    expect(result.code, result.err).toBe(0);
    expect(env.orca.removed).toEqual([]);
    expect(existsSync(dir)).toBe(false);
  });
});
