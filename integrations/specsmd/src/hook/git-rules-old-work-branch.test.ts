// EN: Tests of story legacy-path-removal (AC-5, Bash guard part): the branch-name rule denies creating a branch with an
// EN: old work name (`<topic>--<stage>[--<bolt>]--<intent>`) by every creation form, with a message that names
// EN: `bolt/<bolt-id>`; `bolt/<bolt-id>` and topic names stay allowed. Real temporary repositories.
// RU: Тесты истории legacy-path-removal (AC-5, часть защиты Bash): правило branch-name запрещает создание ветки со
// RU: старым рабочим именем (`<topic>--<stage>[--<bolt>]--<intent>`) любой формой создания с сообщением, называющим
// RU: `bolt/<bolt-id>`; `bolt/<bolt-id>` и имена topic по-прежнему разрешены. Настоящие временные репозитории.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync, makeRepo } from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const OLD_WORK = "feature/x--construction--a-b--i-12345678";
const OLD_STAGE = "feature/x--inception--i-12345678";

function project(branch = "feature/x"): string {
  const root = realpathSync(makeRepo());
  gitSync(root, "checkout", "-q", "-b", branch);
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

// EN: A denial of the branch-name rule that names the old work branch and `bolt/<bolt-id>`.
// RU: Запрет правила branch-name, называющий старую рабочую ветку и `bolt/<bolt-id>`.
function expectOldWorkDenial(decision: string, name: string): void {
  expect(decision).toMatch(/^deny: git guard \[branch-name\]:/);
  expect(decision).toContain(`"${name}" is an old work branch name`);
  expect(decision).toContain("bolt/<bolt-id>");
}

describe("creating an old work branch", () => {
  it("legacy-path-removal#AC-5 git switch -c with an old work name is denied and the message names bolt/<bolt-id>", async () => {
    const root = project();
    expectOldWorkDenial(
      await decide(root, `git switch -c ${OLD_WORK}`),
      OLD_WORK,
    );
  });

  it("legacy-path-removal#AC-5 git switch -C, git switch --create, git checkout -b and git checkout -B with an old work name are denied", async () => {
    const root = project();
    for (const command of [
      `git switch -C ${OLD_WORK}`,
      `git switch --create ${OLD_WORK}`,
      `git checkout -b ${OLD_WORK}`,
      `git checkout -B ${OLD_WORK}`,
    ]) {
      expectOldWorkDenial(await decide(root, command), OLD_WORK);
    }
  });

  it("legacy-path-removal#AC-5 git branch <name> and git worktree add -b with an old work name are denied", async () => {
    const root = project();
    for (const command of [
      `git branch ${OLD_WORK}`,
      `git branch ${OLD_WORK} HEAD`,
      `git worktree add -b ${OLD_WORK} ../wt`,
    ]) {
      expectOldWorkDenial(await decide(root, command), OLD_WORK);
    }
  });

  it("legacy-path-removal#AC-5 an old stage work name (inception) is denied as well", async () => {
    const root = project();
    expectOldWorkDenial(
      await decide(root, `git checkout -b ${OLD_STAGE}`),
      OLD_STAGE,
    );
  });

  it("legacy-path-removal#AC-5 creating an old work name is denied on a protected branch as well", async () => {
    const root = realpathSync(makeRepo());
    expectOldWorkDenial(
      await decide(root, `git switch -c ${OLD_WORK}`),
      OLD_WORK,
    );
  });
});

describe("names that stay allowed", () => {
  it("regression legacy-path-removal#AC-5 bolt/<bolt-id> and topic names are still allowed by every creation form", async () => {
    const root = project();
    for (const command of [
      "git switch -c bolt/a-b-12345678",
      "git checkout -b bolt/a-b-12345678",
      "git worktree add -b bolt/a-b-12345678 ../wt",
      "git switch -c feature/new-thing",
      "git branch fix/bug-1",
    ]) {
      expect(await decide(root, command), command).toBe("allow");
    }
  });

  it("regression legacy-path-removal#AC-5 switching to an existing old work branch is not creation and stays allowed", async () => {
    const root = project();
    gitSync(root, "branch", OLD_WORK);
    expect(await decide(root, `git switch ${OLD_WORK}`)).toBe("allow");
    expect(await decide(root, `git checkout ${OLD_WORK}`)).toBe("allow");
  });
});
