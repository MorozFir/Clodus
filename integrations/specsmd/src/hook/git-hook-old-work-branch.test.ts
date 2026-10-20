// EN: Regression tests of story legacy-path-removal (AC-5, repository git hook part): a commit and a push on an
// EN: existing branch with an old work name (`<topic>--construction--<bolt>--<intent>`) are still accepted by the
// EN: repository git hooks; only creating such a branch through the Bash guard is denied. Real temporary repositories.
// RU: Регрессионные тесты истории legacy-path-removal (AC-5, часть хуков git репозитория): коммит и push в
// RU: существующей ветке со старым рабочим именем (`<topic>--construction--<bolt>--<intent>`) по-прежнему принимаются
// RU: хуками git репозитория; запрещено только создание такой ветки через защиту Bash. Настоящие временные репозитории.
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  gitTestEnv,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { runGitHook } from "./git-hook.js";

afterEach(cleanupTempDirs);

const OLD_WORK = "feature/x--construction--a-b--i-12345678";

async function hook(
  repo: string,
  name: string,
  args: readonly string[],
  stdin = "",
): Promise<{ code: number; err: string }> {
  const chunks: string[] = [];
  const code = await runGitHook(name, args, {
    cwd: repo,
    env: gitTestEnv(),
    stdin: () => Promise.resolve(stdin),
    stderr: (text) => {
      chunks.push(text);
    },
  });
  return { code, err: chunks.join("") };
}

// EN: A repository whose existing old work branch is checked out, with one commit after `main`.
// RU: Репозиторий с выбранной существующей старой рабочей веткой и одним коммитом после `main`.
function onOldWorkBranch(): { repo: string; base: string; tip: string } {
  const repo = realpathSync(makeRepo());
  const base = gitSync(repo, "rev-parse", "HEAD");
  gitSync(repo, "checkout", "-q", "-b", OLD_WORK);
  gitSync(repo, "commit", "-q", "--allow-empty", "-m", "feat(core): work");
  return { repo, base, tip: gitSync(repo, "rev-parse", "HEAD") };
}

describe("the repository git hooks on an existing old work branch", () => {
  it("regression legacy-path-removal#AC-5 pre-commit accepts a commit on an existing old work branch", async () => {
    const { repo } = onOldWorkBranch();
    const run = await hook(repo, "pre-commit", []);
    expect(run.code, run.err).toBe(0);
    expect(run.err).toBe("");
  });

  it("regression legacy-path-removal#AC-5 commit-msg accepts a conforming message on an existing old work branch", async () => {
    const { repo } = onOldWorkBranch();
    const dir = makeTempDir("aidlc-msg-");
    writeFiles(dir, { COMMIT_EDITMSG: "feat(core): continue the work\n" });
    const run = await hook(repo, "commit-msg", [join(dir, "COMMIT_EDITMSG")]);
    expect(run.code, run.err).toBe(0);
  });

  it("regression legacy-path-removal#AC-5 pre-push accepts a new and a fast-forward push of an existing old work branch", async () => {
    const { repo, base, tip } = onOldWorkBranch();
    const zero = "0".repeat(40);
    const created = await hook(
      repo,
      "pre-push",
      ["origin", "/nonexistent/remote.git"],
      `refs/heads/${OLD_WORK} ${tip} refs/heads/${OLD_WORK} ${zero}\n`,
    );
    expect(created.code, created.err).toBe(0);
    const forward = await hook(
      repo,
      "pre-push",
      ["origin", "/nonexistent/remote.git"],
      `refs/heads/${OLD_WORK} ${tip} refs/heads/${OLD_WORK} ${base}\n`,
    );
    expect(forward.code, forward.err).toBe(0);
  });
});
