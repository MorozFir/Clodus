// EN: Tests of the recovery paths of `aidlc-git integrate` (integrate-work-branch AC-5, EC-5, EC-7): a merge that git
// EN: refuses, a branch that is not contained after the merge and the rerun of an interrupted run. The record commit
// EN: after the merge no longer exists (single-merge-integration), so its failure paths are gone. Failures are provoked
// EN: with git hooks.
// RU: Тесты путей восстановления `aidlc-git integrate` (integrate-work-branch AC-5, EC-5, EC-7): слияние, которое git
// RU: отклоняет, ветка, не содержащаяся после слияния, и повторный запуск прерванного запуска. Коммита записи после
// RU: слияния больше нет (single-merge-integration), поэтому пути его сбоя исчезли. Сбои вызываются хуками git.
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INTENT_ID,
  WORK_BRANCH,
  hasBranch,
  headOf,
  installHook,
  makeWorkEnv,
  parseSingleJson,
  porcelain,
  runGitCli,
  worktreeOf,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

function runIntegrate(env: WorkEnv, cwd: string): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID, "--json"],
    {},
    env.deps,
  );
}

function isIntact(env: WorkEnv): boolean {
  return (
    existsSync(env.workDir) &&
    worktreeOf(env.repo, WORK_BRANCH) === env.workDir &&
    hasBranch(env.repo, WORK_BRANCH)
  );
}

function hasMergeHead(dir: string): boolean {
  try {
    gitSync(dir, "rev-parse", "-q", "--verify", "MERGE_HEAD");
    return true;
  } catch {
    return false;
  }
}

describe("a merge that git refuses", () => {
  it("integrate-work-branch EC-5 a hook that refuses the message aborts the started merge, leaves the topic worktree clean on the pre-merge commit and exits 3 with the git output", async () => {
    const env = makeWorkEnv();
    installHook(
      env.repo,
      "commit-msg",
      'echo "hook refuses the message" >&2\nexit 1',
    );
    const result = await runIntegrate(env, env.topicDir);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("hook refuses the message");
    expect(headOf(env.topicDir)).toBe(env.preMerge);
    expect(porcelain(env.topicDir)).toBe("");
    expect(hasMergeHead(env.topicDir)).toBe(false);
    expect(headOf(env.workDir)).toBe(env.workTip);
    expect(isIntact(env)).toBe(true);
  });
});

describe("a branch that is not contained after the merge", () => {
  it("integrate-work-branch AC-5 a branch that the topic does not contain after the merge is not removed and the run exits 1", async () => {
    const env = makeWorkEnv();
    installHook(env.repo, "post-merge", "git reset -q --hard HEAD^1");
    const result = await runIntegrate(env, env.topicDir);
    expect(result.code, result.err).toBe(1);
    expect(result.err).toMatch(/ancestor|contained/i);
    expect(result.err).toContain(WORK_BRANCH);
    expect(headOf(env.workDir)).toBe(env.workTip);
    expect(isIntact(env)).toBe(true);
    expect(env.orca.removed).toEqual([]);
  });
});

describe("the rerun of an interrupted run", () => {
  // EN: The state of an interrupted run: the integration merge is in the topic branch, the work branch and its
  // EN: worktree were not removed yet. It is rebuilt from a finished run by re-creating the branch at its old tip.
  // RU: Состояние прерванного запуска: слияние интеграции есть в ветке topic, рабочая ветка и ее worktree еще не удалены.
  // RU: Оно восстанавливается из завершенного запуска созданием ветки заново на старой вершине.
  async function interrupted(): Promise<{ env: WorkEnv; head: string }> {
    const env = makeWorkEnv();
    const first = await runIntegrate(env, env.topicDir);
    expect(first.code, first.err).toBe(0);
    const head = headOf(env.topicDir);
    gitSync(env.repo, "branch", WORK_BRANCH, env.workTip);
    gitSync(env.repo, "worktree", "add", "-q", env.workDir, WORK_BRANCH);
    return { env, head };
  }

  it("integrate-work-branch EC-7 an integration merge with the trailer that the topic contains and a work branch that is still present give only the removal and the deletion and exit 0", async () => {
    const { env, head } = await interrupted();
    const result = await runIntegrate(env, env.topicDir);
    expect(result.code, result.err).toBe(0);
    expect(headOf(env.topicDir)).toBe(head);
    expect(porcelain(env.topicDir)).toBe("");
    expect(existsSync(env.workDir)).toBe(false);
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(false);
    expect(worktreeOf(env.repo, WORK_BRANCH)).toBeUndefined();
    expect(parseSingleJson(result.out)).toMatchObject({ ok: true });
  });

  it("integrate-work-branch EC-7 an integration merge with the trailer and a work branch that is gone exit 0 as already integrated and change nothing", async () => {
    const { env, head } = await interrupted();
    const second = await runIntegrate(env, env.topicDir);
    expect(second.code, second.err).toBe(0);
    const third = await runIntegrate(env, env.topicDir);
    expect(third.code, third.err).toBe(0);
    expect(third.out + third.err).toMatch(/already (integrated|merged)/);
    expect(headOf(env.topicDir)).toBe(head);
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(false);
  });
});
