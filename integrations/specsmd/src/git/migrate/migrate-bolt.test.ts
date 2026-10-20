// EN: Tests of story git-block-migration (AC-3): `aidlc-git migrate` rewrites the `git:` block of `bolt.md` to
// EN: `{schema: aidlc-git-state/v2, provider, branch, worktree, base_commit}`, dropping `integrated_commit` and a
// EN: `work_branch` of the block, when the recorded `integrated_commit` equals the integration derived from git (a
// EN: historical `integrate bolt` merge or a trailer merge); the rest of the file is byte-identical. Temporary
// EN: repositories with a bare remote and real merges.
// RU: Тесты истории git-block-migration (AC-3): `aidlc-git migrate` переписывает блок `git:` файла `bolt.md` в
// RU: `{schema: aidlc-git-state/v2, provider, branch, worktree, base_commit}`, удаляя `integrated_commit` и
// RU: `work_branch` блока, если записанный `integrated_commit` равен интеграции, выведенной из git (историческое
// RU: слияние `integrate bolt` или слияние с трейлерами); остальной файл совпадает байт в байт. Временные
// RU: репозитории с bare-remote и настоящими слияниями.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  STATE_V2,
  blockOf,
  boltPath,
  boltText,
  historicalMerge,
  makeMigrationRepo,
  migrate,
  oldWorkBranch,
  outsideBlock,
  recordFiles,
  textOf,
  trailerMergeOf,
  v1BoltBlock,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const OLD_INTENT = "git-workflow-followups-ba4ddd98";
const OLD_BOLT = "bash-guard-hardening-arith-substitution-ba4ddd98";
const OLD_BRANCH = oldWorkBranch(
  "fix/git-workflow-followups",
  "bash-guard-hardening-arith-substitution",
  OLD_INTENT,
);
const NEW_INTENT = "parallelisation-44ef99e2";
const NEW_BOLT = "git-model-integration-44ef99e2";

const V2_KEYS = ["schema", "provider", "branch", "worktree", "base_commit"];

describe("migration of v1 bolt blocks", () => {
  it("git-block-migration#AC-3 a v1 block whose integrated_commit equals the historical integrate bolt merge becomes schema, provider, branch, worktree and base_commit, and the rest of bolt.md is byte-identical", async () => {
    const { repo, base } = makeMigrationRepo();
    const merge = historicalMerge(repo, OLD_INTENT, OLD_BOLT, OLD_BRANCH);
    const path = boltPath(OLD_BOLT);
    const before = boltText(OLD_BOLT, OLD_INTENT, {
      git: v1BoltBlock({ branch: OLD_BRANCH, base, integrated: merge }),
    });
    recordFiles(repo, { [path]: before });
    const run = await migrate(repo);
    expect(run.code, run.err).toBe(0);
    const block = blockOf(repo, path);
    expect(Object.keys(block)).toEqual(V2_KEYS);
    expect(block).toEqual({
      schema: STATE_V2,
      provider: "orca",
      branch: OLD_BRANCH,
      worktree: `/work/${OLD_BRANCH.replaceAll("/", "-")}`,
      base_commit: base,
    });
    expect(outsideBlock(textOf(repo, path))).toBe(outsideBlock(before));
  });

  it("git-block-migration#AC-3 a v1 block that also holds work_branch loses work_branch and integrated_commit and keeps the other keys", async () => {
    const { repo, base } = makeMigrationRepo();
    const merge = historicalMerge(repo, OLD_INTENT, OLD_BOLT, OLD_BRANCH);
    const path = boltPath(OLD_BOLT);
    const before = boltText(OLD_BOLT, OLD_INTENT, {
      git: v1BoltBlock({
        branch: OLD_BRANCH,
        base,
        integrated: merge,
        workBranch: OLD_BRANCH,
      }),
    });
    recordFiles(repo, { [path]: before });
    const run = await migrate(repo);
    expect(run.code, run.err).toBe(0);
    const block = blockOf(repo, path);
    expect(Object.keys(block)).toEqual(V2_KEYS);
    expect(block["base_commit"]).toBe(base);
    expect(outsideBlock(textOf(repo, path))).toBe(outsideBlock(before));
  });

  it("git-block-migration#AC-3 a work_branch key outside the block (shape of stability-scope-docs-e4146226) is part of the rest of the file and stays byte-identical", async () => {
    const { repo, base } = makeMigrationRepo();
    const merge = historicalMerge(repo, OLD_INTENT, OLD_BOLT, OLD_BRANCH);
    const path = boltPath(OLD_BOLT);
    const before = boltText(OLD_BOLT, OLD_INTENT, {
      workBranch: OLD_BRANCH,
      git: v1BoltBlock({ branch: OLD_BRANCH, base, integrated: merge }),
    });
    recordFiles(repo, { [path]: before });
    const run = await migrate(repo);
    expect(run.code, run.err).toBe(0);
    expect(Object.keys(blockOf(repo, path))).toEqual(V2_KEYS);
    const after = textOf(repo, path);
    expect(outsideBlock(after)).toBe(outsideBlock(before));
    expect(after).toContain(`\nwork_branch: ${OLD_BRANCH}\n`);
  });

  it("git-block-migration#AC-3 a v2 block with a leftover integrated_commit equal to the trailer merge (shape of git-model-integration-44ef99e2) loses integrated_commit and keeps the rest byte-identical", async () => {
    const { repo, base } = makeMigrationRepo();
    const merge = trailerMergeOf(repo, NEW_INTENT, NEW_BOLT);
    const path = boltPath(NEW_BOLT);
    const before = boltText(NEW_BOLT, NEW_INTENT, {
      git: [
        `  schema: ${STATE_V2}`,
        "  provider: orca",
        `  branch: bolt/${NEW_BOLT}`,
        `  worktree: /work/bolt-${NEW_BOLT}`,
        `  base_commit: ${base}`,
        `  integrated_commit: ${merge}`,
      ],
    });
    recordFiles(repo, { [path]: before });
    const run = await migrate(repo);
    expect(run.code, run.err).toBe(0);
    const block = blockOf(repo, path);
    expect(Object.keys(block)).toEqual(V2_KEYS);
    expect(block).toEqual({
      schema: STATE_V2,
      provider: "orca",
      branch: `bolt/${NEW_BOLT}`,
      worktree: `/work/bolt-${NEW_BOLT}`,
      base_commit: base,
    });
    expect(outsideBlock(textOf(repo, path))).toBe(outsideBlock(before));
  });

  it("git-block-migration#AC-3 a v1 block whose integrated_commit equals a trailer merge without the historical branch is migrated the same way", async () => {
    const { repo, base } = makeMigrationRepo();
    const merge = trailerMergeOf(repo, OLD_INTENT, OLD_BOLT);
    const path = boltPath(OLD_BOLT);
    const before = boltText(OLD_BOLT, OLD_INTENT, {
      git: v1BoltBlock({ branch: OLD_BRANCH, base, integrated: merge }),
    });
    recordFiles(repo, { [path]: before });
    const run = await migrate(repo);
    expect(run.code, run.err).toBe(0);
    expect(blockOf(repo, path)).toEqual({
      schema: STATE_V2,
      provider: "orca",
      branch: OLD_BRANCH,
      worktree: `/work/${OLD_BRANCH.replaceAll("/", "-")}`,
      base_commit: base,
    });
    expect(outsideBlock(textOf(repo, path))).toBe(outsideBlock(before));
  });
});
