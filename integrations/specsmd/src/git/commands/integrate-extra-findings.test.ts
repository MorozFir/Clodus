// EN: Repro tests of the extra fix round for story integrate-work-branch and render-message-templates: a work branch
// EN: that equals the topic or a protected branch (AC-1) and forbidden patterns in the MR/PR sections (AC-5). The rerun
// EN: over an uncommitted record (EC-7) is gone with the record commit (single-merge-integration).
// RU: Репро-тесты дополнительного раунда исправлений историй integrate-work-branch и render-message-templates: рабочая
// RU: ветка, совпадающая с topic или защищенной веткой (AC-1), и запрещенные шаблоны в разделах MR/PR (AC-5). Повторный
// RU: запуск при незакоммиченной записи (EC-7) исчез вместе с коммитом записи (single-merge-integration).
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  BOLT_PATH,
  INTENT_ID,
  TOPIC,
  boltMd,
  commitAll,
  hasBranch,
  headOf,
  makeWorkEnv,
  runGitCli,
  worktreeOf,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";
import { CO_AUTHORED, GENERATED } from "../test-helpers.js";

afterEach(cleanupTempDirs);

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

describe("integrate refuses a work branch that is the topic or a protected branch", () => {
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
