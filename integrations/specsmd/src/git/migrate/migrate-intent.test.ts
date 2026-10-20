// EN: Tests of story git-block-migration (AC-2, EC-2, EC-6) and of the property "only the bytes of the block change"
// EN: (AC-2, AC-3): `aidlc-git migrate` rewrites the `git:` block of `requirements.md` to schema `aidlc-git-state/v2`
// EN: with `target_branch` taken from the old `base_branch` (the project `target_branch` when it is empty), drops the
// EN: stage keys, keeps keys absent before absent, and leaves the other frontmatter keys and the body byte-identical.
// EN: Fixtures use the block shapes of the memory bank of this project. Temporary repositories with a bare remote.
// RU: Тесты истории git-block-migration (AC-2, EC-2, EC-6) и свойства «меняются только байты блока» (AC-2, AC-3):
// RU: `aidlc-git migrate` переписывает блок `git:` файла `requirements.md` на схему `aidlc-git-state/v2` с
// RU: `target_branch` из старого `base_branch` (из `target_branch` проекта, если он пуст), удаляет ключи стадий,
// RU: не добавляет отсутствовавшие ключи и оставляет остальные ключи frontmatter и тело байт в байт. Фикстуры
// RU: используют формы блоков memory bank этого проекта. Временные репозитории с bare-remote.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import { assertProperty, headOf, porcelain } from "../test-helpers.js";
import {
  CURRENT_TOPIC,
  PROJECT_TARGET,
  STATE_V2,
  allStageKeysBlock,
  blockOf,
  boltPath,
  currentIntentBlock,
  historicalMerge,
  intentText,
  makeMigrationRepo,
  migrate,
  noWorktreeBlock,
  oldWorkBranch,
  outsideBlock,
  recordFiles,
  requirementsPath,
  textOf,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SCOPE_INTENT = "gate-stability-scope-e4146226";
const WORKFLOW_INTENT = "git-workflow-87d7fac1";
const REJECT_INTENT = "gate-checkpoint-reject-eaffd9bd";
const CURRENT_INTENT = "parallelisation-44ef99e2";

// EN: Migrates a tree that holds `files` (committed) and returns the repository; the run must exit 0.
// RU: Мигрирует дерево с закоммиченными `files` и возвращает репозиторий; запуск должен завершиться с кодом 0.
async function migrated(
  files: (repo: string) => Record<string, string>,
): Promise<{ repo: string; before: Record<string, string>; head: string }> {
  const { repo } = makeMigrationRepo();
  const written = files(repo);
  const head = recordFiles(repo, written);
  const run = await migrate(repo);
  expect(run.code, run.err).toBe(0);
  return { repo, before: written, head };
}

describe("migration of v1 intent blocks", () => {
  it("git-block-migration#AC-2 a block with every stage key and the providers (gate-stability-scope-e4146226) becomes schema, topic_branch, target_branch from base_branch, topic_worktree and provider, and the rest of requirements.md is byte-identical", async () => {
    const path = requirementsPath(SCOPE_INTENT);
    const { repo, before, head } = await migrated(() => ({
      [path]: intentText(SCOPE_INTENT, {
        git: allStageKeysBlock("fix/gate-stability-scope", SCOPE_INTENT),
      }),
    }));
    const block = blockOf(repo, path);
    expect(Object.keys(block)).toEqual([
      "schema",
      "topic_branch",
      "target_branch",
      "topic_worktree",
      "provider",
    ]);
    expect(block).toEqual({
      schema: STATE_V2,
      topic_branch: "fix/gate-stability-scope",
      target_branch: "dev",
      topic_worktree: "/work/fix-gate-stability-scope",
      provider: "git",
    });
    expect(outsideBlock(textOf(repo, path))).toBe(
      outsideBlock(before[path] ?? ""),
    );
    // EN: The command writes the work tree only and does not commit.
    // RU: Команда пишет только рабочее дерево и не коммитит.
    expect(headOf(repo)).toBe(head);
    expect(porcelain(repo)).toBe(` M ${path}`);
  });

  it("git-block-migration#AC-2 a block without topic_worktree and provider (git-workflow-87d7fac1) becomes schema, topic_branch and target_branch only: keys absent before stay absent", async () => {
    const path = requirementsPath(WORKFLOW_INTENT);
    const { repo, before } = await migrated(() => ({
      [path]: intentText(WORKFLOW_INTENT, {
        git: noWorktreeBlock("feature/git-workflow", WORKFLOW_INTENT),
      }),
    }));
    const block = blockOf(repo, path);
    expect(Object.keys(block)).toEqual([
      "schema",
      "topic_branch",
      "target_branch",
    ]);
    expect(block).toEqual({
      schema: STATE_V2,
      topic_branch: "feature/git-workflow",
      target_branch: "dev",
    });
    expect(outsideBlock(textOf(repo, path))).toBe(
      outsideBlock(before[path] ?? ""),
    );
  });

  it("git-block-migration#AC-2 a block without provider (gate-checkpoint-reject-eaffd9bd) becomes schema, topic_branch, target_branch and topic_worktree without a provider key", async () => {
    const path = requirementsPath(REJECT_INTENT);
    const { repo, before } = await migrated(() => ({
      [path]: intentText(REJECT_INTENT, {
        git: [
          "  topic_branch: fix/gate-checkpoint-reject",
          "  base_branch: dev",
          "  topic_worktree: workspaces/Clodus/fix-gate-checkpoint-reject",
          `  inception_branch: fix/gate-checkpoint-reject--inception--${REJECT_INTENT}`,
          "  operations_branch: null",
        ],
      }),
    }));
    const block = blockOf(repo, path);
    expect(Object.keys(block)).toEqual([
      "schema",
      "topic_branch",
      "target_branch",
      "topic_worktree",
    ]);
    expect(block).toEqual({
      schema: STATE_V2,
      topic_branch: "fix/gate-checkpoint-reject",
      target_branch: "dev",
      topic_worktree: "workspaces/Clodus/fix-gate-checkpoint-reject",
    });
    expect(outsideBlock(textOf(repo, path))).toBe(
      outsideBlock(before[path] ?? ""),
    );
  });

  it("git-block-migration#AC-2 a block with base_branch main keeps main as target_branch, not the project target_branch", async () => {
    const path = requirementsPath("hotfix-login-0a0b0c0d");
    const { repo } = await migrated(() => ({
      [path]: intentText("hotfix-login-0a0b0c0d", {
        git: [
          "  topic_branch: hotfix/login",
          "  base_branch: main",
          "  topic_worktree: /work/hotfix-login",
          "  inception_branch: null",
          "  operations_branch: null",
          "  provider: git",
        ],
      }),
    }));
    expect(blockOf(repo, path)["target_branch"]).toBe("main");
  });
});

describe("edge cases of the intent block migration", () => {
  it("git-block-migration#EC-2 a block with base_branch set to an empty string gets the project target_branch", async () => {
    const path = requirementsPath("empty-base-1a1a1a1a");
    const { repo, before } = await migrated(() => ({
      [path]: intentText("empty-base-1a1a1a1a", {
        git: [
          "  topic_branch: feature/empty-base",
          '  base_branch: ""',
          "  topic_worktree: /work/feature-empty-base",
          "  inception_branch: null",
        ],
      }),
    }));
    expect(blockOf(repo, path)).toEqual({
      schema: STATE_V2,
      topic_branch: "feature/empty-base",
      target_branch: PROJECT_TARGET,
      topic_worktree: "/work/feature-empty-base",
    });
    expect(outsideBlock(textOf(repo, path))).toBe(
      outsideBlock(before[path] ?? ""),
    );
  });

  it("git-block-migration#EC-2 a block with base_branch without a value gets the project target_branch", async () => {
    const path = requirementsPath("no-base-2b2b2b2b");
    const { repo } = await migrated(() => ({
      [path]: intentText("no-base-2b2b2b2b", {
        git: [
          "  topic_branch: feature/no-base",
          "  base_branch:",
          "  topic_worktree: /work/feature-no-base",
        ],
      }),
    }));
    expect(blockOf(repo, path)).toEqual({
      schema: STATE_V2,
      topic_branch: "feature/no-base",
      target_branch: PROJECT_TARGET,
      topic_worktree: "/work/feature-no-base",
    });
  });

  it("git-block-migration#EC-6 the intent of the current topic branch (v1 block with inception_branch null) is migrated like the others", async () => {
    const path = requirementsPath(CURRENT_INTENT);
    const { repo, before } = await migrated((root) => ({
      [path]: intentText(CURRENT_INTENT, {
        status: "inception-complete",
        extra: ["autonomy: autonomous"],
        git: currentIntentBlock(CURRENT_TOPIC, root),
      }),
    }));
    const block = blockOf(repo, path);
    expect(Object.keys(block)).toEqual([
      "schema",
      "topic_branch",
      "target_branch",
      "topic_worktree",
    ]);
    expect(block).toEqual({
      schema: STATE_V2,
      topic_branch: CURRENT_TOPIC,
      target_branch: "dev",
      topic_worktree: repo,
    });
    expect(outsideBlock(textOf(repo, path))).toBe(
      outsideBlock(before[path] ?? ""),
    );
    expect(gitSync(repo, "symbolic-ref", "--short", "HEAD")).toBe(
      CURRENT_TOPIC,
    );
  });
});

// EN: Frontmatter lines that a record may hold besides its block; each is written verbatim.
// RU: Строки frontmatter, которые запись может содержать кроме блока; каждая пишется как есть.
const EXTRA_LINES: readonly (readonly string[])[] = [
  ["autonomy: autonomous"],
  ['completed: "2026-10-11T23:55:12Z"'],
  ["stories:", "  - first-story", "  - second-story"],
  ["requires_bolts: []"],
  ["complexity:", "  avg_complexity: 2", "  testing_scope: 2"],
  ["note: kept"],
  ["executor: sonnet"],
];

const BODIES = [
  "\n# Title\n\nPlain body.\n",
  "\n# Title\n\nA line with a trailing space \n\n- item\n",
  "\nNo heading, `code` and **bold**.\n\n\n",
];

const INTENT_KEYS = [
  "  inception_branch: feature/p--inception--prop-intent-1a2b3c4d",
  "  inception_worktree: /work/p-inception",
  "  inception_provider: git",
  "  inception_integrated_commit: c040a488e881702ec60a4969ae717191c00df90a",
  "  operations_branch: null",
  "  operations_worktree: null",
  "  operations_provider: orca",
  "  operations_integrated_commit: null",
];

describe("the migration changes only the bytes of the block", () => {
  it("git-block-migration#AC-2 git-block-migration#AC-3 property: for any requirements.md and bolt.md with a git block, the bytes before and after the block are identical after migrate", async () => {
    const { repo, base } = makeMigrationRepo();
    const intent = "prop-intent-1a2b3c4d";
    const bolt = "prop-bolt-1a2b3c4d";
    const branch = oldWorkBranch("feature/p", "prop-bolt", intent);
    const merge = historicalMerge(repo, intent, bolt, branch);
    const start = headOf(repo);
    const frontmatter = (
      head: readonly string[],
      extra: readonly (readonly string[])[],
      block: readonly string[],
      after: boolean,
      body: string,
    ): string =>
      [
        "---",
        ...head,
        ...(after ? [] : extra.flat()),
        "git:",
        ...block,
        ...(after ? extra.flat() : []),
        "---",
        body,
      ].join("\n");
    const once = async (
      extra: readonly (readonly string[])[],
      intentKeys: readonly string[],
      workBranch: boolean,
      after: boolean,
      body: string,
    ): Promise<void> => {
      gitSync(repo, "reset", "-q", "--hard", start);
      const intentFile = frontmatter(
        [`intent: ${intent}`, "phase: inception", "status: complete"],
        extra,
        [
          "  topic_branch: feature/p",
          "  base_branch: dev",
          "  topic_worktree: /work/feature-p",
          ...intentKeys,
          "  provider: git",
        ],
        after,
        body,
      );
      const boltFile = frontmatter(
        [`id: ${bolt}`, "unit: core", `intent: ${intent}`, "status: complete"],
        extra,
        [
          "  provider: orca",
          `  branch: ${branch}`,
          "  worktree: /work/p-bolt",
          `  base_commit: ${base}`,
          `  integrated_commit: ${merge}`,
          ...(workBranch ? [`  work_branch: ${branch}`] : []),
        ],
        after,
        body,
      );
      recordFiles(repo, {
        [requirementsPath(intent)]: intentFile,
        [boltPath(bolt)]: boltFile,
      });
      const run = await migrate(repo);
      expect(run.code, run.err).toBe(0);
      expect(outsideBlock(textOf(repo, requirementsPath(intent)))).toBe(
        outsideBlock(intentFile),
      );
      expect(outsideBlock(textOf(repo, boltPath(bolt)))).toBe(
        outsideBlock(boltFile),
      );
      expect(blockOf(repo, requirementsPath(intent))).toEqual({
        schema: STATE_V2,
        topic_branch: "feature/p",
        target_branch: "dev",
        topic_worktree: "/work/feature-p",
        provider: "git",
      });
      expect(blockOf(repo, boltPath(bolt))).toEqual({
        schema: STATE_V2,
        provider: "orca",
        branch,
        worktree: "/work/p-bolt",
        base_commit: base,
      });
    };
    // EN: A plain example first, so a missing command is reported as itself.
    // RU: Сначала простой пример, чтобы отсутствующая команда сообщалась как есть.
    await once([], INTENT_KEYS, true, false, BODIES[0] ?? "");
    await assertProperty(
      fc.asyncProperty(
        fc.subarray([...EXTRA_LINES]),
        fc.subarray(INTENT_KEYS),
        fc.boolean(),
        fc.boolean(),
        fc.constantFrom(...BODIES),
        once,
      ),
      { numRuns: 12 },
    );
  });
});
