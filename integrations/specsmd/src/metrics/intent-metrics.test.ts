// EN: Git metrics of `aidlc-metrics intent` and `aidlc-metrics range` on fixture repositories.
// RU: Метрики git команд `aidlc-metrics intent` и `aidlc-metrics range` на репозиториях-фикстурах.
import { afterEach, describe, expect, it } from "vitest";
import {
  FIXED_NOW,
  FX_ALPHA_BRANCH,
  FX_ALPHA_WORKTREE,
  FX_BETA_BRANCH,
  FX_BETA_WORKTREE,
  FX_CORE_ONE_BRANCH,
  FX_CORE_TWO_BRANCH,
  FX_INCEPTION_BRANCH,
  FX_INCEPTION_WORKTREE,
  FX_INTENT,
  FX_LEGACY,
  FX_LEGACY_TOPIC,
  FX_OPERATIONS_BRANCH,
  FX_OTHER,
  FX_TOPIC,
  FX_TOPIC_WORKTREE,
  boltMd,
  boltPath,
  cleanupTempDirs,
  commitChange,
  commitFiles,
  gitEventsLog,
  gitSync,
  intentPath,
  makeFixtureRepo,
  makeMinimalRepo,
  mergeNoFf,
  metricOf,
  okValue,
  requirementsMd,
  runJson,
  type BetaSources,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const FX_BRANCHES = [
  FX_TOPIC,
  FX_INCEPTION_BRANCH,
  FX_ALPHA_BRANCH,
  FX_BETA_BRANCH,
];
const FX_WORKTREES = [
  FX_TOPIC_WORKTREE,
  FX_INCEPTION_WORKTREE,
  FX_ALPHA_WORKTREE,
  FX_BETA_WORKTREE,
];
const longest = (names: readonly string[]): number =>
  Math.max(...names.map((name) => name.length));

describe("aidlc-metrics intent git metrics", () => {
  it("reports merge and record counts of the fixture intent as ok metrics", async () => {
    const { root } = makeFixtureRepo();

    const set = await runJson(root, ["intent", FX_INTENT]);

    expect(set.schema).toBe("aidlc-metrics/v1");
    expect(set.intent).toBe(FX_INTENT);
    expect(set.range).toBeNull();
    expect(set.generated_at).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
    );
    expect(Date.parse(set.generated_at)).toBe(FIXED_NOW.getTime());
    const expected: Record<string, number> = {
      "git.merge_commits": 6,
      "git.merge_commits.integrate": 3,
      "git.merge_commits.sync": 2,
      "git.merge_commits.pr": 1,
      "git.record_commits": 3,
      "git.record_commits_per_integration": 1,
      "git.merge_commits_per_bolt": 3,
    };
    for (const [name, value] of Object.entries(expected)) {
      expect(okValue(set.metrics, name), name).toBe(value);
    }
  });

  it("counts only the history reachable from the ref option", async () => {
    const { root, betaRecord } = makeFixtureRepo();

    const set = await runJson(root, ["intent", FX_INTENT, "--ref", betaRecord]);

    expect(okValue(set.metrics, "git.merge_commits")).toBe(3);
    expect(okValue(set.metrics, "git.merge_commits.integrate")).toBe(3);
    expect(okValue(set.metrics, "git.merge_commits.sync")).toBe(0);
    expect(okValue(set.metrics, "git.merge_commits.pr")).toBe(0);
    expect(okValue(set.metrics, "git.record_commits")).toBe(3);
  });

  it("counts distinct branches, the longest branch name and distinct worktrees of all sources", async () => {
    const { root } = makeFixtureRepo();

    const set = await runJson(root, ["intent", FX_INTENT]);

    expect(okValue(set.metrics, "git.branches")).toBe(FX_BRANCHES.length);
    expect(okValue(set.metrics, "git.branch_name_max_length")).toBe(
      longest(FX_BRANCHES),
    );
    expect(okValue(set.metrics, "git.worktrees")).toBe(FX_WORKTREES.length);
  });

  it("counts a non-null operations branch of the git block", async () => {
    const { root } = makeFixtureRepo({
      operationsBranch: FX_OPERATIONS_BRANCH,
    });

    const set = await runJson(root, ["intent", FX_INTENT]);

    expect(okValue(set.metrics, "git.branches")).toBe(FX_BRANCHES.length + 1);
  });

  it("measures a legacy intent from merge subjects and work branches and marks worktrees unavailable", async () => {
    const { root } = makeFixtureRepo();

    const set = await runJson(root, ["intent", FX_LEGACY]);

    const expected: Record<string, number> = {
      "git.merge_commits": 7,
      "git.merge_commits.integrate": 2,
      "git.merge_commits.sync": 4,
      "git.merge_commits.pr": 1,
      "git.record_commits": 0,
      "git.record_commits_per_integration": 0,
      "git.merge_commits_per_bolt": 3.5,
    };
    for (const [name, value] of Object.entries(expected)) {
      expect(okValue(set.metrics, name), name).toBe(value);
    }
    const branches = [FX_LEGACY_TOPIC, FX_CORE_ONE_BRANCH, FX_CORE_TWO_BRANCH];
    expect(okValue(set.metrics, "git.branches")).toBe(branches.length);
    expect(okValue(set.metrics, "git.branch_name_max_length")).toBe(
      longest(branches),
    );
    const worktrees = metricOf(set.metrics, "git.worktrees");
    expect(worktrees.status).toBe("unavailable");
    expect(worktrees.value).toBeNull();
    expect(worktrees.reason).toMatch(/git:|git events|git-events|git block/);
  });
});

describe("aidlc-metrics range git metrics", () => {
  it("attributes the merge and record counts of only the commits in the range per intent", async () => {
    const { root, inceptionRecord, head } = makeFixtureRepo();
    const range = `${inceptionRecord}..${head}`;

    const set = await runJson(root, ["range", range]);

    expect(set.schema).toBe("aidlc-metrics/v1");
    expect(set.intent).toBeNull();
    expect(set.range).toBe(range);
    const byIntent = set.by_intent ?? expect.fail("by_intent is missing");
    expect(Object.keys(byIntent).sort()).toEqual([FX_INTENT, FX_OTHER].sort());
    const own = byIntent[FX_INTENT]?.metrics ?? [];
    expect(okValue(own, "git.merge_commits")).toBe(5);
    expect(okValue(own, "git.merge_commits.integrate")).toBe(2);
    expect(okValue(own, "git.merge_commits.sync")).toBe(2);
    expect(okValue(own, "git.merge_commits.pr")).toBe(1);
    expect(okValue(own, "git.record_commits")).toBe(2);
    const other = byIntent[FX_OTHER]?.metrics ?? [];
    expect(okValue(other, "git.merge_commits")).toBe(1);
    expect(okValue(other, "git.merge_commits.integrate")).toBe(1);
    expect(okValue(other, "git.record_commits")).toBe(1);
  });
});

describe("aidlc-metrics git metrics edge cases", () => {
  it("marks merge commits per bolt unavailable for an intent with zero bolts", async () => {
    const intent = "fx-nobolts-0000cccc";
    const root = makeMinimalRepo({
      [intentPath(intent, "requirements.md")]: requirementsMd(intent, null),
    });
    gitSync(root, "checkout", "-q", "-b", "fx/nobolts--inception");
    commitChange(root, `docs(${intent}): create intent`);
    gitSync(root, "checkout", "-q", "dev");
    mergeNoFf(
      root,
      "fx/nobolts--inception",
      `merge(${intent}): integrate stage inception`,
    );

    const set = await runJson(root, ["intent", intent]);

    const perBolt = metricOf(set.metrics, "git.merge_commits_per_bolt");
    expect(perBolt.status).toBe("unavailable");
    expect(perBolt.value).toBeNull();
    expect(perBolt.reason).toBe("no bolts");
    expect(okValue(set.metrics, "git.merge_commits")).toBe(1);
  });

  it("marks record commits per integration unavailable for an intent with zero integrate merges", async () => {
    const intent = "fx-nointegrate-0000cccc";
    const bolt = "fx-solo-one-0000cccc";
    const root = makeMinimalRepo({
      [intentPath(intent, "requirements.md")]: requirementsMd(intent, null),
      [boltPath(bolt)]: boltMd({
        id: bolt,
        unit: "fx-solo",
        intent,
        workBranch:
          "fx/solo--construction--fx-solo-one--fx-nointegrate-0000cccc",
      }),
    });
    gitSync(root, "checkout", "-q", "-b", "fx/solo");
    gitSync(root, "checkout", "-q", "dev");
    commitChange(root, "fix(core): upstream change");
    gitSync(root, "checkout", "-q", "fx/solo");
    mergeNoFf(root, "dev", `merge(${intent}): merge dev into fx/solo`);

    const set = await runJson(root, ["intent", intent]);

    const perIntegration = metricOf(
      set.metrics,
      "git.record_commits_per_integration",
    );
    expect(perIntegration.status).toBe("unavailable");
    expect(perIntegration.value).toBeNull();
    expect(perIntegration.reason).toBe("no integrations");
    expect(okValue(set.metrics, "git.merge_commits_per_bolt")).toBe(1);
  });

  it("counts a scoped merge with an unknown verb as other and in the total", async () => {
    const { root } = makeFixtureRepo({ planMerge: true });

    const set = await runJson(root, ["intent", FX_INTENT]);

    expect(okValue(set.metrics, "git.merge_commits.other")).toBe(1);
    expect(okValue(set.metrics, "git.merge_commits")).toBe(7);
    expect(okValue(set.metrics, "git.merge_commits.integrate")).toBe(3);
    expect(okValue(set.metrics, "git.merge_commits.sync")).toBe(2);
    expect(okValue(set.metrics, "git.merge_commits.pr")).toBe(1);
  });

  it("counts a deleted bolt branch from each source that still names it", async () => {
    const cases: readonly { label: string; beta: BetaSources }[] = [
      {
        label: "work_branch only",
        beta: { workBranch: true, gitBranch: false, gitEvents: false },
      },
      {
        label: "git.branch only",
        beta: { workBranch: false, gitBranch: true, gitEvents: false },
      },
      {
        label: "git events only",
        beta: { workBranch: false, gitBranch: false, gitEvents: true },
      },
    ];
    for (const { label, beta } of cases) {
      const { root } = makeFixtureRepo({ beta });
      expect(gitSync(root, "branch", "--list", FX_BETA_BRANCH), label).toBe("");

      const set = await runJson(root, ["intent", FX_INTENT]);

      expect(okValue(set.metrics, "git.branches"), label).toBe(
        FX_BRANCHES.length,
      );
    }
  });

  it("does not depend on whether the bolt branch still exists", async () => {
    const { root } = makeFixtureRepo({ keepBoltBranches: true });
    const before = await runJson(root, ["intent", FX_INTENT]);
    gitSync(root, "branch", "-q", "-D", FX_BETA_BRANCH);

    const after = await runJson(root, ["intent", FX_INTENT]);

    expect(okValue(before.metrics, "git.branches")).toBe(FX_BRANCHES.length);
    expect(okValue(after.metrics, "git.branches")).toBe(FX_BRANCHES.length);
  });

  it("counts a branch named in several sources once", async () => {
    const { root } = makeFixtureRepo();
    // EN: The topic and inception branches are named again by branch-created rows, next to the git block and the PR.
    // RU: Ветки topic и inception названы еще раз строками branch-created, кроме блока git и PR.
    commitFiles(
      root,
      {
        [intentPath(FX_INTENT, "inception-log.md")]: gitEventsLog(
          "Inception Log",
          [
            {
              timestamp: "2026-10-11T09:00:00Z",
              event: "branch-created",
              branch: FX_TOPIC,
              worktree: FX_TOPIC_WORKTREE,
              commit: "d".repeat(40),
            },
            {
              timestamp: "2026-10-11T09:10:00Z",
              event: "branch-created",
              branch: FX_INCEPTION_BRANCH,
              worktree: FX_INCEPTION_WORKTREE,
              commit: "d".repeat(40),
            },
            {
              timestamp: "2026-10-11T09:30:00Z",
              event: "stage-integrated",
              branch: FX_INCEPTION_BRANCH,
              worktree: FX_INCEPTION_WORKTREE,
              commit: "e".repeat(40),
            },
          ],
        ),
      },
      `docs(${FX_INTENT}): record branch events of the topic`,
    );

    const set = await runJson(root, ["intent", FX_INTENT]);

    expect(okValue(set.metrics, "git.branches")).toBe(FX_BRANCHES.length);
    expect(okValue(set.metrics, "git.worktrees")).toBe(FX_WORKTREES.length);
  });

  it("ignores a null operations branch of the git block", async () => {
    const { root } = makeFixtureRepo({ operationsBranch: null });

    const set = await runJson(root, ["intent", FX_INTENT]);

    expect(okValue(set.metrics, "git.branches")).toBe(FX_BRANCHES.length);
    expect(okValue(set.metrics, "git.branch_name_max_length")).toBe(
      longest(FX_BRANCHES),
    );
  });
});

describe("aidlc-metrics legacy placeholder subjects", () => {
  it("counts an integrate topic with subject as sync without adding the placeholder topic to the branches", async () => {
    // EN: The word topic in integrate topic with ... is a placeholder, not the name of a branch.
    // RU: Слово topic в integrate topic with ... - заполнитель, а не имя ветки.
    const { root } = makeFixtureRepo();
    gitSync(root, "checkout", "-q", "-b", "fx-config");
    commitChange(root, "build(fx-core): add the root test configuration");
    gitSync(root, "checkout", "-q", "dev");
    mergeNoFf(
      root,
      "fx-config",
      `merge(${FX_LEGACY}): integrate topic with root vitest configuration`,
    );
    gitSync(root, "branch", "-q", "-D", "fx-config");

    const set = await runJson(root, ["intent", FX_LEGACY]);

    const branches = [FX_LEGACY_TOPIC, FX_CORE_ONE_BRANCH, FX_CORE_TWO_BRANCH];
    expect(okValue(set.metrics, "git.merge_commits.sync")).toBe(5);
    expect(okValue(set.metrics, "git.merge_commits")).toBe(8);
    expect(okValue(set.metrics, "git.branches")).toBe(branches.length);
    expect(okValue(set.metrics, "git.branch_name_max_length")).toBe(
      longest(branches),
    );
  });
});
