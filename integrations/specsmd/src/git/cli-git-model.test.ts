// EN: Tests of stories intent-start-on-current-branch (AC-8) and remove-stage-branches (AC-1, AC-2, AC-7): the removed
// EN: forms `topic start`, `stage start` and `integrate --stage` exit 2 with guidance, change nothing and are not listed
// EN: in the help. Temporary repositories; the commands run in process.
// RU: Тесты историй intent-start-on-current-branch (AC-8) и remove-stage-branches (AC-1, AC-2, AC-7): удаленные формы
// RU: `topic start`, `stage start` и `integrate --stage` завершаются с кодом 2 и подсказкой, ничего не меняют и не
// RU: перечисляются в справке. Временные репозитории; команды выполняются в процессе.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import {
  BOLT_ID,
  INCEPTION_BRANCH,
  INTENT_ID,
  hasBranch,
  headOf,
  makeRealTempDir,
  makeRepoWithRemote,
  makeWorkEnv,
  porcelain,
  repoShape,
  runGitCli,
  workTreeFiles,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: The guidance of the removed stage forms: the commit of the stage on the topic branch.
// RU: Подсказка удаленных форм стадий: коммит стадии в ветке topic.
const STAGE_GUIDANCE =
  /aidlc-git commit --intent \S+ --stage inception\|operations/;

describe("topic start is replaced by intent start", () => {
  it("intent-start-on-current-branch#AC-8 topic start exits 2 naming aidlc-git intent start and creates no branch, worktree or file", async () => {
    const root = makeRealTempDir("aidlc-wtroot-");
    const { repo } = makeRepoWithRemote({
      "memory-bank/git.yaml": `schema: aidlc-git/v1\nworktree_provider: git\nworktree_root: ${JSON.stringify(root)}\n`,
    });
    const shape = repoShape(repo);
    const files = workTreeFiles(repo);
    const run = await runGitCli(repo, [
      "topic",
      "start",
      "--type",
      "feature",
      "--name",
      "y",
      "--intent",
      "x-1234abcd",
    ]);
    expect(run.code, run.err).toBe(2);
    expect(run.err).toContain("aidlc-git intent start");
    expect(repoShape(repo)).toEqual(shape);
    expect(workTreeFiles(repo)).toEqual(files);
    expect(workTreeFiles(root)).toEqual({});
  });
});

describe("stage branches no longer exist", () => {
  it.each([
    {
      label: "--stage inception",
      args: ["--intent", INTENT_ID, "--stage", "inception"],
    },
    {
      label: "--stage operations",
      args: ["--intent", INTENT_ID, "--stage", "operations"],
    },
    { label: "no option", args: [] },
    { label: "--stage construction", args: ["--stage", "construction"] },
  ])(
    "remove-stage-branches#AC-1 stage start with $label exits 2 naming the stage commit on the topic branch and creates nothing",
    async ({ args }) => {
      const env = makeWorkEnv();
      const shape = repoShape(env.repo);
      const files = workTreeFiles(env.topicDir);
      const status = porcelain(env.topicDir);
      const run = await runGitCli(
        env.topicDir,
        ["stage", "start", ...args],
        {},
        env.deps,
      );
      expect(run.code, run.err).toBe(2);
      expect(run.err).toMatch(/stage branch/i);
      expect(run.err).toMatch(STAGE_GUIDANCE);
      expect(repoShape(env.repo)).toEqual(shape);
      expect(workTreeFiles(env.topicDir)).toEqual(files);
      expect(porcelain(env.topicDir)).toBe(status);
    },
  );

  it.each([
    { label: "inception", args: ["--stage", "inception"] },
    { label: "operations", args: ["--stage", "operations"] },
    {
      label: "inception together with --bolt",
      args: ["--stage", "inception", "--bolt", BOLT_ID],
    },
  ])(
    "remove-stage-branches#AC-2 integrate --stage $label exits 2 with the same guidance and nothing is merged",
    async ({ args }) => {
      const env = makeWorkEnv();
      const shape = repoShape(env.repo);
      const run = await runGitCli(
        env.topicDir,
        ["integrate", "--intent", INTENT_ID, ...args],
        {},
        env.deps,
      );
      expect(run.code, run.err).toBe(2);
      expect(run.err).toMatch(STAGE_GUIDANCE);
      expect(headOf(env.topicDir)).toBe(env.preMerge);
      expect(porcelain(env.topicDir)).toBe("");
      expect(hasBranch(env.repo, INCEPTION_BRANCH)).toBe(true);
      expect(repoShape(env.repo)).toEqual(shape);
    },
  );
});

describe("help of the removed forms", () => {
  it("remove-stage-branches#AC-7 aidlc-git --help lists neither stage start nor integrate --stage", async () => {
    const { repo } = makeRepoWithRemote();
    const top = await runGitCli(repo, ["--help"]);
    expect(top.code).toBe(0);
    expect(top.out).toMatch(/^ {2}integrate\b/m);
    expect(top.out).not.toMatch(/^ {2}stage\b/m);
    expect(top.out).not.toContain("stage start");
    const integrate = await runGitCli(repo, ["integrate", "--help"]);
    expect(integrate.code).toBe(0);
    expect(integrate.out).toContain("--bolt");
    expect(integrate.out).not.toContain("--stage");
  });
});
