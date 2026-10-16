// EN: Opt-in live test of the Orca provider (orca-provider-live-smoke AC-1, AC-2): with `AIDLC_GIT_LIVE_ORCA=1` and a
// EN: reachable runtime it creates and removes one real Orca worktree; otherwise the live test is skipped. The decision
// EN: is made by `liveOrcaDecision`, which has its own tests below.
// RU: Необязательный живой тест провайдера Orca (orca-provider-live-smoke AC-1, AC-2): при `AIDLC_GIT_LIVE_ORCA=1` и
// RU: доступной среде он создает и удаляет один настоящий worktree Orca; иначе живой тест пропускается. Решение
// RU: принимает `liveOrcaDecision`, у которой ниже есть собственные тесты.
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  gitSync,
} from "../../shared/test-helpers.js";
import { hasBranch, worktreeList } from "../test-helpers.js";
import { defaultGitRun } from "./git-run.js";
import { createOrcaClient } from "./orca-client.js";
import { createOrcaProvider } from "./orca-provider.js";
import { FakeOrca, liveOrcaDecision } from "./test-helpers.js";
import type { WorktreeRecord } from "./types.js";

afterEach(cleanupTempDirs);

describe("the switch of the live test", () => {
  const fakeRepo = { repo: "/unused", root: "/unused" };

  it("orca-provider-live-smoke#AC-2 the live test does not run and Orca is not asked while the variable is unset", async () => {
    const fake = new FakeOrca(fakeRepo);
    const decision = await liveOrcaDecision({}, fake);
    expect(decision.run).toBe(false);
    expect(decision.reason).toContain("AIDLC_GIT_LIVE_ORCA");
    expect(fake.calls).toEqual([]);
  });

  it("orca-provider-live-smoke#AC-2 the live test does not run when the variable is empty, 0, true or yes", async () => {
    for (const value of ["", "0", "true", "yes"]) {
      const decision = await liveOrcaDecision(
        { AIDLC_GIT_LIVE_ORCA: value },
        new FakeOrca(fakeRepo),
      );
      expect(decision.run, JSON.stringify(value)).toBe(false);
    }
  });

  it("orca-provider-live-smoke#AC-2 the live test does not run when the variable is 1 but Orca is unreachable", async () => {
    const decision = await liveOrcaDecision(
      { AIDLC_GIT_LIVE_ORCA: "1" },
      new FakeOrca({ ...fakeRepo, reachable: false, reason: "not running" }),
    );
    expect(decision.run).toBe(false);
    expect(decision.reason).toContain("not running");
  });

  it("orca-provider-live-smoke#AC-2 the live test does not run when the status of Orca fails", async () => {
    const decision = await liveOrcaDecision(
      { AIDLC_GIT_LIVE_ORCA: "1" },
      new FakeOrca({ ...fakeRepo, statusError: "spawn orca ENOENT" }),
    );
    expect(decision.run).toBe(false);
    expect(decision.reason).toContain("ENOENT");
  });

  it("orca-provider-live-smoke#AC-2 the live test runs when the variable is 1 and Orca is reachable", async () => {
    const decision = await liveOrcaDecision(
      { AIDLC_GIT_LIVE_ORCA: "1" },
      new FakeOrca(fakeRepo),
    );
    expect(decision.run).toBe(true);
  });
});

const orca = createOrcaClient({ cwd: REPOSITORY_ROOT });
const decision = await liveOrcaDecision(process.env, orca);

// EN: Removes what a failed run may have left: worktrees and branches that carry the unique token of the run.
// RU: Удаляет то, что мог оставить неудачный запуск: worktree и ветки с уникальной меткой запуска.
async function cleanup(token: string): Promise<void> {
  for (const entry of worktreeList(REPOSITORY_ROOT)) {
    if (entry.path.includes(token) || (entry.branch ?? "").includes(token)) {
      await orca.remove(entry.path).catch(() => undefined);
      for (let attempt = 0; attempt < 60; attempt += 1) {
        if (!worktreeList(REPOSITORY_ROOT).some((e) => e.path === entry.path)) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }
  const branches = gitSync(
    REPOSITORY_ROOT,
    "for-each-ref",
    "--format=%(refname:short)",
    "refs/heads",
  )
    .split("\n")
    .filter((name) => name.includes(token));
  for (const name of branches) {
    gitSync(REPOSITORY_ROOT, "branch", "-D", name);
  }
}

describe("the live Orca runtime", () => {
  it.skipIf(!decision.run)(
    "orca-provider-live-smoke#AC-1 creates a real worktree through the provider, verifies the rename and the path and removes it again",
    async () => {
      const token = randomBytes(4).toString("hex");
      const branch = `fix/aidlc-live-${token}`;
      const base = gitSync(REPOSITORY_ROOT, "rev-parse", "HEAD");
      const provider = createOrcaProvider({
        root: REPOSITORY_ROOT,
        orca,
        git: defaultGitRun,
      });
      let record: WorktreeRecord | undefined;
      try {
        record = await provider.create({ branch, base });
        expect(record.provider).toBe("orca");
        expect(record.branch).toBe(branch);
        expect(record.base_commit).toBe(base);
        expect(existsSync(record.worktree)).toBe(true);
        expect(
          worktreeList(REPOSITORY_ROOT).find(
            (entry) => entry.path === record?.worktree,
          )?.branch,
        ).toBe(branch);
        expect(hasBranch(REPOSITORY_ROOT, branch)).toBe(true);
        expect(
          gitSync(
            REPOSITORY_ROOT,
            "for-each-ref",
            "--format=%(refname:short)",
            "refs/heads",
          )
            .split("\n")
            .filter((name) => name.includes(token)),
        ).toEqual([branch]);

        await provider.remove(record, { target: base });

        expect(
          worktreeList(REPOSITORY_ROOT).some(
            (entry) => entry.path === record?.worktree,
          ),
        ).toBe(false);
        expect(existsSync(record.worktree)).toBe(false);
        expect(hasBranch(REPOSITORY_ROOT, branch)).toBe(false);
      } finally {
        await cleanup(token);
      }
    },
    90_000,
  );
});
