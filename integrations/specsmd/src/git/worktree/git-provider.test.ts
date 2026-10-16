// EN: Tests of the git provider and of the removal rule shared by both providers (worktree-provider-orca-git AC-4,
// EN: AC-5, EC-2, EC-3, follow-up-worktrees AC-5) on temporary repositories.
// RU: Тесты провайдера git и общего для обоих провайдеров правила удаления (worktree-provider-orca-git AC-4,
// RU: AC-5, EC-2, EC-3, follow-up-worktrees AC-5) на временных репозиториях.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  hasBranch,
  localBranches,
  makeRealTempDir,
  makeRepoWithRemote,
  worktreeList,
} from "../test-helpers.js";
import { createGitProvider } from "./git-provider.js";
import { createOrcaProvider } from "./orca-provider.js";
import { FakeOrca } from "./test-helpers.js";
import type { WorktreeProvider } from "./types.js";

afterEach(cleanupTempDirs);

const INCEPTION = "feature/git-workflow--inception--git-workflow-87d7fac1";

function commitIn(dir: string, name: string): void {
  writeFiles(dir, { [name]: `${name}\n` });
  gitSync(dir, "add", "-A");
  gitSync(dir, "commit", "-q", "-m", `add ${name}`);
}

function setup(): { repo: string; root: string; provider: WorktreeProvider } {
  const { repo } = makeRepoWithRemote();
  const root = makeRealTempDir("aidlc-wtroot-");
  return {
    repo,
    root,
    provider: createGitProvider({ root: repo, worktreeRoot: root }),
  };
}

describe("git provider create", () => {
  it("worktree-provider-orca-git AC-4 create runs git worktree add -b into <root>/<branch with / as ->", async () => {
    const { repo, root, provider } = setup();
    const base = gitSync(repo, "rev-parse", "origin/dev");
    const record = await provider.create({
      branch: "feature/git-workflow",
      base: "origin/dev",
    });
    const path = join(root, "feature-git-workflow");
    expect(provider.name).toBe("git");
    expect(record).toEqual({
      provider: "git",
      branch: "feature/git-workflow",
      worktree: path,
      base_commit: base,
    });
    expect(existsSync(path)).toBe(true);
    expect(
      worktreeList(repo).some(
        (entry) =>
          entry.path === path && entry.branch === "feature/git-workflow",
      ),
    ).toBe(true);
    expect(gitSync(path, "rev-parse", "HEAD")).toBe(base);
  });

  it("worktree-provider-orca-git AC-4 the directory keeps -- of a work branch and replaces only /", async () => {
    const { root, provider } = setup();
    const record = await provider.create({ branch: INCEPTION, base: "main" });
    expect(record.worktree).toBe(
      join(root, "feature-git-workflow--inception--git-workflow-87d7fac1"),
    );
  });

  it("worktree-provider-orca-git AC-4 the base commit is the commit of the base ref at creation", async () => {
    const { repo, provider } = setup();
    commitIn(repo, "second.txt");
    const record = await provider.create({
      branch: "fix/x",
      base: "main",
    });
    expect(record.base_commit).toBe(gitSync(repo, "rev-parse", "main"));
    expect(record.base_commit).not.toBe(gitSync(repo, "rev-parse", "main~1"));
  });

  it("worktree-provider-orca-git EC-2 a target path that already exists is refused with exit 3 and nothing is created", async () => {
    const { repo, root, provider } = setup();
    const path = join(root, "feature-git-workflow");
    mkdirSync(path);
    writeFileSync(join(path, "keep.txt"), "keep\n");
    const before = localBranches(repo);
    await expect(
      provider.create({ branch: "feature/git-workflow", base: "main" }),
    ).rejects.toMatchObject({ exitCode: 3 });
    expect(localBranches(repo)).toEqual(before);
    expect(readFileSync(join(path, "keep.txt"), "utf8")).toBe("keep\n");
    expect(worktreeList(repo)).toHaveLength(1);
  });

  it("follow-up-worktrees AC-5 a branch name that git refuses is rejected before the directory and the branch are created", async () => {
    const { repo, root, provider } = setup();
    const before = localBranches(repo);
    await expect(
      provider.create({ branch: "feature/a..b", base: "main" }),
    ).rejects.toMatchObject({ exitCode: 3 });
    expect(localBranches(repo)).toEqual(before);
    expect(existsSync(join(root, "feature-a..b"))).toBe(false);
    expect(worktreeList(repo)).toHaveLength(1);
  });

  it("worktree-provider-orca-git AC-4 list reports the worktrees of the repository with branch and head", async () => {
    const { repo, root, provider } = setup();
    const record = await provider.create({ branch: "fix/x", base: "main" });
    const entries = await provider.list();
    expect(entries).toContainEqual({
      path: repo,
      branch: "main",
      head: gitSync(repo, "rev-parse", "main"),
    });
    expect(entries).toContainEqual({
      path: join(root, "fix-x"),
      branch: "fix/x",
      head: record.base_commit,
    });
  });
});

describe("git provider remove", () => {
  it("worktree-provider-orca-git AC-5 remove deletes the worktree and the branch after the is-ancestor check", async () => {
    const { repo, provider } = setup();
    const record = await provider.create({ branch: "fix/x", base: "main" });
    commitIn(record.worktree, "work.txt");
    gitSync(repo, "merge", "-q", "--no-ff", "-m", "merge fix/x", "fix/x");
    await provider.remove(record, { target: "main" });
    expect(existsSync(record.worktree)).toBe(false);
    expect(hasBranch(repo, "fix/x")).toBe(false);
    expect(worktreeList(repo)).toHaveLength(1);
  });

  it("worktree-provider-orca-git AC-5 remove accepts a branch without own commits (the target contains its head)", async () => {
    const { repo, provider } = setup();
    const record = await provider.create({ branch: "fix/x", base: "main" });
    await provider.remove(record, { target: "main" });
    expect(existsSync(record.worktree)).toBe(false);
    expect(hasBranch(repo, "fix/x")).toBe(false);
  });

  it("worktree-provider-orca-git EC-3 a branch with own commits that the target does not contain is refused with exit 3 and kept", async () => {
    const { repo, provider } = setup();
    const record = await provider.create({ branch: "fix/x", base: "main" });
    commitIn(record.worktree, "work.txt");
    await expect(
      provider.remove(record, { target: "main" }),
    ).rejects.toMatchObject({ exitCode: 3 });
    expect(existsSync(join(record.worktree, "work.txt"))).toBe(true);
    expect(hasBranch(repo, "fix/x")).toBe(true);
    expect(worktreeList(repo).some((entry) => entry.branch === "fix/x")).toBe(
      true,
    );
  });
});

describe("removal through either provider", () => {
  // EN: A repository, a provider of the generated kind and a worktree it created.
  // RU: Репозиторий, провайдер сгенерированного вида и созданный им worktree.
  async function created(kind: "git" | "orca"): Promise<{
    repo: string;
    provider: WorktreeProvider;
    fake: FakeOrca | undefined;
    record: Awaited<ReturnType<WorktreeProvider["create"]>>;
  }> {
    const { repo } = makeRepoWithRemote();
    const root = makeRealTempDir("aidlc-wtroot-");
    const fake =
      kind === "orca"
        ? new FakeOrca({ repo, root: makeRealTempDir("aidlc-orca-") })
        : undefined;
    const provider =
      fake === undefined
        ? createGitProvider({ root: repo, worktreeRoot: root })
        : createOrcaProvider({ root: repo, orca: fake });
    const record = await provider.create({ branch: "fix/x", base: "main" });
    return { repo, provider, fake, record };
  }

  it("worktree-provider-orca-git AC-5 property: a branch that is not an ancestor of the target is never removed by either provider", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom<"git" | "orca">("git", "orca"),
        fc.integer({ min: 1, max: 3 }),
        fc.boolean(),
        async (kind, commits, diverged) => {
          const { repo, provider, fake, record } = await created(kind);
          for (let index = 0; index < commits; index += 1) {
            commitIn(record.worktree, `own-${String(index)}.txt`);
          }
          if (diverged) {
            gitSync(repo, "checkout", "-q", "-b", "other");
            commitIn(repo, "other.txt");
          }
          const target = diverged ? "other" : "main";
          await expect(
            provider.remove(record, { target }),
          ).rejects.toMatchObject({ exitCode: 3 });
          expect(existsSync(record.worktree)).toBe(true);
          expect(hasBranch(repo, "fix/x")).toBe(true);
          expect(fake?.removed ?? []).toEqual([]);
        },
      ),
      { numRuns: 12, includeErrorInReport: true },
    );
  });
});
