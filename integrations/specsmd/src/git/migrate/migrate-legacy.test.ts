// EN: Tests of story git-block-migration (AC-4, EC-5): `aidlc-git migrate` gives every intent without a `git:` block
// EN: the block `{schema, topic_branch: null, target_branch: <project target_branch>, topic_worktree: null}` and every
// EN: complete bolt without a block `{schema, provider: null, branch: null, worktree: null, base_commit: null}`; a bolt
// EN: that was never started gets no block. A complete bolt without an integration in git and without an old
// EN: `integrated_commit` is migrated and listed as "not integrated". Temporary repositories with a bare remote.
// RU: Тесты истории git-block-migration (AC-4, EC-5): `aidlc-git migrate` дает каждому интенту без блока `git:` блок
// RU: `{schema, topic_branch: null, target_branch: <target_branch проекта>, topic_worktree: null}` и каждому
// RU: завершенному болту без блока `{schema, provider: null, branch: null, worktree: null, base_commit: null}`; болт,
// RU: который не запускался, блока не получает. Завершенный болт без интеграции в git и без старого `integrated_commit`
// RU: мигрируется и указывается как "not integrated". Временные репозитории с bare-remote.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { runGitCli } from "../test-helpers.js";
import {
  PROJECT_TARGET,
  STATE_V2,
  blockOf,
  boltPath,
  boltText,
  hasBlock,
  historicalMerge,
  intentText,
  linesWith,
  makeMigrationRepo,
  migrate,
  migrationResult,
  oldWorkBranch,
  outsideBlock,
  recordFiles,
  requirementsPath,
  textOf,
  v1BoltBlock,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const LEGACY_INTENT = "verification-agents";
const OPEN_INTENT = "model-selection";
const LEGACY_BOLT = "verification-core";
const NULL_INTENT_BLOCK = {
  schema: STATE_V2,
  topic_branch: null,
  target_branch: PROJECT_TARGET,
  topic_worktree: null,
};
const NULL_BOLT_BLOCK = {
  schema: STATE_V2,
  provider: null,
  branch: null,
  worktree: null,
  base_commit: null,
};

describe("intents and bolts without a git block", () => {
  it("git-block-migration#AC-4 a complete intent without a git block gets schema, topic_branch null, the project target_branch and topic_worktree null; the rest of requirements.md is byte-identical", async () => {
    const { repo } = makeMigrationRepo();
    const path = requirementsPath(LEGACY_INTENT);
    const before = intentText(LEGACY_INTENT);
    recordFiles(repo, { [path]: before });
    const run = await migrate(repo);
    expect(run.code, run.err).toBe(0);
    const block = blockOf(repo, path);
    expect(Object.keys(block)).toEqual([
      "schema",
      "topic_branch",
      "target_branch",
      "topic_worktree",
    ]);
    expect(block).toEqual(NULL_INTENT_BLOCK);
    expect(outsideBlock(textOf(repo, path))).toBe(before);
  });

  it("git-block-migration#AC-4 an intent without a git block in status units-defined gets the same null block", async () => {
    const { repo } = makeMigrationRepo();
    const path = requirementsPath(OPEN_INTENT);
    const before = intentText(OPEN_INTENT, { status: "units-defined" });
    recordFiles(repo, { [path]: before });
    const run = await migrate(repo);
    expect(run.code, run.err).toBe(0);
    expect(blockOf(repo, path)).toEqual(NULL_INTENT_BLOCK);
    expect(outsideBlock(textOf(repo, path))).toBe(before);
  });

  it("git-block-migration#AC-4 a complete bolt without a git block gets schema with provider, branch, worktree and base_commit null; the rest of bolt.md is byte-identical", async () => {
    const { repo } = makeMigrationRepo();
    historicalMerge(
      repo,
      LEGACY_INTENT,
      LEGACY_BOLT,
      oldWorkBranch("feature/verification", "verification-core", LEGACY_INTENT),
    );
    const path = boltPath(LEGACY_BOLT);
    const before = boltText(LEGACY_BOLT, LEGACY_INTENT);
    recordFiles(repo, {
      [requirementsPath(LEGACY_INTENT)]: intentText(LEGACY_INTENT),
      [path]: before,
    });
    const run = await migrate(repo);
    expect(run.code, run.err).toBe(0);
    const block = blockOf(repo, path);
    expect(Object.keys(block)).toEqual([
      "schema",
      "provider",
      "branch",
      "worktree",
      "base_commit",
    ]);
    expect(block).toEqual(NULL_BOLT_BLOCK);
    expect(outsideBlock(textOf(repo, path))).toBe(before);
  });

  it("git-block-migration#AC-4 a planned bolt that was never started and an in-progress bolt without a block get no block and stay byte-identical", async () => {
    const { repo } = makeMigrationRepo();
    const planned = boltPath("core-planned-3c3c3c3c");
    const running = boltPath("core-running-3c3c3c3c");
    const plannedText = boltText("core-planned-3c3c3c3c", "core-3c3c3c3c", {
      status: "planned",
    });
    const runningText = boltText("core-running-3c3c3c3c", "core-3c3c3c3c", {
      status: "in-progress",
    });
    recordFiles(repo, {
      [requirementsPath("core-3c3c3c3c")]: intentText("core-3c3c3c3c", {
        git: [
          `  schema: ${STATE_V2}`,
          "  topic_branch: feature/parallelisation",
          "  target_branch: dev",
          `  topic_worktree: ${repo}`,
        ],
      }),
      [planned]: plannedText,
      [running]: runningText,
    });
    const run = await runGitCli(repo, ["migrate", "--json"]);
    expect(run.code, run.err).toBe(0);
    expect(hasBlock(repo, planned)).toBe(false);
    expect(hasBlock(repo, running)).toBe(false);
    expect(textOf(repo, planned)).toBe(plannedText);
    expect(textOf(repo, running)).toBe(runningText);
    expect(migrationResult(run).files.map((file) => file.path)).toEqual([]);
  });
});

describe("complete bolts without an integration", () => {
  it("git-block-migration#EC-5 a complete bolt without a block and without any derivable integration is migrated and listed as not integrated", async () => {
    const { repo } = makeMigrationRepo();
    const path = boltPath(LEGACY_BOLT);
    recordFiles(repo, {
      [requirementsPath(LEGACY_INTENT)]: intentText(LEGACY_INTENT),
      [path]: boltText(LEGACY_BOLT, LEGACY_INTENT),
    });
    const json = await runGitCli(repo, ["migrate", "--dry-run", "--json"]);
    expect(json.code, json.err).toBe(0);
    expect(migrationResult(json).not_integrated).toEqual([LEGACY_BOLT]);
    const run = await migrate(repo);
    expect(run.code, run.err).toBe(0);
    expect(linesWith(run.out, `not integrated: ${LEGACY_BOLT}`)).toHaveLength(
      1,
    );
    expect(blockOf(repo, path)).toEqual(NULL_BOLT_BLOCK);
  });

  it("git-block-migration#EC-5 a complete bolt with a v1 block whose integrated_commit is null and without any derivable integration is migrated and listed as not integrated", async () => {
    const { repo, base } = makeMigrationRepo();
    const bolt = "core-lost-4d4d4d4d";
    const branch = oldWorkBranch("feature/lost", "core-lost", "lost-4d4d4d4d");
    const path = boltPath(bolt);
    recordFiles(repo, {
      [path]: boltText(bolt, "lost-4d4d4d4d", {
        git: v1BoltBlock({ branch, base, integrated: null, provider: "git" }),
      }),
    });
    const run = await runGitCli(repo, ["migrate", "--json"]);
    expect(run.code, run.err).toBe(0);
    const result = migrationResult(run);
    expect(result.not_integrated).toEqual([bolt]);
    expect(result.files.map((file) => file.path)).toEqual([path]);
    expect(blockOf(repo, path)).toEqual({
      schema: STATE_V2,
      provider: "git",
      branch,
      worktree: `/work/${branch.replaceAll("/", "-")}`,
      base_commit: base,
    });
  });

  it("git-block-migration#EC-5 a complete bolt with a historical integrate bolt merge is not listed as not integrated", async () => {
    const { repo } = makeMigrationRepo();
    historicalMerge(
      repo,
      LEGACY_INTENT,
      LEGACY_BOLT,
      oldWorkBranch("feature/verification", "verification-core", LEGACY_INTENT),
    );
    recordFiles(repo, {
      [requirementsPath(LEGACY_INTENT)]: intentText(LEGACY_INTENT),
      [boltPath(LEGACY_BOLT)]: boltText(LEGACY_BOLT, LEGACY_INTENT),
    });
    const run = await runGitCli(repo, ["migrate", "--json"]);
    expect(run.code, run.err).toBe(0);
    expect(migrationResult(run).not_integrated).toEqual([]);
  });
});
