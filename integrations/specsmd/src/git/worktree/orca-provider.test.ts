// EN: Tests of the Orca provider (worktree-provider-orca-git AC-1, AC-2, AC-3, AC-5, EC-1, EC-3) with the fake Orca
// EN: client on real git repositories.
// RU: Тесты провайдера Orca (worktree-provider-orca-git AC-1, AC-2, AC-3, AC-5, EC-1, EC-3) с поддельным клиентом
// RU: Orca на настоящих git-репозиториях.
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  hasBranch,
  makeRealTempDir,
  makeRepoWithRemote,
  worktreeList,
} from "../test-helpers.js";
import { createOrcaProvider } from "./orca-provider.js";
import {
  FakeOrca,
  orcaSanitized,
  recordingGit,
  type FakeOrcaOptions,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const BRANCH = "feature/git-workflow--inception--git-workflow-87d7fac1";
const ORCA_BRANCH = `tester/${orcaSanitized(BRANCH)}`;

function setup(options: Partial<FakeOrcaOptions> = {}): {
  repo: string;
  orcaRoot: string;
  fake: FakeOrca;
} {
  const { repo } = makeRepoWithRemote();
  const orcaRoot = makeRealTempDir("aidlc-orca-");
  return {
    repo,
    orcaRoot,
    fake: new FakeOrca({ repo, root: orcaRoot, ...options }),
  };
}

describe("orca provider create", () => {
  it("worktree-provider-orca-git AC-1 create calls orca with the requested name, the base branch and the parent branch", async () => {
    const { repo, fake } = setup();
    const provider = createOrcaProvider({ root: repo, orca: fake });
    await provider.create({
      branch: BRANCH,
      base: "main",
      parent: "feature/git-workflow",
    });
    expect(provider.name).toBe("orca");
    expect(fake.createCalls).toEqual([
      {
        name: BRANCH,
        baseBranch: "main",
        parentBranch: "feature/git-workflow",
      },
    ]);
  });

  it("worktree-provider-orca-git AC-1 create without a parent passes no parent branch", async () => {
    const { repo, fake } = setup();
    await createOrcaProvider({ root: repo, orca: fake }).create({
      branch: BRANCH,
      base: "main",
    });
    expect(fake.createCalls).toEqual([{ name: BRANCH, baseBranch: "main" }]);
  });

  it("worktree-provider-orca-git AC-2 a branch with another name, no own commits and the base as head is renamed to the requested name", async () => {
    const { repo, orcaRoot, fake } = setup();
    const base = gitSync(repo, "rev-parse", "main");
    const record = await createOrcaProvider({ root: repo, orca: fake }).create({
      branch: BRANCH,
      base: "main",
    });
    expect(record).toEqual({
      provider: "orca",
      branch: BRANCH,
      worktree: `${orcaRoot}/${orcaSanitized(BRANCH)}`,
      base_commit: base,
    });
    expect(hasBranch(repo, BRANCH)).toBe(true);
    expect(hasBranch(repo, ORCA_BRANCH)).toBe(false);
    expect(
      worktreeList(repo).find((entry) => entry.path === record.worktree)
        ?.branch,
    ).toBe(BRANCH);
    expect(gitSync(record.worktree, "rev-parse", "HEAD")).toBe(base);
    expect(fake.removed).toEqual([]);
  });

  it("worktree-provider-orca-git AC-2 the recorded path is the one Orca returned, not a git provider path", async () => {
    const { repo, fake } = setup();
    const record = await createOrcaProvider({ root: repo, orca: fake }).create({
      branch: "feature/x",
      base: "main",
    });
    expect(record.worktree).toBe(fake.created[0]?.path);
    expect(record.worktree.endsWith("/feature-x")).toBe(true);
  });

  it("worktree-provider-orca-git AC-2 the base commit is the commit of the base ref, also for a remote-tracking base", async () => {
    const { repo, fake } = setup();
    const base = gitSync(repo, "rev-parse", "origin/dev");
    const record = await createOrcaProvider({ root: repo, orca: fake }).create({
      branch: "feature/x",
      base: "origin/dev",
    });
    expect(record.base_commit).toBe(base);
    expect(record.branch).toBe("feature/x");
  });

  it("worktree-provider-orca-git EC-1 a branch that already has the requested name is verified and returned without git branch -m", async () => {
    const { repo, fake } = setup({ createModes: ["exact-name"] });
    const git = recordingGit();
    const base = gitSync(repo, "rev-parse", "main");
    const record = await createOrcaProvider({
      root: repo,
      orca: fake,
      git: git.run,
    }).create({ branch: BRANCH, base: "main" });
    expect(record.branch).toBe(BRANCH);
    expect(record.base_commit).toBe(base);
    expect(git.calls.length).toBeGreaterThan(0);
    expect(
      git.calls.filter(
        (args) =>
          args.includes("-m") || args.includes("-M") || args.includes("--move"),
      ),
    ).toEqual([]);
  });

  it("worktree-provider-orca-git AC-3 a branch with own commits is refused with exit 3, nothing renamed or removed", async () => {
    const { repo, fake } = setup({ createModes: ["own-commit"] });
    await expect(
      createOrcaProvider({ root: repo, orca: fake }).create({
        branch: BRANCH,
        base: "main",
      }),
    ).rejects.toMatchObject({ exitCode: 3 });
    expect(hasBranch(repo, ORCA_BRANCH)).toBe(true);
    expect(hasBranch(repo, BRANCH)).toBe(false);
    expect(fake.removed).toEqual([]);
    expect(existsSync(fake.created[0]?.path ?? "")).toBe(true);
  });

  it("worktree-provider-orca-git AC-3 a branch whose head is not the base is refused with exit 3, nothing renamed or removed", async () => {
    const { repo } = setup();
    writeFiles(repo, { "second.txt": "second\n" });
    gitSync(repo, "add", "-A");
    gitSync(repo, "commit", "-q", "-m", "second");
    const root = makeRealTempDir("aidlc-orca-");
    const fake = new FakeOrca({
      repo,
      root,
      createModes: ["other-head"],
      otherHead: "main~1",
    });
    await expect(
      createOrcaProvider({ root: repo, orca: fake }).create({
        branch: BRANCH,
        base: "main",
      }),
    ).rejects.toMatchObject({ exitCode: 3 });
    expect(hasBranch(repo, ORCA_BRANCH)).toBe(true);
    expect(hasBranch(repo, BRANCH)).toBe(false);
    expect(fake.removed).toEqual([]);
  });

  it("worktree-provider-orca-git AC-3 an exact-name branch with own commits is refused with exit 3", async () => {
    const { repo, fake } = setup({ createModes: ["exact-name-own-commit"] });
    await expect(
      createOrcaProvider({ root: repo, orca: fake }).create({
        branch: BRANCH,
        base: "main",
      }),
    ).rejects.toMatchObject({ exitCode: 3 });
    expect(hasBranch(repo, BRANCH)).toBe(true);
    expect(fake.removed).toEqual([]);
  });

  it("worktree-provider-orca-git AC-1 a failed orca create is passed on to the caller as a rejection", async () => {
    const { repo, fake } = setup({ createModes: ["fail"] });
    await expect(
      createOrcaProvider({ root: repo, orca: fake }).create({
        branch: BRANCH,
        base: "main",
      }),
    ).rejects.toThrow(/orca worktree create failed/);
    expect(hasBranch(repo, BRANCH)).toBe(false);
  });
});

describe("orca provider remove and list", () => {
  it("worktree-provider-orca-git AC-5 remove goes through orca after the is-ancestor check", async () => {
    const { repo, fake } = setup();
    const provider = createOrcaProvider({ root: repo, orca: fake });
    const record = await provider.create({ branch: "fix/x", base: "main" });
    await provider.remove(record, { target: "main" });
    expect(fake.removed).toEqual([record.worktree]);
    expect(existsSync(record.worktree)).toBe(false);
    expect(hasBranch(repo, "fix/x")).toBe(false);
  });

  it("worktree-provider-orca-git AC-5 remove accepts a branch that the target contains after a merge", async () => {
    const { repo, fake } = setup();
    const provider = createOrcaProvider({ root: repo, orca: fake });
    const record = await provider.create({ branch: "fix/x", base: "main" });
    writeFiles(record.worktree, { "work.txt": "work\n" });
    gitSync(record.worktree, "add", "-A");
    gitSync(record.worktree, "commit", "-q", "-m", "work");
    gitSync(repo, "merge", "-q", "--no-ff", "-m", "merge fix/x", "fix/x");
    await provider.remove(record, { target: "main" });
    expect(fake.removed).toEqual([record.worktree]);
    expect(hasBranch(repo, "fix/x")).toBe(false);
  });

  it("worktree-provider-orca-git EC-3 a branch with own commits that the target does not contain is refused with exit 3 and kept", async () => {
    const { repo, fake } = setup();
    const provider = createOrcaProvider({ root: repo, orca: fake });
    const record = await provider.create({ branch: "fix/x", base: "main" });
    writeFiles(record.worktree, { "work.txt": "work\n" });
    gitSync(record.worktree, "add", "-A");
    gitSync(record.worktree, "commit", "-q", "-m", "work");
    await expect(
      provider.remove(record, { target: "main" }),
    ).rejects.toMatchObject({ exitCode: 3 });
    expect(fake.removed).toEqual([]);
    expect(existsSync(record.worktree)).toBe(true);
    expect(hasBranch(repo, "fix/x")).toBe(true);
  });

  it("worktree-provider-orca-git AC-5 list returns the worktrees that orca reports", async () => {
    const { repo, fake } = setup();
    const provider = createOrcaProvider({ root: repo, orca: fake });
    const record = await provider.create({ branch: "fix/x", base: "main" });
    const entries = await provider.list();
    expect(entries).toContainEqual({
      path: record.worktree,
      branch: "fix/x",
      head: record.base_commit,
    });
  });
});
