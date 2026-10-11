// EN: Repro tests of review round 1 for `pre-commit` (finding f-d4effd77dc0e): a failed `git symbolic-ref` that is not a detached HEAD refuses the commit.
// RU: Repro-тесты раунда 1 ревью для `pre-commit` (замечание f-d4effd77dc0e): сбой `git symbolic-ref`, не являющийся отсоединенным HEAD, отклоняет коммит.
import { chmodSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  gitTestEnv,
  makeRepo,
  makeTempDir,
} from "../shared/test-helpers.js";
import { runGitHook } from "./git-hook.js";

afterEach(cleanupTempDirs);

// EN: A directory with a `git` wrapper whose `symbolic-ref` ends with `status` and passes every other call to the real git.
// RU: Каталог с оберткой `git`, у которой `symbolic-ref` завершается кодом `status`, а остальные вызовы идут в настоящий git.
function failingSymbolicRef(status: number): NodeJS.ProcessEnv {
  const dir = makeTempDir("aidlc-fakegit-");
  const script = [
    "#!/bin/sh",
    'for arg in "$@"; do',
    '  if [ "$arg" = "symbolic-ref" ]; then',
    '    echo "fatal: unable to read HEAD" >&2',
    `    exit ${String(status)}`,
    "  fi",
    "done",
    'exec /usr/bin/git "$@"',
    "",
  ].join("\n");
  const file = join(dir, "git");
  writeFileSync(file, script);
  chmodSync(file, 0o755);
  const base = gitTestEnv();
  return { ...base, PATH: `${dir}:${base.PATH ?? ""}` };
}

async function preCommit(
  repo: string,
  env: NodeJS.ProcessEnv,
): Promise<{ code: number; err: string }> {
  const chunks: string[] = [];
  const code = await runGitHook("pre-commit", [], {
    cwd: repo,
    env,
    stdin: () => Promise.resolve(""),
    stderr: (text) => {
      chunks.push(text);
    },
  });
  return { code, err: chunks.join("") };
}

describe("pre-commit fails closed on a symbolic-ref error", () => {
  it("review-r1 f-d4effd77dc0e refuses a commit on main when git symbolic-ref exits 128", async () => {
    const repo = realpathSync(makeRepo());
    const result = await preCommit(repo, failingSymbolicRef(128));
    expect(result.code).toBe(1);
    expect(result.err).toMatch(/^git hook \[protected-branch\]: /);
  });

  it("review-r1 f-d4effd77dc0e refuses a commit on a topic branch when git symbolic-ref exits 2", async () => {
    const repo = realpathSync(makeRepo());
    gitSync(repo, "checkout", "-q", "-b", "feature/x");
    const result = await preCommit(repo, failingSymbolicRef(2));
    expect(result.code).toBe(1);
    expect(result.err).toContain("[protected-branch]");
  });
});
