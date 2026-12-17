// EN: Repro test of the review finding f-46b5c4ed9abb: an `orca worktree create` terminated by a signal (exit status
// EN: null) has an unknown outcome, so `bolt start --isolated` exits 3 and does not fall back to the git provider.
// RU: Тест-воспроизведение замечания ревью f-46b5c4ed9abb: `orca worktree create`, завершенный сигналом (статус
// RU: завершения null), имеет неизвестный результат, поэтому `bolt start --isolated` завершается с кодом 3 без перехода
// RU: на провайдер git.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  PLANNED_BOLT,
  hasBranch,
  makeRealTempDir,
  makeTopicEnv,
  runGitCli,
  worktreeOf,
} from "../test-helpers.js";
import { createOrcaClient, type OrcaExec } from "../worktree/orca-client.js";

afterEach(cleanupTempDirs);

describe("orca create terminated by a signal", () => {
  it("f-46b5c4ed9abb bolt start --isolated exits 3 and the git provider creates no worktree when orca worktree create is killed by a signal", async () => {
    const env = makeTopicEnv({ provider: "orca" });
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
        env.repo,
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
    const orca = createOrcaClient({ exec, cwd: env.repo });
    const branch = `bolt/${PLANNED_BOLT}`;
    const result = await runGitCli(
      env.topicDir,
      ["bolt", "start", PLANNED_BOLT, "--isolated"],
      {},
      { orca, now: () => new Date("2026-10-10T12:00:00Z") },
    );
    expect(result.code, result.err).toBe(3);
    expect(creates).toBe(1);
    expect(worktreeOf(env.repo, branch)).toBeUndefined();
    expect(hasBranch(env.repo, branch)).toBe(false);
    expect(existsSync(join(env.root, `bolt-${PLANNED_BOLT}`))).toBe(false);
  });
});
