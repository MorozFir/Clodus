// EN: Tests of follow-up-integrate-guard AC-1 (f-47e8296872f5, f-dd1e650bf393): `integrate` refuses a recorded work branch
// EN: that is not a work branch of this target. The foreign branches exist with worktrees and a committed change, so a run
// EN: that does not refuse would merge and remove them.
// RU: Тесты follow-up-integrate-guard AC-1 (f-47e8296872f5, f-dd1e650bf393): `integrate` отклоняет записанную рабочую
// RU: ветку, которая не является рабочей веткой этой цели. Чужие ветки существуют с worktree и закоммитенным изменением,
// RU: поэтому запуск без отказа слил бы и удалил бы их.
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
  INCEPTION_BRANCH,
  INTENT_ID,
  REQUIREMENTS_PATH,
  TOPIC,
  WORK_BRANCH,
  boltMd,
  commitAll,
  hasBranch,
  headOf,
  makeWorkEnv,
  porcelain,
  requirementsMd,
  runGitCli,
  worktreeOf,
  writeAndCommit,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

// EN: A branch with a worktree below the worktree root and one committed file, started from the topic branch.
// RU: Ветка с worktree в корне worktree и одним закоммиченным файлом, начатая от ветки topic.
function addForeign(env: WorkEnv, branch: string): string {
  const dir = join(env.root, branch.replaceAll("/", "-"));
  gitSync(env.repo, "worktree", "add", "-q", "-b", branch, dir, TOPIC);
  writeAndCommit(dir, { "foreign.txt": `${branch}\n` }, "foreign work");
  return dir;
}

// EN: The bolt record of the inception worktree names `branch` as the branch of the bolt, committed there.
// RU: Запись болта в worktree inception называет `branch` веткой болта; закоммичена там.
function recordBoltBranch(env: WorkEnv, branch: string): void {
  writeFiles(env.inceptionDir, {
    [BOLT_PATH]: boltMd({
      provider: "git",
      branch,
      worktree: join(env.root, branch.replaceAll("/", "-")),
      base_commit: env.base,
      integrated_commit: null,
    }),
  });
  commitAll(env.inceptionDir, "record the bolt branch");
}

// EN: The requirements of the bolt worktree name `branch` as the inception branch, committed there.
// RU: Требования в worktree болта называют `branch` веткой inception; закоммичены там.
function recordInceptionBranch(env: WorkEnv, branch: string): void {
  writeFiles(env.workDir, {
    [REQUIREMENTS_PATH]: requirementsMd({
      topic_branch: TOPIC,
      base_branch: "dev",
      topic_worktree: env.topicDir,
      inception_branch: branch,
      inception_worktree: join(env.root, branch.replaceAll("/", "-")),
      operations_branch: null,
      provider: "git",
    }),
  });
  commitAll(env.workDir, "record the inception branch");
}

function integrateBolt(env: WorkEnv, cwd: string): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID, "--json"],
    {},
    env.deps,
  );
}

function integrateStage(env: WorkEnv, cwd: string): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["integrate", "--intent", INTENT_ID, "--stage", "inception", "--json"],
    {},
    env.deps,
  );
}

// EN: A refused integration: exit 3 naming the recorded and the expected branch, nothing merged or removed.
// RU: Отклоненная интеграция: код 3 с названием записанной и ожидаемой ветки, ничего не слито и не удалено.
function expectGuarded(
  env: WorkEnv,
  run: CliRun,
  recorded: string,
  expected: string,
  foreignDir: string,
): void {
  expect(run.code, run.err).toBe(3);
  expect(run.err).toContain(recorded);
  expect(run.err).toContain(expected);
  expect(headOf(env.topicDir)).toBe(env.preMerge);
  expect(porcelain(env.topicDir)).toBe("");
  expect(hasBranch(env.repo, recorded)).toBe(true);
  expect(existsSync(foreignDir)).toBe(true);
  expect(worktreeOf(env.repo, recorded)).toBe(foreignDir);
  expect(hasBranch(env.repo, expected)).toBe(true);
  expect(env.orca.removed).toEqual([]);
}

describe("integrate of a bolt refuses a recorded branch that is not the work branch of the bolt", () => {
  it.each([
    {
      label: "the work branch of another topic",
      branch: `feature/other--construction--core-work--${INTENT_ID}`,
    },
    { label: "a release branch", branch: "release/1.2.0" },
    { label: "a hotfix branch", branch: "hotfix/login-fix" },
    {
      label: "a work branch of another stage",
      branch: `${TOPIC}--operations--${INTENT_ID}`,
    },
    {
      label: "a work branch of another bolt",
      branch: `${TOPIC}--construction--other-work--${INTENT_ID}`,
    },
    {
      label: "a work branch of another intent",
      branch: `${TOPIC}--construction--core-work--beta-9f8e7d6c`,
    },
    { label: "a branch with an invalid name", branch: "scratch-branch" },
  ])(
    "follow-up-integrate-guard AC-1 a bolt.md git.branch that is $label exits 3 naming both branches and nothing is merged or removed",
    async ({ branch }) => {
      const env = makeWorkEnv();
      const dir = addForeign(env, branch);
      recordBoltBranch(env, branch);
      const run = await integrateBolt(env, env.inceptionDir);
      expectGuarded(env, run, branch, WORK_BRANCH, dir);
    },
  );
});

describe("integrate of a stage refuses a recorded branch that is not the work branch of the stage", () => {
  it.each([
    {
      label: "the work branch of another topic",
      branch: `feature/other--inception--${INTENT_ID}`,
    },
    { label: "a release branch", branch: "release/1.2.0" },
    {
      label: "a work branch of another stage",
      branch: `${TOPIC}--operations--${INTENT_ID}`,
    },
    {
      label: "a work branch of another intent",
      branch: `${TOPIC}--inception--beta-9f8e7d6c`,
    },
    {
      label: "a construction branch of a bolt",
      branch: `${TOPIC}--construction--other-work--${INTENT_ID}`,
    },
    { label: "a branch with an invalid name", branch: "scratch-branch" },
  ])(
    "follow-up-integrate-guard AC-1 a requirements.md inception_branch that is $label exits 3 naming both branches and nothing is merged or removed",
    async ({ branch }) => {
      const env = makeWorkEnv();
      const dir = addForeign(env, branch);
      recordInceptionBranch(env, branch);
      const run = await integrateStage(env, env.workDir);
      expectGuarded(env, run, branch, INCEPTION_BRANCH, dir);
    },
  );
});

// EN: Unplanned regression tests: the recorded branch that equals the expected name is integrated as before.
// RU: Незапланированные регрессионные тесты: записанная ветка, равная ожидаемому имени, интегрируется как раньше.
describe("integrate with a recorded branch that equals the expected work branch", () => {
  it("regression follow-up-integrate-guard a recorded bolt branch equal to the built name is integrated", async () => {
    const env = makeWorkEnv();
    recordBoltBranch(env, WORK_BRANCH);
    const run = await integrateBolt(env, env.inceptionDir);
    expect(run.code, run.err).toBe(0);
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(false);
  });
});
