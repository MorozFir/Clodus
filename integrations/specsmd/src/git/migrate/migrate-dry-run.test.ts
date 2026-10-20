// EN: Tests of story git-block-migration (AC-1, AC-6, EC-1) and of the properties of AC-1 (a dry run leaves
// EN: `git status --porcelain` unchanged) and AC-6 (the migration is idempotent): `aidlc-git migrate --dry-run` lists
// EN: every file that would change with the keys removed and added and writes nothing; a second run on a migrated tree
// EN: changes no file; a v2 block with unknown keys is left unchanged and reported as a warning. Temporary repositories
// EN: with a bare remote and real merges.
// RU: Тесты истории git-block-migration (AC-1, AC-6, EC-1) и свойств AC-1 (пробный запуск не меняет
// RU: `git status --porcelain`) и AC-6 (миграция идемпотентна): `aidlc-git migrate --dry-run` перечисляет каждый файл,
// RU: который изменился бы, с удаляемыми и добавляемыми ключами и ничего не пишет; повторный запуск на мигрированном
// RU: дереве не меняет ни одного файла; блок v2 с неизвестными ключами остается без изменений и сообщается как
// RU: предупреждение. Временные репозитории с bare-remote и настоящими слияниями.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  assertProperty,
  commitAll,
  headOf,
  porcelain,
  runGitCli,
  workTreeFiles,
} from "../test-helpers.js";
import {
  STATE_V2,
  boltPath,
  boltText,
  buildMixedTree,
  fileEntry,
  intentText,
  linesWith,
  makeMigrationRepo,
  migrate,
  migrationResult,
  recordFiles,
  requirementsPath,
  textOf,
  type MixedTree,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const dryRunJson = (repo: string) =>
  runGitCli(repo, ["migrate", "--dry-run", "--json"]);

describe("migrate --dry-run", () => {
  it("git-block-migration#AC-1 the dry run exits 0, lists each file that would change with its kind and the keys removed and added, and git status --porcelain is empty afterwards", async () => {
    const made = makeMigrationRepo();
    const tree = buildMixedTree(made);
    const before = workTreeFiles(made.repo);
    const run = await dryRunJson(made.repo);
    expect(run.code, run.err).toBe(0);
    const result = migrationResult(run);
    expect(result.dry_run).toBe(true);
    expect([...result.files.map((file) => file.path)].sort()).toEqual(
      tree.changes.map((change) => change.path).sort(),
    );
    for (const change of tree.changes) {
      expect(fileEntry(result, change.path), change.path).toEqual(change);
    }
    expect(porcelain(made.repo)).toBe("");
    expect(workTreeFiles(made.repo)).toEqual(before);
  });

  it("git-block-migration#AC-1 the text of the dry run has a line per changed file naming its removed and added keys, no line for an unchanged file and the count of files that would change", async () => {
    const made = makeMigrationRepo();
    const tree = buildMixedTree(made);
    const run = await migrate(made.repo, ["--dry-run"]);
    expect(run.code, run.err).toBe(0);
    for (const change of tree.changes) {
      const lines = linesWith(run.out, change.path);
      expect(lines, change.path).toHaveLength(1);
      for (const key of [...change.removed, ...change.added]) {
        expect(lines[0], `${change.path} ${key}`).toContain(key);
      }
    }
    for (const path of tree.unchanged) {
      expect(linesWith(run.out, path)).toEqual([]);
    }
    expect(run.out).toContain(
      `${String(tree.changes.length)} files would change`,
    );
    expect(porcelain(made.repo)).toBe("");
  });
});

describe("a second migration", () => {
  it("git-block-migration#AC-6 migrate on a migrated and committed tree exits 0 with 0 files changed and every file is byte-identical", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const first = await migrate(made.repo);
    expect(first.code, first.err).toBe(0);
    commitAll(made.repo, "chore(memory-bank): migrate git blocks");
    const before = workTreeFiles(made.repo);
    const head = headOf(made.repo);
    const second = await migrate(made.repo);
    expect(second.code, second.err).toBe(0);
    expect(second.out).toContain("0 files changed");
    expect(workTreeFiles(made.repo)).toEqual(before);
    expect(porcelain(made.repo)).toBe("");
    expect(headOf(made.repo)).toBe(head);
  });

  it("git-block-migration#AC-6 migrate on a migrated tree whose result is not committed yet exits 0 with 0 files changed and every file is byte-identical", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const first = await migrate(made.repo);
    expect(first.code, first.err).toBe(0);
    const before = workTreeFiles(made.repo);
    const second = await runGitCli(made.repo, ["migrate", "--json"]);
    expect(second.code, second.err).toBe(0);
    expect(migrationResult(second).changed).toBe(0);
    expect(migrationResult(second).files).toEqual([]);
    expect(workTreeFiles(made.repo)).toEqual(before);
  });

  it("git-block-migration#AC-6 migrate --dry-run on a migrated tree lists no file", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const first = await migrate(made.repo);
    expect(first.code, first.err).toBe(0);
    commitAll(made.repo, "chore(memory-bank): migrate git blocks");
    const json = await dryRunJson(made.repo);
    expect(json.code, json.err).toBe(0);
    expect(migrationResult(json).files).toEqual([]);
    const text = await migrate(made.repo, ["--dry-run"]);
    expect(text.code, text.err).toBe(0);
    expect(linesWith(text.out, "memory-bank/")).toEqual([]);
  });
});

describe("a v2 block with unknown keys", () => {
  it("git-block-migration#EC-1 a v2 block with an unknown key is left unchanged by migrate and reported as a warning naming the file in the dry run", async () => {
    const made = makeMigrationRepo();
    const path = requirementsPath("odd-keys-5e5e5e5e");
    const text = intentText("odd-keys-5e5e5e5e", {
      git: [
        `  schema: ${STATE_V2}`,
        "  topic_branch: feature/odd",
        "  target_branch: dev",
        "  topic_worktree: /work/feature-odd",
        "  reviewer_note: keep me",
      ],
    });
    recordFiles(made.repo, { [path]: text });
    const dry = await dryRunJson(made.repo);
    expect(dry.code, dry.err).toBe(0);
    const result = migrationResult(dry);
    expect(result.files).toEqual([]);
    expect(result.warnings.filter((item) => item.includes(path))).toHaveLength(
      1,
    );
    const run = await migrate(made.repo);
    expect(run.code, run.err).toBe(0);
    expect(textOf(made.repo, path)).toBe(text);
  });

  it("git-block-migration#EC-1 a bolt.md with a v2 block and an unknown key is left unchanged and warned about in the dry run", async () => {
    const made = makeMigrationRepo();
    const path = boltPath("core-odd-5e5e5e5e");
    const text = boltText("core-odd-5e5e5e5e", "odd-5e5e5e5e", {
      status: "in-progress",
      git: [
        `  schema: ${STATE_V2}`,
        "  provider: git",
        "  branch: bolt/core-odd-5e5e5e5e",
        "  worktree: /work/bolt-core-odd-5e5e5e5e",
        `  base_commit: ${made.base}`,
        "  session_note: kept",
      ],
    });
    recordFiles(made.repo, { [path]: text });
    const dry = await dryRunJson(made.repo);
    expect(dry.code, dry.err).toBe(0);
    expect(
      migrationResult(dry).warnings.filter((item) => item.includes(path)),
    ).toHaveLength(1);
    const run = await migrate(made.repo);
    expect(run.code, run.err).toBe(0);
    expect(textOf(made.repo, path)).toBe(text);
  });
});

// EN: Removes the records named by `drop` from a mixed tree and commits the removal.
// RU: Удаляет из смешанного дерева записи, названные в `drop`, и коммитит удаление.
function dropRecords(repo: string, tree: MixedTree, drop: readonly number[]) {
  const paths = Object.keys(tree.files).filter((_, index) =>
    drop.includes(index),
  );
  if (paths.length > 0) {
    gitSync(repo, "rm", "-q", ...paths);
    commitAll(repo, "docs(memory-bank): drop records");
  }
}

describe("properties of the migration", () => {
  it("git-block-migration#AC-1 property: for any tree, migrate --dry-run exits 0 or 3 and leaves git status --porcelain and every file unchanged", async () => {
    const once = async (
      drop: readonly number[],
      edit: boolean,
      untracked: boolean,
    ): Promise<void> => {
      const made = makeMigrationRepo();
      const tree = buildMixedTree(made);
      dropRecords(made.repo, tree, drop);
      if (edit) {
        const target = Object.keys(tree.files).find(
          (_, index) => !drop.includes(index),
        );
        if (target !== undefined) {
          writeFiles(made.repo, {
            [target]: `${textOf(made.repo, target)}\nlocal edit\n`,
          });
        }
      }
      if (untracked) {
        writeFiles(made.repo, {
          [boltPath("core-new-6f6f6f6f")]: boltText(
            "core-new-6f6f6f6f",
            "new-6f6f6f6f",
            { status: "complete" },
          ),
        });
      }
      const status = porcelain(made.repo);
      const files = workTreeFiles(made.repo);
      const run = await migrate(made.repo, ["--dry-run"]);
      expect([0, 3], run.err).toContain(run.code);
      expect(porcelain(made.repo)).toBe(status);
      expect(workTreeFiles(made.repo)).toEqual(files);
    };
    // EN: A plain example first, so a missing command is reported as itself.
    // RU: Сначала простой пример, чтобы отсутствующая команда сообщалась как есть.
    await once([], true, true);
    await assertProperty(
      fc.asyncProperty(
        fc.subarray([0, 1, 2, 3, 4, 5]),
        fc.boolean(),
        fc.boolean(),
        once,
      ),
      { numRuns: 5 },
    );
  });

  it("git-block-migration#AC-6 property: for any tree T, migrate(migrate(T)) is byte-identical to migrate(T) and migrate --dry-run on migrate(T) lists no file", async () => {
    const once = async (
      drop: readonly number[],
      committed: boolean,
    ): Promise<void> => {
      const made = makeMigrationRepo();
      const tree = buildMixedTree(made);
      dropRecords(made.repo, tree, drop);
      const first = await migrate(made.repo);
      expect(first.code, first.err).toBe(0);
      if (committed && porcelain(made.repo) !== "") {
        commitAll(made.repo, "chore(memory-bank): migrate git blocks");
      }
      const once1 = workTreeFiles(made.repo);
      const second = await migrate(made.repo);
      expect(second.code, second.err).toBe(0);
      expect(workTreeFiles(made.repo)).toEqual(once1);
      const dry = await dryRunJson(made.repo);
      expect(dry.code, dry.err).toBe(0);
      expect(migrationResult(dry).files).toEqual([]);
    };
    await once([], true);
    await assertProperty(
      fc.asyncProperty(fc.subarray([0, 1, 2, 3, 4, 5]), fc.boolean(), once),
      { numRuns: 5 },
    );
  });
});
