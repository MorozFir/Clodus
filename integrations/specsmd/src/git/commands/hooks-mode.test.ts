// EN: Tests of story hook-mode-umask (EC-2): `aidlc-git hooks status` judges a hook by the owner executable bit, the way
// EN: git runs it, so a group or other executable bit does not make a hook executable.
// RU: Тесты истории hook-mode-umask (EC-2): `aidlc-git hooks status` судит о хуке по биту исполнения владельца, так, как
// RU: его запускает git, поэтому бит исполнения группы или остальных не делает хук исполняемым.
import { chmodSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeRepo } from "../../shared/test-helpers.js";
import { parseSingleJson, runGitCli, type CliRun } from "../test-helpers.js";

afterEach(cleanupTempDirs);

const HOOKS = "integrations/specsmd/githooks";
const NAMES = ["commit-msg", "pre-commit", "pre-push"] as const;

// EN: A repository that tracks the three hook files, all executable for the owner.
// RU: Репозиторий с тремя файлами хуков, все исполняемые для владельца.
function hooksRepo(): string {
  const files: Record<string, string> = {};
  for (const name of NAMES) {
    files[`${HOOKS}/${name}`] = "#!/bin/sh\nexit 0\n";
  }
  const repo = realpathSync(makeRepo(files));
  for (const name of NAMES) {
    chmodSync(join(repo, HOOKS, name), 0o755);
  }
  return repo;
}

async function status(
  repo: string,
): Promise<{ run: CliRun; result: Record<string, unknown> }> {
  const run = await runGitCli(repo, ["hooks", "status", "--json"]);
  return {
    run,
    result: parseSingleJson(run.out)["result"] as Record<string, unknown>,
  };
}

describe("hooks status: executable bit", () => {
  it("hook-mode-umask EC-2 status reports a hook with only a group or other executable bit as not executable", async () => {
    const repo = hooksRepo();
    expect((await runGitCli(repo, ["hooks", "install"])).code).toBe(0);
    chmodSync(join(repo, HOOKS, "commit-msg"), 0o610);
    chmodSync(join(repo, HOOKS, "pre-push"), 0o601);
    const { run, result } = await status(repo);
    const problems = JSON.stringify(result["problems"]);
    expect(run.code).toBe(3);
    expect(result["state"]).toBe("incomplete");
    expect(problems).toContain(`${HOOKS}/commit-msg is not executable`);
    expect(problems).toContain(`${HOOKS}/pre-push is not executable`);
    expect(problems).not.toContain("pre-commit");
  });

  it("hook-mode-umask EC-2 status reports installed for hooks whose owner executable bit is set, with any group bits", async () => {
    const repo = hooksRepo();
    expect((await runGitCli(repo, ["hooks", "install"])).code).toBe(0);
    chmodSync(join(repo, HOOKS, "commit-msg"), 0o775);
    chmodSync(join(repo, HOOKS, "pre-commit"), 0o755);
    chmodSync(join(repo, HOOKS, "pre-push"), 0o700);
    const { run, result } = await status(repo);
    expect(run.code, run.err).toBe(0);
    expect(result["state"]).toBe("installed");
  });

  it("hook-mode-umask AC-2 status reports a hook without any executable bit as not executable", async () => {
    const repo = hooksRepo();
    expect((await runGitCli(repo, ["hooks", "install"])).code).toBe(0);
    chmodSync(join(repo, HOOKS, "pre-commit"), 0o644);
    const { run, result } = await status(repo);
    expect(run.code).toBe(3);
    expect(result["state"]).toBe("incomplete");
    expect(JSON.stringify(result["problems"])).toContain(
      `${HOOKS}/pre-commit is not executable`,
    );
  });
});
