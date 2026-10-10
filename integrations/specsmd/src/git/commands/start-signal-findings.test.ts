// EN: Repro test of the review finding f-46b5c4ed9abb: an `orca worktree create` terminated by a signal (exit status
// EN: null) has an unknown outcome, so the command exits 3 and does not fall back to the git provider.
// RU: Тест-воспроизведение замечания ревью f-46b5c4ed9abb: `orca worktree create`, завершенный сигналом (статус
// RU: завершения null), имеет неизвестный результат, поэтому команда завершается с кодом 3 без перехода на провайдер git.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  hasBranch,
  makeRealTempDir,
  makeRepoWithRemote,
  runGitCli,
  worktreeOf,
} from "../test-helpers.js";
import { createOrcaClient, type OrcaExec } from "../worktree/orca-client.js";

afterEach(cleanupTempDirs);

describe("orca create terminated by a signal", () => {
  it("f-46b5c4ed9abb topic start exits 3 and the git provider creates no worktree when orca worktree create is killed by a signal", async () => {
    const { repo } = makeRepoWithRemote();
    const root = makeRealTempDir("aidlc-wtroot-");
    writeFiles(repo, {
      "memory-bank/git.yaml": `schema: aidlc-git/v1\nworktree_provider: orca\nworktree_root: ${JSON.stringify(root)}\n`,
    });
    let creates = 0;
    const exec: OrcaExec = (argv) => {
      if (argv[1] === "status") {
        return Promise.resolve({
          status: 0,
          stdout: JSON.stringify({
            ok: true,
            result: { runtime: { reachable: true } },
          }),
          stderr: "",
        });
      }
      creates += 1;
      const path = join(makeRealTempDir("aidlc-orca-wt-"), "wt");
      gitSync(
        repo,
        "worktree",
        "add",
        "-q",
        "-b",
        "orca-made",
        path,
        "origin/dev",
      );
      return Promise.resolve({ status: null, stdout: "", stderr: "" });
    };
    const orca = createOrcaClient({ exec, cwd: repo });
    const result = await runGitCli(
      repo,
      [
        "topic",
        "start",
        "--type",
        "feature",
        "--name",
        "demo",
        "--intent",
        INTENT_ID,
      ],
      {},
      { orca, now: () => new Date("2026-10-10T12:00:00Z") },
    );
    expect(result.code, result.err).toBe(3);
    expect(creates).toBe(1);
    expect(worktreeOf(repo, "feature/demo")).toBeUndefined();
    expect(hasBranch(repo, "feature/demo")).toBe(false);
    expect(existsSync(join(root, "feature-demo"))).toBe(false);
  });
});
