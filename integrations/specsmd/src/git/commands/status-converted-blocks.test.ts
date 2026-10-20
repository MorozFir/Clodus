// EN: Tests of story legacy-path-removal (EC-2) and of the deferred finding f-5e3d88dd1043 on records whose `git:`
// EN: blocks are already of schema `aidlc-git-state/v2`, written in the shapes that the conversion of this repository
// EN: produces: a finished intent without a topic branch (`topic_branch: null`) whose complete bolts have blocks of
// EN: nulls and are integrated by historical `integrate bolt` merges without trailers; a converted v1 intent whose topic
// EN: branch is absent locally; a hotfix intent whose old `base_branch` is `main`. `aidlc-git status` derives the
// EN: integration of a bolt with `branch: null` from the history of `HEAD`, and a hotfix intent is compared with its
// EN: own `target_branch` once its block is converted. Temporary repositories with a bare remote.
// RU: Тесты истории legacy-path-removal (EC-2) и отложенного замечания f-5e3d88dd1043 на записях, чьи блоки `git:` уже
// RU: имеют схему `aidlc-git-state/v2`, записанных в формах, которые дает преобразование этого репозитория:
// RU: завершенный интент без ветки topic (`topic_branch: null`), чьи завершенные болты имеют блоки из null и
// RU: интегрированы историческими слияниями `integrate bolt` без трейлеров; преобразованный интент v1, чьей ветки topic
// RU: нет локально; hotfix-интент со старым `base_branch` равным `main`. `aidlc-git status` выводит интеграцию болта с
// RU: `branch: null` из истории `HEAD`, а hotfix-интент сравнивается со своим `target_branch` после преобразования
// RU: его блока. Временные репозитории с bare-remote.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  CONVERTED_BOLT_BLOCK,
  HISTORY_TOPIC,
  STATE_V2,
  boltFileOf,
  boltTrailers,
  commitAll,
  convertedIntentBlock,
  historicalMerge,
  historyBoltMd,
  historyIntentMd,
  intentFileOf,
  makeHistoryRepo,
  oldWorkBranchName,
  parseSingleJson,
  runGitCli,
  trailerMerge,
} from "../test-helpers.js";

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

const FINISHED = "verification-agents";
const FINISHED_BOLT = "verification-core";
const FINISHED_GATES = "verification-gates";
const SCOPE_INTENT = "gate-stability-scope-e4146226";
const SCOPE_TOPIC = "fix/gate-stability-scope";
const SCOPE_BOLT = "stability-scope-bolt-tests-e4146226";
const CURRENT = "parallelisation-44ef99e2";
const CURRENT_BOLT = "git-model-integration-44ef99e2";
const SPIKE_BOLT = "bolt-execution-spike-44ef99e2";

// EN: Commits a file on `bolt/<bolt>` with the trailers of the bolt and merges it into the current branch with the
// EN: trailers, as the integration of the current tooling writes it; returns the merge commit.
// RU: Коммитит файл в `bolt/<bolt>` с трейлерами болта и сливает ее в текущую ветку с трейлерами, как это пишет
// RU: интеграция текущих инструментов; возвращает коммит слияния.
function integrateWithTrailers(
  repo: string,
  intent: string,
  bolt: string,
): string {
  const branch = `bolt/${bolt}`;
  gitSync(repo, "checkout", "-q", "-b", branch);
  writeFiles(repo, { [`src/${bolt}.ts`]: `export const bolt = "${bolt}";\n` });
  gitSync(repo, "add", "-A");
  gitSync(
    repo,
    "commit",
    "-q",
    "-m",
    `docs(core): complete bolt ${bolt}`,
    "-m",
    boltTrailers(bolt, intent),
  );
  gitSync(repo, "checkout", "-q", HISTORY_TOPIC);
  const merge = trailerMerge(repo, branch, bolt, intent);
  gitSync(repo, "branch", "-D", branch);
  return merge;
}

describe("status on converted records of finished intents", () => {
  it("legacy-path-removal#EC-2 a converted complete bolt with branch null of a finished intent without a topic branch is integrated in status, derived from its historical merge", async () => {
    const { repo } = makeHistoryRepo();
    const branch = oldWorkBranchName(
      "feature/verification",
      "verification-core",
      FINISHED,
    );
    const merge = historicalMerge(repo, FINISHED, FINISHED_BOLT, branch);
    writeFiles(repo, {
      [intentFileOf(FINISHED)]: historyIntentMd(FINISHED, {
        git: convertedIntentBlock("main"),
      }),
      [boltFileOf(FINISHED_BOLT)]: historyBoltMd(FINISHED_BOLT, FINISHED, {
        workBranch: branch,
        git: { ...CONVERTED_BOLT_BLOCK },
      }),
    });
    commitAll(repo, "docs(memory-bank): record converted records");
    const run = await runGitCli(repo, [
      "status",
      "--intent",
      FINISHED,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const result = statusOf(run.out);
    expect(result.warnings).toEqual([]);
    const intent = result.intents[0];
    expect(intent?.topic).toBeNull();
    expect(intent?.bolts).toEqual([
      expect.objectContaining({
        bolt: FINISHED_BOLT,
        branch: null,
        state: "integrated",
        merge_commit: merge,
      }),
    ]);
  });

  it("legacy-path-removal#EC-2 status without --intent on converted records reports each complete bolt once as integrated with its own merge, including the bolts with branch null of a finished intent without a topic branch", async () => {
    const { repo } = makeHistoryRepo();
    const base = gitSync(repo, "rev-parse", "HEAD");
    const scopeBranch = oldWorkBranchName(
      SCOPE_TOPIC,
      "stability-scope-bolt-tests",
      SCOPE_INTENT,
    );
    const finishedBranch = oldWorkBranchName(
      "feature/verification",
      "verification-core",
      FINISHED,
    );
    const gatesBranch = oldWorkBranchName(
      "feature/verification",
      "verification-gates",
      FINISHED,
    );
    const merges: Record<string, string> = {
      [FINISHED_BOLT]: historicalMerge(
        repo,
        FINISHED,
        FINISHED_BOLT,
        finishedBranch,
      ),
      [FINISHED_GATES]: historicalMerge(
        repo,
        FINISHED,
        FINISHED_GATES,
        gatesBranch,
      ),
      [SCOPE_BOLT]: historicalMerge(
        repo,
        SCOPE_INTENT,
        SCOPE_BOLT,
        scopeBranch,
      ),
      [CURRENT_BOLT]: integrateWithTrailers(repo, CURRENT, CURRENT_BOLT),
    };
    writeFiles(repo, {
      [intentFileOf(FINISHED)]: historyIntentMd(FINISHED, {
        git: convertedIntentBlock("main"),
      }),
      [boltFileOf(FINISHED_BOLT)]: historyBoltMd(FINISHED_BOLT, FINISHED, {
        workBranch: finishedBranch,
        git: { ...CONVERTED_BOLT_BLOCK },
      }),
      [boltFileOf(FINISHED_GATES)]: historyBoltMd(FINISHED_GATES, FINISHED, {
        git: { ...CONVERTED_BOLT_BLOCK },
      }),
      [intentFileOf(SCOPE_INTENT)]: historyIntentMd(SCOPE_INTENT, {
        git: {
          schema: STATE_V2,
          topic_branch: SCOPE_TOPIC,
          target_branch: "dev",
          topic_worktree: "/work/fix-gate-stability-scope",
          provider: "git",
        },
      }),
      [boltFileOf(SCOPE_BOLT)]: historyBoltMd(SCOPE_BOLT, SCOPE_INTENT, {
        workBranch: scopeBranch,
        git: {
          schema: STATE_V2,
          provider: "orca",
          branch: scopeBranch,
          worktree: `/work/${scopeBranch.replaceAll("/", "-")}`,
          base_commit: base,
        },
      }),
      [intentFileOf(CURRENT)]: historyIntentMd(CURRENT, {
        status: "inception-complete",
        git: {
          schema: STATE_V2,
          topic_branch: HISTORY_TOPIC,
          target_branch: "dev",
          topic_worktree: repo,
        },
      }),
      [boltFileOf(CURRENT_BOLT)]: historyBoltMd(CURRENT_BOLT, CURRENT, {
        git: {
          schema: STATE_V2,
          provider: "orca",
          branch: `bolt/${CURRENT_BOLT}`,
          worktree: `/work/bolt-${CURRENT_BOLT}`,
          base_commit: base,
        },
      }),
    });
    commitAll(repo, "docs(memory-bank): record converted records");
    const run = await runGitCli(repo, ["status", "--json"]);
    expect(run.code, run.err).toBe(0);
    expect(run.err).toBe("");
    const result = statusOf(run.out);
    expect(result.warnings).toEqual([]);
    const reported = result.intents.flatMap((intent) =>
      intent.bolts.map((bolt) => bolt.bolt),
    );
    expect([...reported].sort()).toEqual(Object.keys(merges).sort());
    const states = Object.fromEntries(
      result.intents.flatMap((intent) =>
        intent.bolts.map((bolt) => [
          bolt.bolt,
          { state: bolt.state, merge_commit: bolt.merge_commit },
        ]),
      ),
    );
    expect(states).toEqual(
      Object.fromEntries(
        Object.entries(merges).map(([bolt, merge]) => [
          bolt,
          { state: "integrated", merge_commit: merge },
        ]),
      ),
    );
    for (const intent of result.intents) {
      expect(Object.keys(intent), intent.intent).not.toContain("legacy");
    }
  });
});

describe("intent finish on converted records", () => {
  it("regression legacy-path-removal#EC-2 intent finish accepts a converted complete bolt with branch null of the intent of the topic branch whose integration is derived from its historical merge", async () => {
    const { repo } = makeHistoryRepo();
    historicalMerge(
      repo,
      CURRENT,
      SPIKE_BOLT,
      oldWorkBranchName(HISTORY_TOPIC, "bolt-execution-spike", CURRENT),
    );
    writeFiles(repo, {
      [intentFileOf(CURRENT)]: historyIntentMd(CURRENT, {
        status: "inception-complete",
        git: {
          schema: STATE_V2,
          topic_branch: HISTORY_TOPIC,
          target_branch: "dev",
          topic_worktree: repo,
        },
      }),
      [boltFileOf(SPIKE_BOLT)]: historyBoltMd(SPIKE_BOLT, CURRENT, {
        git: { ...CONVERTED_BOLT_BLOCK },
      }),
    });
    commitAll(repo, "docs(memory-bank): record converted records");
    const run = await runGitCli(repo, [
      "intent",
      "finish",
      CURRENT,
      "--no-fetch",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(parseSingleJson(run.out)["ok"]).toBe(true);
  });
});

describe("the target of a hotfix intent", () => {
  it("f-5e3d88dd1043 configurable-target-branch#AC-6 a hotfix intent with the old base_branch main is refused until its block is converted, and the converted block with target_branch main reports its topic against origin/main", async () => {
    const { repo } = makeHistoryRepo({ target: "dev" });
    const intent = "hotfix-z-1e1e1e1e";
    gitSync(repo, "checkout", "-q", "-b", "hotfix/z", "main");
    writeFiles(repo, { "src/fix.ts": "export const fix = 1;\n" });
    commitAll(repo, "fix(core): repair the login");
    gitSync(repo, "checkout", "-q", "main");
    gitSync(repo, "merge", "-q", "--no-ff", "-m", "merge hotfix/z", "hotfix/z");
    gitSync(repo, "push", "-q", "origin", "main");
    gitSync(repo, "fetch", "-q", "origin");
    gitSync(repo, "checkout", "-q", HISTORY_TOPIC);
    writeFiles(repo, {
      [intentFileOf(intent)]: historyIntentMd(intent, {
        status: "construction",
        git: {
          topic_branch: "hotfix/z",
          base_branch: "main",
          topic_worktree: repo,
          inception_branch: null,
          operations_branch: null,
          provider: "git",
        },
      }),
    });
    commitAll(repo, "docs(memory-bank): record the hotfix intent");
    const refused = await runGitCli(repo, [
      "status",
      "--intent",
      intent,
      "--json",
    ]);
    expect(refused.code, refused.err).toBe(3);
    expect(refused.err).toContain(
      `intent ${intent} has no git block of schema aidlc-git-state/v2; convert its git block to schema aidlc-git-state/v2`,
    );
    writeFiles(repo, {
      [intentFileOf(intent)]: historyIntentMd(intent, {
        status: "construction",
        git: {
          schema: STATE_V2,
          topic_branch: "hotfix/z",
          target_branch: "main",
          topic_worktree: repo,
          provider: "git",
        },
      }),
    });
    commitAll(repo, "docs(memory-bank): convert the hotfix intent block");
    const run = await runGitCli(repo, ["status", "--intent", intent, "--json"]);
    expect(run.code, run.err).toBe(0);
    expect(statusOf(run.out).intents[0]?.topic).toEqual(
      expect.objectContaining({ branch: "hotfix/z", state: "integrated" }),
    );
  });
});
