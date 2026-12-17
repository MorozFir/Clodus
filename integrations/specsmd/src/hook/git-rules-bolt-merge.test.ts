// EN: Tests of story upstream-sync-policy (AC-8): the Bash guard denies `git merge <ref>` and `git pull` in a worktree on
// EN: a `bolt/<bolt-id>` branch, because bolt branches receive no merges; conflicts are resolved on the topic branch
// EN: after the bolt is complete. Real temporary repositories.
// RU: Тесты истории upstream-sync-policy (AC-8): защита Bash запрещает `git merge <ref>` и `git pull` в worktree на ветке
// RU: `bolt/<bolt-id>`, потому что ветки болтов не принимают слияний; конфликты разрешаются в ветке topic после
// RU: завершения болта. Настоящие временные репозитории.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync, makeRepo } from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const BOLT_BRANCH = "bolt/core-naming-1a2b3c4d";

// EN: A repository checked out on `branch`, created from `main`.
// RU: Репозиторий, выбранный на ветке `branch`, созданной от `main`.
function project(branch: string): string {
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

const MERGES = [
  "git merge feature/x",
  "git merge --no-ff origin/dev",
  "git merge -m 'feat(core): sync' feature/x",
  "git pull",
  "git pull origin dev",
  "git pull --rebase origin dev",
];

describe("merges into a bolt branch", () => {
  it.each(MERGES)(
    "upstream-sync-policy#AC-8 %s on a bolt branch is denied: bolt branches receive no merges and conflicts are resolved on the topic branch after the bolt is complete",
    async (command) => {
      const root = project(BOLT_BRANCH);
      const decision = await decide(root, command);
      expect(decision).toMatch(/^deny: /);
      expect(decision).toMatch(/bolt branch/i);
      expect(decision).toMatch(/topic branch/i);
      expect(decision).toMatch(/complete/i);
    },
  );

  it.each(MERGES)(
    "regression upstream-sync-policy#AC-8 %s on a topic branch stays allowed",
    async (command) => {
      const root = project("feature/x");
      expect(await decide(root, command)).toBe("allow");
    },
  );

  it.each(["git merge --abort", "git merge --quit", "git merge --continue"])(
    "regression upstream-sync-policy#AC-8 %s on a bolt branch stays allowed",
    async (command) => {
      const root = project(BOLT_BRANCH);
      expect(await decide(root, command)).toBe("allow");
    },
  );
});
