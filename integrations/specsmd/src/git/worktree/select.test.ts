// EN: Tests of provider selection and of the provider lookup for removal (worktree-provider-orca-git AC-1, AC-4, AC-5).
// RU: Тесты выбора провайдера и поиска провайдера для удаления (worktree-provider-orca-git AC-1, AC-4, AC-5).
import { existsSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import { DEFAULT_GIT_CONFIG, type GitConfig } from "../config/config.js";
import {
  hasBranch,
  makeRealTempDir,
  makeRepoWithRemote,
} from "../test-helpers.js";
import { providerFor, selectProvider } from "./select.js";
import { FakeOrca, type FakeOrcaOptions } from "./test-helpers.js";

afterEach(cleanupTempDirs);

function setup(
  provider: GitConfig["worktree_provider"],
  orcaOptions: Partial<FakeOrcaOptions> = {},
  worktreeRoot: string | null = null,
): { repo: string; config: GitConfig; orca: FakeOrca } {
  const { repo } = makeRepoWithRemote();
  const orca = new FakeOrca({
    repo,
    root: makeRealTempDir("aidlc-orca-"),
    ...orcaOptions,
  });
  return {
    repo,
    config: {
      ...DEFAULT_GIT_CONFIG,
      worktree_provider: provider,
      worktree_root: worktreeRoot,
    },
    orca,
  };
}

describe("selectProvider", () => {
  it("worktree-provider-orca-git AC-1 worktree_provider orca with a reachable runtime selects the Orca provider without a fallback", async () => {
    const { repo, config, orca } = setup("orca");
    const selected = await selectProvider({ config, orca, root: repo });
    expect(selected.provider.name).toBe("orca");
    expect(selected.fallback).toBeUndefined();
    expect(orca.calls).toEqual([{ method: "status" }]);
  });

  it("worktree-provider-orca-git AC-4 an unreachable runtime selects the git provider and the fallback reason names the runtime reason", async () => {
    const { repo, config, orca } = setup("orca", {
      reachable: false,
      reason: "the Orca app is not running",
    });
    const selected = await selectProvider({ config, orca, root: repo });
    expect(selected.provider.name).toBe("git");
    expect(selected.fallback).toContain("the Orca app is not running");
  });

  it("worktree-provider-orca-git AC-4 a failing status check selects the git provider and the fallback reason carries the error", async () => {
    const { repo, config, orca } = setup("orca", {
      statusError: "cannot start orca",
    });
    const selected = await selectProvider({ config, orca, root: repo });
    expect(selected.provider.name).toBe("git");
    expect(selected.fallback).toContain("cannot start orca");
  });

  it("worktree-provider-orca-git AC-4 worktree_provider git selects the git provider, names worktree_provider in the reason and does not ask Orca", async () => {
    const { repo, config, orca } = setup("git");
    const selected = await selectProvider({ config, orca, root: repo });
    expect(selected.provider.name).toBe("git");
    expect(selected.fallback).toContain("worktree_provider");
    expect(orca.calls).toEqual([]);
  });

  it("worktree-provider-orca-git AC-4 the git provider creates the worktree in the parent directory of the repository when worktree_root is null", async () => {
    const { repo: original, config, orca } = setup("git");
    // EN: The repository moves below its own temporary parent, so the sibling worktree is cleaned up with it.
    // RU: Репозиторий переносится в собственный временный родительский каталог, поэтому соседний worktree удаляется вместе с ним.
    const parent = makeRealTempDir("aidlc-parent-");
    const repo = join(parent, "repo");
    renameSync(original, repo);
    const { provider } = await selectProvider({ config, orca, root: repo });
    const record = await provider.create({ branch: "fix/x", base: "main" });
    expect(dirname(repo)).toBe(parent);
    expect(record.worktree).toBe(join(parent, "fix-x"));
    expect(existsSync(record.worktree)).toBe(true);
  });

  it("worktree-provider-orca-git AC-4 the git provider creates the worktree in worktree_root when it is set", async () => {
    const root = makeRealTempDir("aidlc-wtroot-");
    const { repo, config, orca } = setup("git", {}, root);
    const { provider } = await selectProvider({ config, orca, root: repo });
    const record = await provider.create({ branch: "fix/x", base: "main" });
    expect(record.worktree).toBe(join(root, "fix-x"));
  });
});

describe("providerFor", () => {
  it("worktree-provider-orca-git AC-5 a worktree recorded by orca is removed by the Orca provider although the configuration says git", async () => {
    const { repo, config, orca } = setup("orca");
    const { provider } = await selectProvider({ config, orca, root: repo });
    const record = await provider.create({ branch: "fix/x", base: "main" });
    expect(record.provider).toBe("orca");
    const remover = providerFor(record.provider, {
      config: { ...config, worktree_provider: "git" },
      orca,
      root: repo,
    });
    expect(remover.name).toBe("orca");
    await remover.remove(record, { target: "main" });
    expect(orca.removed).toEqual([record.worktree]);
    expect(existsSync(record.worktree)).toBe(false);
    expect(hasBranch(repo, "fix/x")).toBe(false);
  });

  it("worktree-provider-orca-git AC-5 a worktree recorded by git is removed by the git provider although the configuration says orca", async () => {
    const { repo, config, orca } = setup("git");
    const { provider } = await selectProvider({ config, orca, root: repo });
    const record = await provider.create({ branch: "fix/x", base: "main" });
    expect(record.provider).toBe("git");
    const remover = providerFor(record.provider, {
      config: { ...config, worktree_provider: "orca" },
      orca,
      root: repo,
    });
    expect(remover.name).toBe("git");
    await remover.remove(record, { target: "main" });
    expect(orca.removed).toEqual([]);
    expect(existsSync(record.worktree)).toBe(false);
    expect(gitSync(repo, "worktree", "list", "--porcelain")).not.toContain(
      record.worktree,
    );
  });
});
