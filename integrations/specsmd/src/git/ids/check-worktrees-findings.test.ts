// EN: Tests of the deferred findings of git-cli-foundation-87d7fac1 (follow-up-worktrees AC-2, AC-3, AC-4, AC-6, AC-7):
// EN: `id check` for hashed bolts and its fetch warnings.
// RU: Тесты отложенных находок git-cli-foundation-87d7fac1 (follow-up-worktrees AC-2, AC-3, AC-4, AC-6, AC-7):
// RU: `id check` для болтов с хешем и его предупреждения о fetch.
import { spawnSync } from "node:child_process";
import { chmodSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { DEFAULT_GIT_CONFIG, type GitConfig } from "../config/config.js";
import {
  INTENT_ID,
  breakRemote,
  makeRepoWithRemote,
  parseSingleJson,
  pushToRemote,
  requirementsFor,
  runGitCli,
} from "../test-helpers.js";
import { checkId } from "./check.js";

afterEach(() => {
  vi.unstubAllEnvs();
  cleanupTempDirs();
});

// EN: The defaults spelled out, so the check does not depend on the default table under test elsewhere.
// RU: Значения по умолчанию заданы явно, чтобы проверка не зависела от таблицы, проверяемой в другом месте.
const CONFIG: GitConfig = {
  ...DEFAULT_GIT_CONFIG,
  protected_branches: ["main", "dev"],
  remote: "origin",
  name_max_length: 120,
};

const BOLT_ID = "core-naming-1a2b3c4d";
// EN: The branch of the bolt, built from its id; the old work branch is matched only through a record (f-11e061bfe38e).
// RU: Ветка болта, построенная по его id; старая рабочая ветка сопоставляется только через запись (f-11e061bfe38e).
const OWN = `bolt/${BOLT_ID}`;
const FOREIGN_INTENT = "beta-9f8e7d6c";

function check(
  repo: string,
  intent: string | undefined,
  fetch = false,
): ReturnType<typeof checkId> {
  return checkId({
    root: repo,
    config: CONFIG,
    kind: "bolt",
    id: BOLT_ID,
    fetch,
    ...(intent === undefined ? {} : { intent }),
  });
}

describe("id check of a hashed bolt with an intent of another hash", () => {
  it("follow-up-worktrees AC-2 checkId refuses a --intent whose hash differs from the hash of the bolt id with exit 2 naming both hashes", async () => {
    const { repo } = makeRepoWithRemote();
    const error = await check(repo, FOREIGN_INTENT).then(
      () => undefined,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as { exitCode?: unknown }).exitCode).toBe(2);
    expect((error as Error).message).toContain("1a2b3c4d");
    expect((error as Error).message).toContain("9f8e7d6c");
  });

  it("follow-up-worktrees AC-2 aidlc-git id check --kind bolt with a foreign --intent exits 2 and names both hashes instead of printing free", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "bolt",
      "--id",
      BOLT_ID,
      "--intent",
      FOREIGN_INTENT,
      "--no-fetch",
    ]);
    expect(result.code).toBe(2);
    expect(result.out).not.toMatch(/\bfree\b/);
    expect(result.err).toContain("1a2b3c4d");
    expect(result.err).toContain("9f8e7d6c");
  });
});

const NOT_THE_WORK_BRANCH = [
  {
    label: "a topic branch named like the bolt id",
    branch: `feature/${BOLT_ID}`,
  },
  {
    label: "an inception branch of an intent named like the bolt id",
    branch: `feature/a--inception--${BOLT_ID}`,
  },
  {
    label: "an operations branch of an intent named like the bolt id",
    branch: `feature/a--operations--${BOLT_ID}`,
  },
  {
    label: "an inception branch whose topic contains the bolt segment",
    branch: `feature/core-naming--inception--${INTENT_ID}`,
  },
  {
    label: "an operations branch whose topic contains the bolt segment",
    branch: `feature/core-naming--operations--${INTENT_ID}`,
  },
  {
    label:
      "a construction branch of another bolt whose topic contains the bolt segment",
    branch: `feature/core-naming--construction--other-seg--${INTENT_ID}`,
  },
];

describe("id check of a hashed bolt matches only its work branch", () => {
  it.each(NOT_THE_WORK_BRANCH)(
    "follow-up-worktrees AC-3 $label is not reported, with and without --intent",
    async ({ branch }) => {
      const { repo } = makeRepoWithRemote();
      gitSync(repo, "branch", OWN);
      gitSync(repo, "branch", branch);
      for (const intent of [undefined, INTENT_ID]) {
        const result = await check(repo, intent);
        expect(result.status).toBe("taken");
        expect(result.locations).toEqual([`local branch ${OWN}`]);
      }
    },
  );

  it("follow-up-worktrees AC-3 a remote-tracking inception branch whose topic contains the bolt segment is not reported", async () => {
    const { repo, bare } = makeRepoWithRemote();
    gitSync(repo, "branch", OWN);
    pushToRemote(bare, `feature/core-naming--inception--${INTENT_ID}`, {
      "x.txt": "x\n",
    });
    gitSync(repo, "fetch", "-q", "origin");
    for (const intent of [undefined, INTENT_ID]) {
      const result = await check(repo, intent);
      expect(result.locations).toEqual([`local branch ${OWN}`]);
    }
  });

  it("follow-up-worktrees AC-3 a worktree branch of an operations stage whose topic contains the bolt segment is not reported", async () => {
    const { repo } = makeRepoWithRemote();
    gitSync(repo, "branch", OWN);
    const path = join(realpathSync(makeTempDir("aidlc-wt-")), "w");
    gitSync(
      repo,
      "worktree",
      "add",
      "-q",
      "-b",
      `feature/core-naming--operations--${INTENT_ID}`,
      path,
    );
    for (const intent of [undefined, INTENT_ID]) {
      const result = await check(repo, intent);
      expect(result.locations).toEqual([`local branch ${OWN}`]);
    }
  });

  it("follow-up-worktrees AC-3 property: a branch without the shape <topic>--construction--<segment>--<intent> is not reported as the work branch of a hashed bolt", async () => {
    const { repo } = makeRepoWithRemote();
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("feature", "fix"),
        fc.constantFrom("core-naming", "other", BOLT_ID),
        fc.constantFrom("inception", "operations"),
        fc.constantFrom("alpha", "core-naming"),
        fc.constantFrom("1a2b3c4d", "9f8e7d6c"),
        async (type, topic, stage, slug, hash) => {
          const branch = `${type}/${topic}--${stage}--${slug}-${hash}`;
          gitSync(repo, "branch", branch);
          try {
            const result = await check(repo, undefined);
            expect(
              result.locations.filter((item) => item.includes(branch)),
            ).toEqual([]);
            if (hash === "1a2b3c4d") {
              const scoped = await check(repo, `${slug}-${hash}`);
              expect(
                scoped.locations.filter((item) => item.includes(branch)),
              ).toEqual([]);
            }
          } finally {
            gitSync(repo, "branch", "-D", branch);
          }
        },
      ),
      {
        numRuns: 30,
        includeErrorInReport: true,
        examples: [
          ["feature", "core-naming", "inception", "alpha", "1a2b3c4d"],
        ],
      },
    );
  });
});

const RECORDED = "legacy/odd-name";
const BOLT_WITH_RECORD = `---\nid: ${BOLT_ID}\nunit: core\nintent: ${INTENT_ID}\ngit:\n  provider: git\n  branch: ${RECORDED}\n  worktree: /gone/odd\n  base_commit: abc\n  integrated_commit: null\n---\n\n# Bolt\n`;
const BOLT_PATH = `memory-bank/bolts/${BOLT_ID}/bolt.md`;

describe("id check of a hashed bolt through the recorded git blocks", () => {
  it("follow-up-worktrees AC-4 the branch recorded in the bolt.md of the current tree is reported as a local branch by exact name", async () => {
    const { repo } = makeRepoWithRemote({ [BOLT_PATH]: BOLT_WITH_RECORD });
    gitSync(repo, "branch", RECORDED);
    gitSync(repo, "branch", `${RECORDED}-2`);
    for (const intent of [undefined, INTENT_ID]) {
      const result = await check(repo, intent);
      expect(result.status).toBe("taken");
      expect(result.locations).toContain(`local branch ${RECORDED}`);
      expect(result.locations).not.toContain(`local branch ${RECORDED}-2`);
    }
  });

  it("follow-up-worktrees AC-4 the branch recorded in the bolt.md of origin/dev is reported as a remote branch after the fetch", async () => {
    const { repo, bare } = makeRepoWithRemote();
    pushToRemote(bare, "dev", {
      [BOLT_PATH]: BOLT_WITH_RECORD,
      "memory-bank/intents/alpha-1a2b3c4d/requirements.md":
        requirementsFor(INTENT_ID),
    });
    pushToRemote(bare, RECORDED, { "x.txt": "x\n" });
    const result = await check(repo, undefined, true);
    expect(result.status).toBe("taken");
    expect(result.locations).toContain(`remote branch origin/${RECORDED}`);
  });

  it("follow-up-worktrees AC-4 the branch recorded in the bolt.md of another branch tree is reported as a worktree by exact name", async () => {
    const { repo } = makeRepoWithRemote();
    const holder = join(realpathSync(makeTempDir("aidlc-holder-")), "w");
    gitSync(repo, "worktree", "add", "-q", "-b", "holder", holder);
    gitSync(holder, "config", "commit.gpgsign", "false");
    writeFiles(holder, { [BOLT_PATH]: BOLT_WITH_RECORD });
    gitSync(holder, "add", "-A");
    gitSync(holder, "commit", "-q", "-m", "record bolt");
    gitSync(repo, "worktree", "remove", "--force", holder);
    const path = join(realpathSync(makeTempDir("aidlc-wt-")), "w");
    gitSync(repo, "worktree", "add", "-q", "-b", RECORDED, path);
    for (const intent of [undefined, INTENT_ID]) {
      const result = await check(repo, intent);
      expect(result.status).toBe("taken");
      expect(result.locations).toContain(
        `worktree ${path} (branch ${RECORDED})`,
      );
      expect(result.locations).toContain(`local branch ${RECORDED}`);
    }
  });
});

// EN: A directory with a `git` wrapper that makes `git fetch` exit silently with `body`, and the real git otherwise.
// RU: Каталог с оберткой `git`, из-за которой `git fetch` молча завершается по сценарию `body`, а остальное выполняет настоящий git.
function stubFetch(body: string): void {
  const real = spawnSync("sh", ["-c", "command -v git"], {
    encoding: "utf8",
  }).stdout.trim();
  const dir = makeTempDir("aidlc-fakegit-");
  const script = join(dir, "git");
  writeFileSync(
    script,
    `#!/bin/sh\nfor arg in "$@"; do\n  if [ "$arg" = "fetch" ]; then\n    ${body}\n  fi\ndone\nexec ${real} "$@"\n`,
  );
  chmodSync(script, 0o755);
  vi.stubEnv("PATH", `${dir}:${process.env["PATH"] ?? ""}`);
}

describe("fetch warnings of id check", () => {
  it("follow-up-worktrees AC-6 a fetch that exits non-zero with empty stderr is reported as exit <status>", async () => {
    const { repo } = makeRepoWithRemote();
    stubFetch("exit 3");
    const result = await check(repo, undefined, true);
    expect(result.status).toBe("incomplete");
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("exit 3");
    expect(result.warnings[0]).not.toMatch(/[:(]\s*\)?\s*$/);
  });

  it("follow-up-worktrees AC-6 a fetch that is killed by a signal is reported with the signal", async () => {
    const { repo } = makeRepoWithRemote();
    stubFetch("kill -TERM $$");
    const result = await check(repo, undefined, true);
    expect(result.status).toBe("incomplete");
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("SIGTERM");
  });

  it("follow-up-worktrees AC-6 aidlc-git id check prints the exit status of a silent fetch failure on stderr", async () => {
    const { repo } = makeRepoWithRemote();
    stubFetch("exit 3");
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "intent",
      "--id",
      INTENT_ID,
    ]);
    expect(result.code).toBe(5);
    expect(result.err).toContain("exit 3");
  });

  it("follow-up-worktrees AC-7 a failed fetch warns with git fetch --prune <remote> failed (<reason>), remote state may be stale", async () => {
    const { repo } = makeRepoWithRemote();
    breakRemote(repo);
    const result = await check(repo, undefined, true);
    expect(result.status).toBe("incomplete");
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatch(
      /^git fetch --prune origin failed \(.+\), remote state may be stale$/,
    );
  });

  it("follow-up-worktrees AC-7 --no-fetch warns that the fetch was skipped and the status stays free", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await check(repo, undefined, false);
    expect(result).toEqual({
      status: "free",
      locations: [],
      warnings: [
        "git fetch --prune origin skipped (--no-fetch), remote state may be stale",
      ],
    });
  });

  it("follow-up-worktrees AC-7 aidlc-git id check --no-fetch exits 0 for a free id and warns on stderr and in the JSON result", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "intent",
      "--id",
      INTENT_ID,
      "--no-fetch",
      "--json",
    ]);
    expect(result.code).toBe(0);
    const message =
      "git fetch --prune origin skipped (--no-fetch), remote state may be stale";
    expect(result.err).toContain(message);
    const json = parseSingleJson(result.out);
    expect((json["result"] as { warnings?: unknown }).warnings).toEqual([
      message,
    ]);
  });

  it("follow-up-worktrees AC-7 --no-fetch keeps the status computed from the other sources: a taken id stays taken", async () => {
    const { repo } = makeRepoWithRemote();
    gitSync(repo, "branch", `feature/a--inception--${INTENT_ID}`);
    const result = await checkId({
      root: repo,
      config: CONFIG,
      kind: "intent",
      id: INTENT_ID,
      fetch: false,
    });
    expect(result.status).toBe("taken");
    expect(result.warnings).toHaveLength(1);
    const cli = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "intent",
      "--id",
      INTENT_ID,
      "--no-fetch",
    ]);
    expect(cli.code).toBe(4);
    expect(cli.err).toContain("skipped (--no-fetch)");
  });
});
