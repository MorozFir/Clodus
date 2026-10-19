// EN: Tests of story short-bolt-branches (AC-6): the branch-name rule of the Bash guard and the branch check of the
// EN: repository git hooks accept `bolt/<bolt-id>` and refuse a malformed bolt name. Real temporary repositories.
// RU: Тесты истории short-bolt-branches (AC-6): правило branch-name защиты Bash и проверка ветки хуков git репозитория
// RU: принимают `bolt/<bolt-id>` и отклоняют некорректное имя болта. Настоящие временные репозитории.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  gitTestEnv,
  makeRepo,
} from "../shared/test-helpers.js";
import { runGitHook } from "./git-hook.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const BOLT_BRANCH = "bolt/core-naming-1a2b3c4d";

// EN: A repository checked out on `branch` (created from `main`).
// RU: Репозиторий, выбранный на ветке `branch` (создается от `main`).
function project(branch: string): string {
  const root = realpathSync(makeRepo());
  if (branch !== "main") {
    gitSync(root, "checkout", "-q", "-b", branch);
  }
  return root;
}

async function decide(root: string, command: string): Promise<string> {
  const result = await checkGit(command, {
    root,
    cwd: root,
    caller: MAIN_SESSION,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

describe("the Bash guard and bolt branches", () => {
  it("short-bolt-branches#AC-6 git switch -c bolt/<valid-bolt-id> is allowed by the branch-name rule", async () => {
    const root = project("feature/x");
    expect(await decide(root, `git switch -c ${BOLT_BRANCH}`)).toBe("allow");
    expect(
      await decide(root, `git worktree add -b ${BOLT_BRANCH} ../bolt-wt`),
    ).toBe("allow");
  });

  it("short-bolt-branches#AC-6 git switch -c bolt/Bad_Id is denied and the message lists bolt/<bolt-id> among the expected names", async () => {
    const root = project("feature/x");
    const decision = await decide(root, "git switch -c bolt/Bad_Id");
    expect(decision).toMatch(/^deny: git guard \[branch-name\]:/);
    expect(decision).toContain("bolt/Bad_Id");
    expect(decision).toContain("bolt/<bolt-id>");
  });
});

describe("the repository git hooks and bolt branches", () => {
  it("short-bolt-branches#AC-6 the pre-commit branch check accepts a commit on bolt/<valid-bolt-id>", async () => {
    const root = project(BOLT_BRANCH);
    const chunks: string[] = [];
    const code = await runGitHook("pre-commit", [], {
      cwd: root,
      env: gitTestEnv(),
      stdin: () => Promise.resolve(""),
      stderr: (text) => {
        chunks.push(text);
      },
    });
    expect(code, chunks.join("")).toBe(0);
    expect(chunks.join("")).toBe("");
  });
});
