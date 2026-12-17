// EN: Tests of story configurable-target-branch (AC-5, AC-6, EC-4): `aidlc-git pr prepare` and `aidlc-git intent finish`
// EN: take the range and the MR/PR target from `git.target_branch` of the intent, with the project `target_branch` as
// EN: the fallback. Temporary repositories with a bare local remote; the remote base `origin/dev` is deleted where a test
// EN: proves that it is not read.
// RU: Тесты истории configurable-target-branch (AC-5, AC-6, EC-4): `aidlc-git pr prepare` и `aidlc-git intent finish`
// RU: берут диапазон и цель MR/PR из `git.target_branch` интента, а при его отсутствии из `target_branch` проекта.
// RU: Временные репозитории с локальным bare-remote; удаленная база `origin/dev` удаляется там, где тест доказывает,
// RU: что она не читается.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  MERGE_REQUEST_PATH,
  REQUIREMENTS_PATH,
  STATE_V2,
  TOPIC,
  advanceRemote,
  completeTopic,
  makeDeliveryEnv,
  requirementsMd,
  runGitCli,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const OTHER = "feature/other";

// EN: Publishes `feature/other` as `origin/dev` plus one commit, moves the topic branch onto it and records the intent
// EN: block with `block`; returns the tip of `origin/feature/other`.
// RU: Публикует `feature/other` как `origin/dev` плюс один коммит, переносит на нее ветку topic и записывает блок
// RU: интента `block`; возвращает вершину `origin/feature/other`.
function onOtherTarget(
  env: DeliveryEnv,
  block: Record<string, string | null>,
): string {
  gitSync(env.repo, "push", "-q", "origin", `origin/dev:refs/heads/${OTHER}`);
  const tip = advanceRemote(env.bare, OTHER, { "other.txt": "other\n" });
  gitSync(env.repo, "fetch", "-q", "origin");
  gitSync(env.topicDir, "reset", "-q", "--hard", `origin/${OTHER}`);
  writeAndCommit(
    env.topicDir,
    { [REQUIREMENTS_PATH]: requirementsMd(block) },
    "record the intent",
  );
  return tip;
}

function prPrepare(env: DeliveryEnv): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["pr", "prepare", "--intent", INTENT_ID, "--no-fetch"],
    {},
    env.deps,
  );
}

function intentFinish(env: DeliveryEnv): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["intent", "finish", INTENT_ID, "--no-fetch"],
    {},
    env.deps,
  );
}

// EN: Target, title and body of the MR/PR file of the intent.
// RU: Цель, заголовок и тело файла MR/PR интента.
function mergeRequestOf(env: DeliveryEnv): {
  target: unknown;
  title: unknown;
  body: string;
} {
  const document = FrontmatterDocument.parse(
    readFileSync(join(env.topicDir, MERGE_REQUEST_PATH)),
  );
  return {
    target: document.get("target"),
    title: document.get("title"),
    body: document.body.toString("utf8"),
  };
}

describe("the target branch of the intent decides the range and the MR/PR target", () => {
  it.each([
    { label: "pr prepare", run: prPrepare },
    { label: "intent finish", run: intentFinish },
  ])(
    "configurable-target-branch#AC-5 $label uses origin/feature/other..HEAD, names feature/other as the target and does not read origin/dev",
    async ({ run }) => {
      const env = makeDeliveryEnv({ configExtra: ["target_branch: dev"] });
      onOtherTarget(env, {
        schema: STATE_V2,
        topic_branch: TOPIC,
        target_branch: OTHER,
        topic_worktree: env.topicDir,
      });
      completeTopic(env);
      gitSync(env.repo, "update-ref", "-d", "refs/remotes/origin/dev");
      const result = await run(env);
      expect(result.code, result.err).toBe(0);
      const file = mergeRequestOf(env);
      expect(file.target).toBe(OTHER);
      expect(String(file.title)).toContain(`into ${OTHER}`);
      expect(file.body).toContain("  A src/feature.ts");
      expect(file.body).toContain(`  M ${REQUIREMENTS_PATH}`);
      expect(file.body).not.toContain("other.txt");
    },
  );

  it.each([
    { label: "pr prepare", run: prPrepare },
    { label: "intent finish", run: intentFinish },
  ])(
    "configurable-target-branch#AC-6 $label of an intent without target_branch uses the project target_branch",
    async ({ run }) => {
      const env = makeDeliveryEnv({ configExtra: ["target_branch: main"] });
      writeAndCommit(
        env.topicDir,
        {
          [REQUIREMENTS_PATH]: requirementsMd({
            schema: STATE_V2,
            topic_branch: TOPIC,
            topic_worktree: env.topicDir,
          }),
        },
        "record the intent without a target",
      );
      completeTopic(env);
      gitSync(env.repo, "update-ref", "-d", "refs/remotes/origin/dev");
      const result = await run(env);
      expect(result.code, result.err).toBe(0);
      const file = mergeRequestOf(env);
      expect(file.target).toBe("main");
      expect(String(file.title)).toContain("into main");
      expect(file.body).toContain("  A src/feature.ts");
    },
  );

  it.each([
    { label: "pr prepare", run: prPrepare },
    { label: "intent finish", run: intentFinish },
  ])(
    "configurable-target-branch#EC-4 $label exits 3 naming origin/<target> when the target branch was deleted after the start",
    async ({ run }) => {
      const env = makeDeliveryEnv();
      onOtherTarget(env, {
        schema: STATE_V2,
        topic_branch: TOPIC,
        target_branch: OTHER,
        topic_worktree: env.topicDir,
      });
      completeTopic(env);
      gitSync(env.repo, "update-ref", "-d", `refs/remotes/origin/${OTHER}`);
      const result = await run(env);
      expect(result.code, result.err).toBe(3);
      expect(result.err).toContain(`origin/${OTHER}`);
      expect(existsSync(join(env.topicDir, MERGE_REQUEST_PATH))).toBe(false);
    },
  );
});
