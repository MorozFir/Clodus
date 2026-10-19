// EN: Tests of the hardening bolt for `aidlc-git integrate` (deferred-findings-git-cli AC-2, EC-3, EC-16..EC-18, EC-20..EC-22):
// EN: generated merge titles under a `commit.types` list without `merge`, rollback after the merge, the resumable state
// EN: after a half-done removal, the wording of the MR/PR text refusal, the fallback search of the intent record, an
// EN: unreadable bolt record and the report of a failed removal. Real git, a bare local remote, the git provider.
// RU: Тесты bolt hardening для `aidlc-git integrate` (deferred-findings-git-cli AC-2, EC-3, EC-16..EC-18, EC-20..EC-22):
// RU: сгенерированные заголовки merge при списке `commit.types` без `merge`, откат после слияния, возобновляемое
// RU: состояние после неполного удаления, формулировка отказа по тексту MR/PR, запасной поиск записи интента,
// RU: нечитаемая запись болта и отчет о сбое удаления. Настоящий git, локальный bare-remote, провайдер git.
import { existsSync, writeFileSync } from "node:fs";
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
  commitAll,
  commitMessage,
  gitBlockOf,
  hasBranch,
  headOf,
  installHook,
  makeWorkEnv,
  parseSingleJson,
  porcelain,
  requirementsMd,
  runGitCli,
  worktreeOf,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

// EN: A custom type list without `merge`; `docs` stays because the record commit of `integrate` is a `docs` commit.
// RU: Пользовательский список типов без `merge`; `docs` оставлен, потому что коммит записи `integrate` имеет тип `docs`.
const TYPES = ["commit:", "  types: [feat, fix, docs]"];

// EN: Text that matches a default forbidden pattern, built from neutral parts.
// RU: Текст, подходящий под запрещенный шаблон по умолчанию, собранный из нейтральных частей.
const FORBIDDEN_TEXT = ["Gener", "ated with a tool"].join("");

function runIntegrate(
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

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

describe("generated merge titles under a commit.types list without merge", () => {
  it("deferred-findings-git-cli#EC-3 pr mode accepts the generated merge title and the body", async () => {
    const env = makeWorkEnv({
      configExtra: ["bolt_integration: pr", ...TYPES],
    });
    const run = await runIntegrate(env, env.topicDir);
    expect(run.code, run.err).toBe(0);
    expect(resultOf(run)["title"]).toBe(
      `merge(${INTENT_ID}): integrate bolt ${BOLT_ID}`,
    );
  });

  it("deferred-findings-git-cli#EC-3 local-merge mode merges with the generated merge subject", async () => {
    const env = makeWorkEnv({ configExtra: TYPES });
    const run = await runIntegrate(env, env.topicDir);
    expect(run.code, run.err).toBe(0);
    const merge = String(resultOf(run)["merge_commit"]);
    expect(commitMessage(env.topicDir, merge).split("\n")[0]).toBe(
      `merge(${INTENT_ID}): integrate bolt ${BOLT_ID}`,
    );
  });

  it("deferred-findings-git-cli#EC-3 a forbidden pattern in the summary is refused with exit 3 naming the pattern, not the type", async () => {
    const env = makeWorkEnv({ configExtra: TYPES });
    const run = await runIntegrate(env, env.topicDir, [
      "--summary",
      FORBIDDEN_TEXT,
    ]);
    expect(run.code).toBe(3);
    expect(run.err).toContain("forbidden pattern");
    expect(run.err).not.toContain('"merge" is not in commit.types');
    expect(headOf(env.topicDir)).toBe(env.preMerge);
  });

  it("deferred-findings-git-cli#EC-3 a forbidden pattern in the MR/PR text of pr mode is refused with exit 3 naming the pattern, not the type", async () => {
    const env = makeWorkEnv({
      configExtra: ["bolt_integration: pr", ...TYPES],
    });
    const run = await runIntegrate(env, env.topicDir, [
      "--verification",
      FORBIDDEN_TEXT,
    ]);
    expect(run.code).toBe(3);
    expect(run.err).toContain("forbidden pattern");
    expect(run.err).not.toContain('"merge" is not in commit.types');
  });
});

describe("rollback after the merge", () => {
  it("deferred-findings-git-cli#EC-16 a work branch that moves after the merge is rolled back, the topic is clean and the run exits 1 saying the merge was undone", async () => {
    const env = makeWorkEnv();
    installHook(
      env.repo,
      "post-merge",
      `unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE\ngit -C ${JSON.stringify(env.workDir)} commit -q --allow-empty -m late`,
    );
    const run = await runIntegrate(env, env.topicDir);
    expect(run.code, run.err).toBe(1);
    expect(run.err).toMatch(/undone|rolled back|was reset/i);
    expect(headOf(env.topicDir)).toBe(env.preMerge);
    expect(porcelain(env.topicDir)).toBe("");
    expect(
      gitBlockOf(join(env.topicDir, BOLT_PATH))["integrated_commit"],
    ).toBeUndefined();
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(true);
    expect(worktreeOf(env.repo, WORK_BRANCH)).toBe(env.workDir);
  });
});

describe("a half-done removal", () => {
  it("deferred-findings-git-cli#EC-17 a recorded integration, a present branch and no worktree delete the branch and exit 0", async () => {
    const env = makeWorkEnv();
    const first = await runIntegrate(env, env.topicDir);
    expect(first.code, first.err).toBe(0);
    const head = headOf(env.topicDir);
    gitSync(env.repo, "branch", WORK_BRANCH, env.workTip);
    expect(worktreeOf(env.repo, WORK_BRANCH)).toBeUndefined();
    const run = await runIntegrate(env, env.topicDir);
    expect(run.code, run.err).toBe(0);
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(false);
    expect(headOf(env.topicDir)).toBe(head);
    expect(porcelain(env.topicDir)).toBe("");
  });
});

describe("the wording of the MR/PR text refusal", () => {
  it("deferred-findings-git-cli#EC-18 a forbidden phrase in --verification names the MR/PR text and not a commit message", async () => {
    const env = makeWorkEnv({ configExtra: ["bolt_integration: pr"] });
    const run = await runIntegrate(env, env.topicDir, [
      "--verification",
      FORBIDDEN_TEXT,
    ]);
    expect(run.code).toBe(3);
    expect(run.err).toContain("MR/PR text is refused by the commit rules:");
    expect(run.err).toContain("forbidden pattern");
    expect(run.err).not.toContain("commit message is refused");
  });
});

// EN: The state that topic start leaves: no intent record in the topic branch, the record only in the inception worktree.
// RU: Состояние после topic start: в ветке topic нет записи интента, запись только в worktree inception.
function topicStartLayout(env: WorkEnv): void {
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
}

function addBrokenWorktree(env: WorkEnv): string {
  const other = join(env.root, "other-wt");
  gitSync(
    env.repo,
    "worktree",
    "add",
    "-q",
    "-b",
    "feature/other",
    other,
    TOPIC,
  );
  writeFiles(other, { [REQUIREMENTS_PATH]: "---\ngit: [unclosed\n---\n" });
  return other;
}

describe("the fallback search of the intent record", () => {
  it("deferred-findings-git-cli#EC-20 an unreadable record of another worktree is skipped and the readable record is used", async () => {
    const env = makeWorkEnv();
    topicStartLayout(env);
    addBrokenWorktree(env);
    const run = await runIntegrate(env, env.topicDir);
    expect(run.code, run.err).toBe(0);
    expect(existsSync(env.workDir)).toBe(false);
  });

  it("deferred-findings-git-cli#EC-20 when no record is found the refusal mentions the skipped worktree", async () => {
    const env = makeWorkEnv();
    topicStartLayout(env);
    gitSync(env.inceptionDir, "rm", "-q", REQUIREMENTS_PATH);
    commitAll(env.inceptionDir, "drop the record");
    // EN: No registered worktree keeps a readable record. RU: Ни один зарегистрированный worktree не хранит читаемую запись.
    for (const dir of [env.workDir, env.repo]) {
      gitSync(dir, "rm", "-q", REQUIREMENTS_PATH);
      commitAll(dir, "drop the record");
    }
    const other = addBrokenWorktree(env);
    const run = await runIntegrate(env, env.topicDir);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(other);
  });
});

describe("an unreadable bolt record of the work worktree", () => {
  it("deferred-findings-git-cli#EC-21 a malformed bolt.md refuses with exit 3 naming the file before the merge", async () => {
    const env = makeWorkEnv();
    writeFileSync(join(env.workDir, BOLT_PATH), "---\nid: [unclosed\n---\n");
    commitAll(env.workDir, "break the bolt record");
    const run = await runIntegrate(env, env.topicDir);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(`memory-bank/bolts/${BOLT_ID}/bolt.md`);
    expect(headOf(env.topicDir)).toBe(env.preMerge);
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(true);
  });
});

describe("a failed removal after the merge and the record", () => {
  it("deferred-findings-git-cli#EC-22 the error reports the merge and the record commit and says that only the removal remains", async () => {
    const env = makeWorkEnv();
    gitSync(env.repo, "worktree", "lock", env.workDir);
    const run = await runIntegrate(env, env.topicDir);
    expect(run.code).not.toBe(0);
    const record = headOf(env.topicDir);
    const merge = gitSync(env.topicDir, "rev-parse", "HEAD^");
    expect(run.err).toContain(merge);
    expect(run.err).toContain(record);
    expect(run.err).toMatch(/only the removal remains/i);
  });
});
