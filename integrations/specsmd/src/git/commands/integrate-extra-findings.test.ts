// EN: Repro tests of the extra fix round for story integrate-work-branch and render-message-templates: a work branch
// EN: that equals the topic or a protected branch (AC-1), forbidden patterns in the MR/PR sections (AC-5) and a rerun
// EN: over an integrated_commit that is not committed on the topic (EC-7).
// RU: Репро-тесты дополнительного раунда исправлений историй integrate-work-branch и render-message-templates: рабочая
// RU: ветка, совпадающая с topic или защищенной веткой (AC-1), запрещенные шаблоны в разделах MR/PR (AC-5) и повторный
// RU: запуск при integrated_commit, не закоммиченном в topic (EC-7).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  BOLT_PATH,
  INTENT_ID,
  REQUIREMENTS_PATH,
  TOPIC,
  WORK_BRANCH,
  boltMd,
  commitAll,
  hasBranch,
  headOf,
  makeWorkEnv,
  parseSingleJson,
  porcelain,
  requirementsMd,
  runGitCli,
  worktreeOf,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";
import { CO_AUTHORED, GENERATED } from "../test-helpers.js";

afterEach(cleanupTempDirs);

function integrateStage(env: WorkEnv, cwd: string): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["integrate", "--intent", INTENT_ID, "--stage", "inception", "--json"],
    {},
    env.deps,
  );
}

function integrateBolt(
  env: WorkEnv,
  cwd: string,
  extra: readonly string[] = [],
): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID, "--json", ...extra],
    {},
    env.deps,
  );
}

// EN: requirements.md of the work worktree that names `branch` as the inception branch, committed there.
// RU: requirements.md рабочего worktree, где `branch` назван веткой inception; закоммичен в этом worktree.
function nameInceptionBranch(env: WorkEnv, dir: string, branch: string): void {
  writeFiles(dir, {
    [REQUIREMENTS_PATH]: requirementsMd({
      topic_branch: TOPIC,
      base_branch: "dev",
      topic_worktree: env.topicDir,
      inception_branch: branch,
      inception_worktree: env.inceptionDir,
      operations_branch: null,
      provider: "git",
    }),
  });
  commitAll(dir, "name the inception branch");
}

describe("integrate refuses a work branch that is the topic or a protected branch", () => {
  it("integrate-work-branch AC-1 f-acd95368de47 a recorded inception branch equal to the topic branch is refused with exit 3 and the topic branch and worktree are kept", async () => {
    const env = makeWorkEnv();
    const first = await integrateStage(env, env.topicDir);
    expect(first.code, first.err).toBe(0);
    const tip = headOf(env.topicDir);
    nameInceptionBranch(env, env.workDir, TOPIC);
    const result = await integrateStage(env, env.workDir);
    expect(result.code, result.err).toBe(3);
    expect(hasBranch(env.repo, TOPIC)).toBe(true);
    expect(existsSync(env.topicDir)).toBe(true);
    expect(worktreeOf(env.repo, TOPIC)).toBe(env.topicDir);
    expect(headOf(env.topicDir)).toBe(tip);
  });

  it("integrate-work-branch AC-1 f-acd95368de47 a recorded inception branch equal to a protected branch is refused with exit 3 and the protected branch and its worktree are kept", async () => {
    const env = makeWorkEnv();
    const first = await integrateStage(env, env.topicDir);
    expect(first.code, first.err).toBe(0);
    const protectedDir = join(env.root, "dev-checkout");
    gitSync(
      env.repo,
      "worktree",
      "add",
      "-q",
      "-b",
      "dev",
      protectedDir,
      "origin/dev",
    );
    nameInceptionBranch(env, env.workDir, "dev");
    const result = await integrateStage(env, env.workDir);
    expect(result.code, result.err).toBe(3);
    expect(hasBranch(env.repo, "dev")).toBe(true);
    expect(existsSync(protectedDir)).toBe(true);
    expect(worktreeOf(env.repo, "dev")).toBe(protectedDir);
  });

  it("integrate-work-branch AC-1 f-acd95368de47 a bolt.md git.branch equal to the topic branch is refused with exit 3 and the topic branch and worktree are kept", async () => {
    const env = makeWorkEnv();
    const first = await integrateBolt(env, env.topicDir);
    expect(first.code, first.err).toBe(0);
    const tip = headOf(env.topicDir);
    writeFiles(env.inceptionDir, {
      [BOLT_PATH]: boltMd({
        provider: "git",
        branch: TOPIC,
        worktree: env.topicDir,
        integrated_commit: null,
      }),
    });
    commitAll(env.inceptionDir, "name the topic as the bolt branch");
    const result = await integrateBolt(env, env.inceptionDir);
    expect(result.code, result.err).toBe(3);
    expect(hasBranch(env.repo, TOPIC)).toBe(true);
    expect(existsSync(env.topicDir)).toBe(true);
    expect(worktreeOf(env.repo, TOPIC)).toBe(env.topicDir);
    expect(headOf(env.topicDir)).toBe(tip);
  });
});

describe("integrate in pr mode checks the MR/PR sections against the forbidden patterns", () => {
  async function expectRefused(option: string, text: string): Promise<void> {
    const env = makeWorkEnv({ configExtra: ["bolt_integration: pr"] });
    const result = await integrateBolt(env, env.topicDir, [option, text]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toMatch(/forbidden/i);
    expect(result.out).not.toContain(text);
    expect(headOf(env.topicDir)).toBe(env.preMerge);
  }

  it("render-message-templates AC-5 f-39bbec72936b a --verification text matching Generated-with is refused with exit 3 and nothing is returned as title or body", async () => {
    await expectRefused("--verification", GENERATED + " with a tool");
  });

  it("render-message-templates AC-5 f-39bbec72936b a --breaking text matching Generated-by is refused with exit 3 and nothing is returned as title or body", async () => {
    await expectRefused("--breaking", GENERATED + " by a tool");
  });

  it("render-message-templates AC-5 f-39bbec72936b a --verification text matching co-author is refused with exit 3 and nothing is returned as title or body", async () => {
    await expectRefused("--verification", CO_AUTHORED + ": Someone");
  });
});

describe("rerun over an integrated_commit that is not committed on the topic", () => {
  // EN: The state of a run killed after the record was written and before the record commit: the merge is the topic
  // EN: tip, bolt.md and the log carry the record as uncommitted changes, the work branch and worktree are present.
  // RU: Состояние запуска, прерванного после записи и до коммита записи: слияние - вершина topic, bolt.md и журнал
  // RU: содержат запись как незакоммиченные изменения, рабочая ветка и worktree на месте.
  async function killedBeforeRecordCommit(): Promise<{
    env: WorkEnv;
    merge: string;
  }> {
    const env = makeWorkEnv();
    const first = await integrateBolt(env, env.topicDir);
    expect(first.code, first.err).toBe(0);
    const merge = gitSync(env.topicDir, "rev-parse", "HEAD~1");
    gitSync(env.topicDir, "reset", "-q", "--mixed", merge);
    gitSync(env.repo, "branch", WORK_BRANCH, env.workTip);
    gitSync(env.repo, "worktree", "add", "-q", env.workDir, WORK_BRANCH);
    expect(porcelain(env.topicDir)).not.toBe("");
    return { env, merge };
  }

  it("integrate-work-branch EC-7 f-3874bba9822b the rerun does not remove the work branch while the record is only a working-tree change of the topic", async () => {
    const { env, merge } = await killedBeforeRecordCommit();
    await integrateBolt(env, env.topicDir);
    const recordCommitted =
      porcelain(env.topicDir) === "" &&
      gitSync(env.topicDir, "show", `HEAD:${BOLT_PATH}`).includes(merge);
    const removed =
      !existsSync(env.workDir) && !hasBranch(env.repo, WORK_BRANCH);
    expect(recordCommitted || !removed).toBe(true);
  });

  it("integrate-work-branch EC-7 f-3874bba9822b the rerun does not report success with record_commit null while the topic tip lacks the record", async () => {
    const { env, merge } = await killedBeforeRecordCommit();
    const result = await integrateBolt(env, env.topicDir);
    const tipHasRecord = gitSync(
      env.topicDir,
      "show",
      `HEAD:${BOLT_PATH}`,
    ).includes(merge);
    if (result.code === 0) {
      const json = parseSingleJson(result.out)["result"] as Record<
        string,
        unknown
      >;
      expect(json["record_commit"] !== null || tipHasRecord).toBe(true);
    }
    expect(result.code === 0 ? tipHasRecord : result.code === 3).toBe(true);
  });
});
