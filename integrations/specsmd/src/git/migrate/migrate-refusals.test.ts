// EN: Tests of story git-block-migration (AC-5, AC-8, EC-3, EC-4) and of the property "a refused migration writes
// EN: nothing": `aidlc-git migrate` exits 3 and writes no file when a recorded `integrated_commit` differs from the
// EN: integration derived from git, when a recorded old work branch exists locally and is not an ancestor of `HEAD`,
// EN: when a file to migrate has uncommitted changes, when a frontmatter cannot be parsed and when a `bolt.md` is a
// EN: symbolic link; each refusal names the bolt, branch or file. Temporary repositories with a bare remote.
// RU: Тесты истории git-block-migration (AC-5, AC-8, EC-3, EC-4) и свойства «отклоненная миграция ничего не пишет»:
// RU: `aidlc-git migrate` завершается с кодом 3 и не пишет ни одного файла, если записанный `integrated_commit`
// RU: отличается от интеграции, выведенной из git, если записанная старая рабочая ветка есть локально и не является
// RU: предком `HEAD`, если у мигрируемого файла есть незакоммиченные изменения, если frontmatter не разбирается и если
// RU: `bolt.md` - символическая ссылка; каждый отказ называет болт, ветку или файл. Временные репозитории с bare-remote.
import { rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  assertProperty,
  commitAll,
  porcelain,
  workTreeFiles,
} from "../test-helpers.js";
import {
  MIXED,
  boltPath,
  boltText,
  buildMixedTree,
  historicalMerge,
  intentText,
  makeMigrationRepo,
  migrate,
  oldWorkBranch,
  recordFiles,
  requirementsPath,
  textOf,
  v1BoltBlock,
  type MigrationRepo,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const INTENT = "gate-round-budget-0d16ae8f";
const BOLT = "round-budget-gate-0d16ae8f";
const BRANCH = oldWorkBranch(
  "fix/gate-round-budget",
  "round-budget-gate",
  INTENT,
);
const SECOND = "round-budget-docs-0d16ae8f";
const SECOND_BRANCH = oldWorkBranch(
  "fix/gate-round-budget",
  "round-budget-docs",
  INTENT,
);

interface Snapshot {
  readonly files: Record<string, string>;
  readonly status: string;
  readonly head: string;
}

function snapshot(repo: string): Snapshot {
  return {
    files: workTreeFiles(repo),
    status: porcelain(repo),
    head: gitSync(repo, "rev-parse", "HEAD"),
  };
}

// EN: Exit 3, every fragment named on stdout or stderr, and the work tree, its status and `HEAD` unchanged.
// RU: Код 3, каждый фрагмент назван в stdout или stderr, рабочее дерево, его статус и `HEAD` не изменились.
async function expectRefusal(
  made: MigrationRepo,
  fragments: readonly string[],
  args: readonly string[] = [],
): Promise<void> {
  const before = snapshot(made.repo);
  const run = await migrate(made.repo, args);
  expect(run.code, run.err).toBe(3);
  for (const fragment of fragments) {
    expect(`${run.out}${run.err}`, fragment).toContain(fragment);
  }
  expect(snapshot(made.repo)).toEqual(before);
}

// EN: The mixed tree plus the bolt `BOLT` with a v1 block that records `integrated`.
// RU: Смешанное дерево и болт `BOLT` с блоком v1, записывающим `integrated`.
function withRecordedBolt(
  made: MigrationRepo,
  integrated: (merge: string) => string,
  options: { merged?: boolean } = {},
): void {
  buildMixedTree(made);
  const merge =
    options.merged === false
      ? made.base
      : historicalMerge(made.repo, INTENT, BOLT, BRANCH);
  recordFiles(made.repo, {
    [boltPath(BOLT)]: boltText(BOLT, INTENT, {
      git: v1BoltBlock({
        branch: BRANCH,
        base: made.base,
        integrated: integrated(merge),
      }),
    }),
  });
}

describe("the integration check of the migration", () => {
  it("git-block-migration#AC-5 a recorded integrated_commit that differs from the historical integrate bolt merge exits 3 naming the bolt and writes nothing", async () => {
    const made = makeMigrationRepo();
    withRecordedBolt(made, () => made.base);
    await expectRefusal(made, [BOLT]);
  });

  it("git-block-migration#AC-5 a recorded integrated_commit without any integration derivable from git exits 3 naming the bolt and writes nothing", async () => {
    const made = makeMigrationRepo();
    withRecordedBolt(made, () => made.base, { merged: false });
    await expectRefusal(made, [BOLT]);
  });

  it("git-block-migration#AC-5 a recorded old work branch of a complete bolt that exists locally and is not an ancestor of HEAD exits 3 naming the branch and writes nothing", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const merge = historicalMerge(made.repo, INTENT, BOLT, BRANCH, {
      keep: true,
    });
    gitSync(made.repo, "checkout", "-q", BRANCH);
    writeFiles(made.repo, { "src/late.ts": "export const late = 1;\n" });
    commitAll(made.repo, "feat(core): late work after the integration");
    gitSync(made.repo, "checkout", "-q", "feature/parallelisation");
    recordFiles(made.repo, {
      [boltPath(BOLT)]: boltText(BOLT, INTENT, {
        git: v1BoltBlock({
          branch: BRANCH,
          base: made.base,
          integrated: merge,
        }),
      }),
    });
    await expectRefusal(made, [BRANCH]);
  });

  it("git-block-migration#AC-5 a recorded old work branch that is an ancestor of HEAD does not refuse the migration", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const merge = historicalMerge(made.repo, INTENT, BOLT, BRANCH, {
      keep: true,
    });
    recordFiles(made.repo, {
      [boltPath(BOLT)]: boltText(BOLT, INTENT, {
        git: v1BoltBlock({
          branch: BRANCH,
          base: made.base,
          integrated: merge,
        }),
      }),
    });
    const run = await migrate(made.repo);
    expect(run.code, run.err).toBe(0);
  });

  it("git-block-migration#AC-5 two bolts with a wrong integrated_commit and an unmerged old work branch are all listed in one refusal and nothing is written", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const merge = historicalMerge(made.repo, INTENT, BOLT, BRANCH);
    historicalMerge(made.repo, INTENT, SECOND, SECOND_BRANCH);
    const third = "round-budget-extra-0d16ae8f";
    const thirdBranch = oldWorkBranch(
      "fix/gate-round-budget",
      "round-budget-extra",
      INTENT,
    );
    gitSync(made.repo, "branch", thirdBranch, made.base);
    gitSync(made.repo, "checkout", "-q", thirdBranch);
    writeFiles(made.repo, { "src/extra.ts": "export const extra = 1;\n" });
    commitAll(made.repo, "feat(core): unmerged work");
    gitSync(made.repo, "checkout", "-q", "feature/parallelisation");
    recordFiles(made.repo, {
      [boltPath(BOLT)]: boltText(BOLT, INTENT, {
        git: v1BoltBlock({
          branch: BRANCH,
          base: made.base,
          integrated: made.base,
        }),
      }),
      [boltPath(SECOND)]: boltText(SECOND, INTENT, {
        git: v1BoltBlock({
          branch: SECOND_BRANCH,
          base: made.base,
          integrated: merge,
        }),
      }),
      [boltPath(third)]: boltText(third, INTENT, {
        git: v1BoltBlock({
          branch: thirdBranch,
          base: made.base,
          integrated: null,
        }),
      }),
    });
    await expectRefusal(made, [BOLT, SECOND, thirdBranch]);
  });

  it("git-block-migration#AC-5 the dry run refuses a wrong integrated_commit with exit 3 as well", async () => {
    const made = makeMigrationRepo();
    withRecordedBolt(made, () => made.base);
    await expectRefusal(made, [BOLT], ["--dry-run"]);
  });
});

describe("uncommitted files to migrate", () => {
  it("git-block-migration#AC-8 a modified requirements.md that would change exits 3 naming it and writes nothing", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const path = requirementsPath(MIXED.scopeIntent);
    writeFiles(made.repo, { [path]: `${textOf(made.repo, path)}local edit\n` });
    await expectRefusal(made, [path]);
  });

  it("git-block-migration#AC-8 a staged bolt.md and an untracked bolt.md that would change exit 3 naming both and write nothing", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const staged = boltPath(MIXED.legacyBolt);
    writeFiles(made.repo, {
      [staged]: `${textOf(made.repo, staged)}staged edit\n`,
    });
    gitSync(made.repo, "add", staged);
    const untracked = boltPath("core-fresh-7a7a7a7a");
    writeFiles(made.repo, {
      [untracked]: boltText("core-fresh-7a7a7a7a", "fresh-7a7a7a7a"),
    });
    await expectRefusal(made, [staged, untracked]);
  });

  it("git-block-migration#AC-8 an uncommitted change to a memory-bank file that does not change does not stop the migration", async () => {
    const made = makeMigrationRepo();
    const tree = buildMixedTree(made);
    const path = tree.unchanged[0] ?? "";
    writeFiles(made.repo, { [path]: `${textOf(made.repo, path)}local edit\n` });
    const run = await migrate(made.repo);
    expect(run.code, run.err).toBe(0);
    for (const change of tree.changes) {
      expect(textOf(made.repo, change.path), change.path).not.toBe(
        tree.files[change.path],
      );
    }
  });
});

describe("records that cannot be migrated", () => {
  it("git-block-migration#EC-3 a bolt.md whose frontmatter cannot be parsed exits 3 naming the file and writes nothing", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const path = boltPath("core-broken-8b8b8b8b");
    recordFiles(made.repo, {
      [path]: "---\nid: [unclosed\nstatus: complete\n---\n\n# Bolt\n",
    });
    await expectRefusal(made, [path]);
  });

  it("git-block-migration#EC-3 a requirements.md whose frontmatter cannot be parsed exits 3 naming the file and writes nothing", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const path = requirementsPath("broken-8b8b8b8b");
    recordFiles(made.repo, {
      [path]: '---\nintent: broken-8b8b8b8b\nstatus: "complete\n---\n\n# R\n',
    });
    await expectRefusal(made, [path]);
  });

  it("git-block-migration#EC-4 a bolt.md that is a symbolic link exits 3 naming the file, writes nothing and leaves the link target unchanged", async () => {
    const made = makeMigrationRepo();
    buildMixedTree(made);
    const outside = join(makeTempDir("aidlc-outside-"), "bolt.md");
    const target = boltText("core-link-9c9c9c9c", "link-9c9c9c9c");
    writeFiles(join(outside, ".."), { "bolt.md": target });
    const path = boltPath("core-link-9c9c9c9c");
    writeFiles(made.repo, { [path]: "placeholder\n" });
    rmSync(join(made.repo, path));
    symlinkSync(outside, join(made.repo, path));
    commitAll(made.repo, "docs(memory-bank): record a linked bolt");
    await expectRefusal(made, [path]);
    expect(textOf(join(outside, ".."), "bolt.md")).toBe(target);
  });
});

type Cause =
  | "mismatch"
  | "unintegrated"
  | "unmerged"
  | "uncommitted"
  | "unparsable"
  | "symlink";

// EN: Adds one refusal cause to a mixed tree.
// RU: Добавляет в смешанное дерево одну причину отказа.
function addCause(made: MigrationRepo, cause: Cause): void {
  const { repo, base } = made;
  if (cause === "mismatch" || cause === "unintegrated") {
    if (cause === "mismatch") {
      historicalMerge(repo, INTENT, BOLT, BRANCH);
    }
    recordFiles(repo, {
      [boltPath(BOLT)]: boltText(BOLT, INTENT, {
        git: v1BoltBlock({ branch: BRANCH, base, integrated: base }),
      }),
    });
  } else if (cause === "unmerged") {
    gitSync(repo, "branch", BRANCH, base);
    gitSync(repo, "checkout", "-q", BRANCH);
    writeFiles(repo, { "src/open.ts": "export const open = 1;\n" });
    commitAll(repo, "feat(core): open work");
    gitSync(repo, "checkout", "-q", "feature/parallelisation");
    recordFiles(repo, {
      [boltPath(BOLT)]: boltText(BOLT, INTENT, {
        git: v1BoltBlock({ branch: BRANCH, base, integrated: null }),
      }),
    });
  } else if (cause === "uncommitted") {
    const path = boltPath(MIXED.oldBolt);
    writeFiles(repo, { [path]: `${textOf(repo, path)}edit\n` });
  } else if (cause === "unparsable") {
    recordFiles(repo, {
      [boltPath("core-broken-8b8b8b8b")]: "---\nid: [unclosed\n---\n",
    });
  } else {
    const outside = join(makeTempDir("aidlc-outside-"), "bolt.md");
    writeFiles(join(outside, ".."), {
      "bolt.md": boltText("core-link-9c9c9c9c", "link-9c9c9c9c"),
    });
    const path = join(repo, boltPath("core-link-9c9c9c9c"));
    writeFiles(repo, { [boltPath("core-link-9c9c9c9c")]: "x\n" });
    rmSync(path);
    symlinkSync(outside, path);
    commitAll(repo, "docs(memory-bank): record a linked bolt");
  }
}

describe("a refused migration writes nothing", () => {
  it("git-block-migration#AC-5 git-block-migration#AC-8 git-block-migration#EC-3 git-block-migration#EC-4 property: for any tree on which migrate exits 3, every file of the tree is byte-identical after the run", async () => {
    const once = async (cause: Cause, intentFile: boolean): Promise<void> => {
      const made = makeMigrationRepo();
      buildMixedTree(made);
      if (intentFile) {
        recordFiles(made.repo, {
          [requirementsPath(INTENT)]: intentText(INTENT, {
            git: [
              "  topic_branch: fix/gate-round-budget",
              "  base_branch: dev",
            ],
          }),
        });
      }
      addCause(made, cause);
      await expectRefusal(made, []);
    };
    // EN: A plain example first, so a missing command is reported as itself.
    // RU: Сначала простой пример, чтобы отсутствующая команда сообщалась как есть.
    await once("mismatch", false);
    await assertProperty(
      fc.asyncProperty(
        fc.constantFrom<Cause>(
          "mismatch",
          "unintegrated",
          "unmerged",
          "uncommitted",
          "unparsable",
          "symlink",
        ),
        fc.boolean(),
        once,
      ),
      { numRuns: 6 },
    );
  });
});
