// EN: Tests of story git-block-migration (AC-7, fixture part), story legacy-path-removal (EC-2) and of the deferred
// EN: finding f-5e3d88dd1043: after `aidlc-git migrate` on a tree with the record shapes of this repository (v1 intent
// EN: blocks, intents without a block, v1 bolt blocks with `integrated_commit`, bolts without a block, historical
// EN: `integrate bolt` merges without trailers, one trailer merge, topic branches absent locally), `aidlc-git status`
// EN: exits 0 without warnings, reports every bolt once, every complete bolt as `integrated` with its merge, and no
// EN: `legacy` entry; a migrated bolt with `branch: null` is accepted by `intent finish`; a migrated hotfix intent is
// EN: compared with its old `base_branch`. The real-data part of AC-7 is a manual check (see the test plan).
// RU: Тесты истории git-block-migration (AC-7, часть на фикстуре), истории legacy-path-removal (EC-2) и отложенного
// RU: замечания f-5e3d88dd1043: после `aidlc-git migrate` на дереве с формами записей этого репозитория (блоки
// RU: интентов v1, интенты без блока, блоки болтов v1 с `integrated_commit`, болты без блока, исторические слияния
// RU: `integrate bolt` без трейлеров, одно слияние с трейлерами, ветки topic отсутствуют локально) `aidlc-git status`
// RU: завершается с кодом 0 без предупреждений, сообщает каждый болт один раз, каждый завершенный болт как
// RU: `integrated` с его слиянием и ни одной записи `legacy`; мигрированный болт с `branch: null` принимается
// RU: `intent finish`; мигрированный hotfix-интент сравнивается со своим старым `base_branch`. Часть AC-7 на настоящих
// RU: данных проверяется вручную (см. план тестов).
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import { commitAll, parseSingleJson, runGitCli } from "../test-helpers.js";
import {
  CURRENT_TOPIC,
  MIXED,
  boltPath,
  boltText,
  buildMixedTree,
  currentIntentBlock,
  historicalMerge,
  intentText,
  makeMigrationRepo,
  migrate,
  noWorktreeBlock,
  oldWorkBranch,
  recordFiles,
  requirementsPath,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

interface StatusBolt {
  readonly bolt: string;
  readonly state: string;
  readonly branch: string | null;
  readonly merge_commit: string | null;
}

interface StatusIntent {
  readonly intent: string;
  readonly topic: { readonly state: string; readonly branch: string } | null;
  readonly bolts: StatusBolt[];
}

interface StatusResult {
  readonly intents: (StatusIntent & Record<string, unknown>)[];
  readonly warnings: string[];
}

function statusOf(out: string): StatusResult {
  return parseSingleJson(out)["result"] as StatusResult;
}

// EN: The commit whose subject is `merge(<intent>): integrate bolt <bolt>` reachable from `HEAD`.
// RU: Коммит с заголовком `merge(<intent>): integrate bolt <bolt>`, достижимый из `HEAD`.
function mergeOf(repo: string, intent: string, bolt: string): string {
  const subject = `merge(${intent}): integrate bolt ${bolt}`;
  const line = gitSync(repo, "log", "--format=%H %s", "HEAD")
    .split("\n")
    .find((item) => item.slice(41) === subject);
  return line?.slice(0, 40) ?? "";
}

const WORKFLOW_INTENT = "git-workflow-87d7fac1";
const WORKFLOW_BOLT = "git-cli-commits-87d7fac1";
const OPEN_INTENT = "model-selection";
const OPEN_BOLT = "model-config-catalog";

// EN: The mixed tree with the intent of the current topic in its v1 shape, an intent without topic_worktree whose bolt
// EN: has no block, and an open legacy intent without a block whose complete bolt has a top-level work_branch.
// RU: Смешанное дерево с интентом текущей ветки topic в форме v1, интентом без topic_worktree, чей болт без блока, и
// RU: открытым старым интентом без блока, чей завершенный болт имеет work_branch верхнего уровня.
function repositoryShapes(): { repo: string; bolts: Record<string, string> } {
  const made = makeMigrationRepo();
  const { repo } = made;
  buildMixedTree(made);
  const workflowBranch = oldWorkBranch(
    "feature/git-workflow",
    "git-cli-commits",
    WORKFLOW_INTENT,
  );
  historicalMerge(repo, WORKFLOW_INTENT, WORKFLOW_BOLT, workflowBranch);
  const openBranch = oldWorkBranch(
    "feature/model-selection",
    "model-config-catalog",
    OPEN_INTENT,
  );
  historicalMerge(repo, OPEN_INTENT, OPEN_BOLT, openBranch);
  recordFiles(repo, {
    [requirementsPath(MIXED.currentIntent)]: intentText(MIXED.currentIntent, {
      status: "inception-complete",
      git: currentIntentBlock(CURRENT_TOPIC, repo),
    }),
    [requirementsPath(WORKFLOW_INTENT)]: intentText(WORKFLOW_INTENT, {
      git: noWorktreeBlock("feature/git-workflow", WORKFLOW_INTENT),
    }),
    [boltPath(WORKFLOW_BOLT)]: boltText(WORKFLOW_BOLT, WORKFLOW_INTENT, {
      workBranch: workflowBranch,
    }),
    [requirementsPath(OPEN_INTENT)]: intentText(OPEN_INTENT, {
      status: "units-defined",
    }),
    [boltPath(OPEN_BOLT)]: boltText(OPEN_BOLT, OPEN_INTENT, {
      workBranch: openBranch,
    }),
  });
  return {
    repo,
    bolts: {
      [MIXED.oldBolt]: mergeOf(repo, MIXED.scopeIntent, MIXED.oldBolt),
      [MIXED.legacyBolt]: mergeOf(repo, MIXED.legacyIntent, MIXED.legacyBolt),
      [MIXED.newBolt]: mergeOf(repo, MIXED.currentIntent, MIXED.newBolt),
      [WORKFLOW_BOLT]: mergeOf(repo, WORKFLOW_INTENT, WORKFLOW_BOLT),
      [OPEN_BOLT]: mergeOf(repo, OPEN_INTENT, OPEN_BOLT),
    },
  };
}

describe("status after the migration of a tree with the shapes of this repository", () => {
  it("git-block-migration#AC-7 after migrate, status exits 0 without warnings, reports each bolt once, every complete bolt as integrated with its integrate bolt merge and no entry with state legacy", async () => {
    const { repo, bolts } = repositoryShapes();
    expect(Object.values(bolts).every((merge) => merge.length === 40)).toBe(
      true,
    );
    const migrated = await migrate(repo);
    expect(migrated.code, migrated.err).toBe(0);
    const run = await runGitCli(repo, ["status", "--json"]);
    expect(run.code, run.err).toBe(0);
    expect(run.err).toBe("");
    const result = statusOf(run.out);
    expect(result.warnings).toEqual([]);
    const reported = result.intents.flatMap((intent) =>
      intent.bolts.map((bolt) => bolt.bolt),
    );
    expect([...reported].sort()).toEqual(Object.keys(bolts).sort());
    for (const intent of result.intents) {
      expect(Object.keys(intent), intent.intent).not.toContain("legacy");
      for (const bolt of intent.bolts) {
        expect(bolt.state, bolt.bolt).toBe("integrated");
        expect(bolt.merge_commit, bolt.bolt).toBe(bolts[bolt.bolt]);
      }
    }
  });

  it("legacy-path-removal#EC-2 a migrated complete bolt with branch null of a finished intent is integrated in status, derived from its historical merge", async () => {
    const made = makeMigrationRepo();
    const branch = oldWorkBranch(
      "feature/verification",
      "verification-core",
      MIXED.legacyIntent,
    );
    const merge = historicalMerge(
      made.repo,
      MIXED.legacyIntent,
      MIXED.legacyBolt,
      branch,
    );
    recordFiles(made.repo, {
      [requirementsPath(MIXED.legacyIntent)]: intentText(MIXED.legacyIntent),
      [boltPath(MIXED.legacyBolt)]: boltText(
        MIXED.legacyBolt,
        MIXED.legacyIntent,
      ),
    });
    const migrated = await migrate(made.repo);
    expect(migrated.code, migrated.err).toBe(0);
    commitAll(made.repo, "chore(memory-bank): migrate git blocks");
    const run = await runGitCli(made.repo, [
      "status",
      "--intent",
      MIXED.legacyIntent,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const intent = statusOf(run.out).intents[0];
    expect(intent?.topic).toBeNull();
    expect(intent?.bolts).toEqual([
      expect.objectContaining({
        bolt: MIXED.legacyBolt,
        branch: null,
        state: "integrated",
        merge_commit: merge,
      }),
    ]);
  });

  it("legacy-path-removal#EC-2 intent finish accepts a migrated complete bolt with branch null whose integration is derived from its historical merge", async () => {
    const made = makeMigrationRepo();
    const { repo } = made;
    const intent = MIXED.currentIntent;
    const bolt = "bolt-execution-spike-44ef99e2";
    historicalMerge(
      repo,
      intent,
      bolt,
      oldWorkBranch(CURRENT_TOPIC, "bolt-execution-spike", intent),
    );
    recordFiles(repo, {
      [requirementsPath(intent)]: intentText(intent, {
        status: "inception-complete",
        git: currentIntentBlock(CURRENT_TOPIC, repo),
      }),
      [boltPath(bolt)]: boltText(bolt, intent),
    });
    const migrated = await migrate(repo);
    expect(migrated.code, migrated.err).toBe(0);
    commitAll(repo, "chore(memory-bank): migrate git blocks");
    const run = await runGitCli(repo, [
      "intent",
      "finish",
      intent,
      "--no-fetch",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const json = parseSingleJson(run.out);
    expect(json["ok"]).toBe(true);
  });
});

describe("the target of a migrated hotfix intent", () => {
  it("f-5e3d88dd1043 configurable-target-branch#AC-6 a migrated hotfix intent with the old base_branch main reports its topic state against origin/main", async () => {
    const made = makeMigrationRepo({ target: "dev" });
    const { repo } = made;
    const intent = "hotfix-z-1e1e1e1e";
    gitSync(repo, "checkout", "-q", "-b", "hotfix/z", "main");
    writeFiles(repo, { "src/fix.ts": "export const fix = 1;\n" });
    commitAll(repo, "fix(core): repair the login");
    gitSync(repo, "checkout", "-q", "main");
    gitSync(repo, "merge", "-q", "--no-ff", "-m", "merge hotfix/z", "hotfix/z");
    gitSync(repo, "push", "-q", "origin", "main");
    gitSync(repo, "fetch", "-q", "origin");
    gitSync(repo, "checkout", "-q", CURRENT_TOPIC);
    recordFiles(repo, {
      [requirementsPath(intent)]: intentText(intent, {
        status: "construction",
        git: [
          "  topic_branch: hotfix/z",
          "  base_branch: main",
          `  topic_worktree: ${repo}`,
          "  inception_branch: null",
          "  operations_branch: null",
          "  provider: git",
        ],
      }),
    });
    const migrated = await migrate(repo);
    expect(migrated.code, migrated.err).toBe(0);
    const run = await runGitCli(repo, ["status", "--intent", intent, "--json"]);
    expect(run.code, run.err).toBe(0);
    expect(statusOf(run.out).intents[0]?.topic).toEqual(
      expect.objectContaining({ branch: "hotfix/z", state: "integrated" }),
    );
  });
});
