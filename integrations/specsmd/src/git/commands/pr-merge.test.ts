// EN: Tests of story pr-merge-command (AC-1..AC-6) and of the merge part of story publish-merge-failure-report (AC-1,
// EN: AC-2): `aidlc-git pr merge --intent <id> [--confirm]` against a delivery fixture whose topic branch is pushed to a
// EN: bare local remote and has a suite result, with an in-memory `pr_tool` passed as `prRunner` that records every call.
// RU: Тесты истории pr-merge-command (AC-1..AC-6) и части слияния истории publish-merge-failure-report (AC-1, AC-2):
// RU: `aidlc-git pr merge --intent <id> [--confirm]` на фикстуре доставки, чья ветка topic отправлена в локальный
// RU: bare-remote и имеет результат набора проверок, с `pr_tool` в памяти, передаваемым как `prRunner` и записывающим
// RU: каждый вызов.
import { existsSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  makeSuiteProbe,
  resultFileOf,
  suiteConfigLines,
} from "../suite/test-helpers.js";
import {
  INTENT_ID,
  MERGE_FORBIDDEN_FLAGS,
  MERGE_OID,
  PR_NUMBER,
  PR_URL,
  REQUIREMENTS_PATH,
  TOPIC,
  advanceRemote,
  assertProperty,
  harnessFor,
  headOf,
  intentRequirementsMd,
  makeMergeEnv,
  mrChangingCalls,
  openPullRequest,
  recordSuiteResult,
  refsOf,
  reportLine,
  requirementsMd,
  runPrMerge,
  writeAndCommit,
  type FakePrRunnerOptions,
  type MergeEnv,
  type MergeHarness,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

// EN: Configuration lines that make a missing CI check list acceptable.
// RU: Строки конфигурации, при которых отсутствие проверок CI допустимо.
const CI_OFF = ["merge_request:", "  require_ci: false"];

const MERGE_ERROR =
  "GraphQL: Head branch was modified. Review and try the merge again. (mergePullRequest)";

// EN: The merge command that the dry run prints for the fixture.
// RU: Команда слияния, которую печатает пробный запуск для фикстуры.
function mergeCommand(merge: MergeEnv): string {
  return `${merge.tool.path} pr merge ${String(PR_NUMBER)} --merge --match-head-commit ${merge.sha}`;
}

// EN: No merge, no create and no other change of an MR/PR was requested, every MR/PR is open and the configured
// EN: executable was never started.
// RU: Слияние, создание и иные изменения MR/PR не запрашивались, каждый MR/PR открыт, а настроенный исполняемый файл
// RU: ни разу не запускался.
function expectNothingMerged(merge: MergeEnv, harness: MergeHarness): void {
  expect(harness.runner.callsOf("merge")).toEqual([]);
  expect(harness.runner.callsOf("create")).toEqual([]);
  expect(mrChangingCalls(harness.runner)).toEqual([]);
  expect(harness.runner.pullRequests.every((pr) => pr.state === "OPEN")).toBe(
    true,
  );
  expect(merge.tool.calls()).toEqual([]);
}

describe("pr merge without --confirm", () => {
  it("pr-merge-command#AC-1 dry run prints the preconditions and the merge command, calls no merge and exits 0", async () => {
    const merge = await makeMergeEnv();
    const harness = harnessFor(merge);
    const before = refsOf(merge.env.bare);
    const run = await runPrMerge(merge.env.repo, harness.deps);
    expect(run.code, run.err).toBe(0);
    const text = `${run.out}\n${run.err}`;
    expect(text).toContain(mergeCommand(merge));
    for (const precondition of [
      /MR\/PR/,
      /head/i,
      /suite/i,
      /mergeable/i,
      /\bCI\b|check/i,
    ]) {
      expect(text).toMatch(precondition);
    }
    expectNothingMerged(merge, harness);
    expect(harness.clock.sleeps).toEqual([]);
    expect(refsOf(merge.env.bare)).toBe(before);
  });

  it("pr-merge-command#AC-1 dry run exits 3 and names the failed precondition", async () => {
    const merge = await makeMergeEnv({ suite: null });
    const harness = harnessFor(merge);
    const before = refsOf(merge.env.bare);
    const run = await runPrMerge(merge.env.repo, harness.deps);
    expect(run.code, run.err).toBe(3);
    expect(`${run.out}\n${run.err}`).toMatch(/suite/i);
    expectNothingMerged(merge, harness);
    expect(refsOf(merge.env.bare)).toBe(before);
  });
});

interface RefusalCase {
  readonly label: string;
  /** EN: Changes the fixture and returns the runner options. RU: Меняет фикстуру и возвращает параметры исполнителя. */
  readonly arrange: (
    merge: MergeEnv,
  ) => Omit<FakePrRunnerOptions, "program" | "bare">;
  readonly suite?: null;
  /** EN: Fragments that name the failed check. RU: Фрагменты, называющие упавшую проверку. */
  readonly named: readonly (RegExp | string)[];
  /** EN: The CI gate is the failed check, so its checks are read. RU: Упавшая проверка - шлюз CI, поэтому его проверки читаются. */
  readonly ciReached: boolean;
}

const REFUSALS: readonly RefusalCase[] = [
  {
    label: "no open MR/PR",
    arrange: () => ({ pullRequests: [] }),
    named: [/MR\/PR/, TOPIC],
    ciReached: false,
  },
  {
    label: "two open MR/PRs",
    arrange: (merge) => ({
      pullRequests: [
        openPullRequest(merge.sha),
        openPullRequest(merge.sha, {
          number: PR_NUMBER + 1,
          url: `https://example.invalid/acme/demo/pull/${String(PR_NUMBER + 1)}`,
        }),
      ],
    }),
    named: [/MR\/PR/],
    ciReached: false,
  },
  {
    label: "the head differs from the local tip",
    arrange: (merge) => {
      writeAndCommit(
        merge.env.topicDir,
        { "later.txt": "later\n" },
        "later work",
      );
      return {};
    },
    named: [/local/i],
    ciReached: false,
  },
  {
    label: "the head differs from the remote tip",
    arrange: (merge) => {
      advanceRemote(merge.env.bare, TOPIC, { "remote.txt": "remote\n" });
      return {};
    },
    named: [/remote/i],
    ciReached: false,
  },
  {
    label: "no suite result for the head",
    suite: null,
    arrange: () => ({}),
    named: [/suite/i],
    ciReached: false,
  },
  {
    label: "the MR/PR has conflicts",
    arrange: (merge) => ({
      pullRequests: [openPullRequest(merge.sha, { mergeable: "CONFLICTING" })],
    }),
    named: [/mergeable|conflict/i],
    ciReached: false,
  },
  {
    label: "the mergeability is unknown",
    arrange: (merge) => ({
      pullRequests: [openPullRequest(merge.sha, { mergeable: "UNKNOWN" })],
    }),
    named: [/mergeable|unknown/i],
    ciReached: false,
  },
  {
    label: "a CI check fails",
    arrange: () => ({
      checks: [[{ name: "integration-build", state: "FAILURE" }]],
    }),
    named: ["integration-build"],
    ciReached: true,
  },
];

describe("pr merge --confirm preconditions", () => {
  it.each(REFUSALS)(
    "pr-merge-command#AC-2 --confirm refuses with exit 3 and names the check when $label",
    async ({ arrange, suite, named, ciReached }) => {
      const merge = await makeMergeEnv(suite === null ? { suite: null } : {});
      const harness = harnessFor(merge, arrange(merge));
      const before = refsOf(merge.env.bare);
      const run = await runPrMerge(merge.env.repo, harness.deps, {
        confirm: true,
      });
      expect(run.code, run.err).toBe(3);
      for (const fragment of named) {
        if (typeof fragment === "string") {
          expect(run.err).toContain(fragment);
        } else {
          expect(run.err).toMatch(fragment);
        }
      }
      expectNothingMerged(merge, harness);
      if (!ciReached) {
        expect(harness.runner.callsOf("checks")).toEqual([]);
      }
      expect(refsOf(merge.env.bare)).toBe(before);
    },
  );

  it("pr-merge-command#AC-2 the first failed check in the order stops the command and the later checks are not evaluated", async () => {
    const failingCi = { checks: [[{ name: "late-ci", state: "FAILURE" }]] };
    // EN: Head differs from the local tip and the MR/PR has conflicts: the head check is named, not the conflict.
    // RU: Вершина отличается от локальной и у MR/PR конфликты: называется проверка вершины, а не конфликт.
    const headFirst = await makeMergeEnv();
    writeAndCommit(headFirst.env.topicDir, { "later.txt": "later\n" });
    const headHarness = harnessFor(headFirst, {
      pullRequests: [
        openPullRequest(headFirst.sha, { mergeable: "CONFLICTING" }),
      ],
      ...failingCi,
    });
    const headRun = await runPrMerge(headFirst.env.repo, headHarness.deps, {
      confirm: true,
    });
    expect(headRun.code, headRun.err).toBe(3);
    expect(headRun.err).toMatch(/local/i);
    expect(headRun.err).not.toContain("CONFLICTING");
    expect(headHarness.runner.callsOf("checks")).toEqual([]);
    // EN: No suite result and conflicts: the suite result is named, not the conflict.
    // RU: Нет результата набора и есть конфликты: называется результат набора, а не конфликт.
    const suiteFirst = await makeMergeEnv({ suite: null });
    const suiteHarness = harnessFor(suiteFirst, {
      pullRequests: [
        openPullRequest(suiteFirst.sha, { mergeable: "CONFLICTING" }),
      ],
      ...failingCi,
    });
    const suiteRun = await runPrMerge(suiteFirst.env.repo, suiteHarness.deps, {
      confirm: true,
    });
    expect(suiteRun.code, suiteRun.err).toBe(3);
    expect(suiteRun.err).toContain("aidlc-git intent finish");
    expect(suiteRun.err).not.toContain("CONFLICTING");
    expect(suiteHarness.runner.callsOf("checks")).toEqual([]);
    // EN: Conflicts and a failing CI check: the conflict is named and the checks are never read.
    // RU: Конфликты и упавшая проверка CI: называется конфликт, а проверки не читаются.
    const conflictFirst = await makeMergeEnv();
    const conflictHarness = harnessFor(conflictFirst, {
      pullRequests: [
        openPullRequest(conflictFirst.sha, { mergeable: "CONFLICTING" }),
      ],
      ...failingCi,
    });
    const conflictRun = await runPrMerge(
      conflictFirst.env.repo,
      conflictHarness.deps,
      { confirm: true },
    );
    expect(conflictRun.code, conflictRun.err).toBe(3);
    expect(conflictRun.err).toMatch(/mergeable|conflict/i);
    expect(conflictRun.err).not.toContain("late-ci");
    expect(conflictHarness.runner.callsOf("checks")).toEqual([]);
    for (const harness of [headHarness, suiteHarness, conflictHarness]) {
      expect(harness.runner.callsOf("merge")).toEqual([]);
    }
  });
});

describe("pr merge suite result", () => {
  it("pr-merge-command#AC-3 a missing suite result names aidlc-git intent finish and runs no suite command", async () => {
    const probe = makeSuiteProbe();
    const merge = await makeMergeEnv({
      configExtra: suiteConfigLines([probe.command("suite-run")]),
      suite: null,
    });
    const harness = harnessFor(merge);
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("aidlc-git intent finish");
    expect(probe.calls()).toEqual([]);
    expect(existsSync(resultFileOf(merge.env.repo, merge.sha))).toBe(false);
    expectNothingMerged(merge, harness);
  });

  it.each([
    {
      label: "a failed suite result of the head",
      write: (merge: MergeEnv) =>
        recordSuiteResult(merge.commonDir, merge.sha, "failed"),
    },
    {
      label: "a skipped suite result of the head",
      write: (merge: MergeEnv) =>
        recordSuiteResult(merge.commonDir, merge.sha, "skipped"),
    },
    {
      label: "a passed result of another commit",
      write: (merge: MergeEnv) =>
        recordSuiteResult(merge.commonDir, merge.env.base, "passed"),
    },
  ])(
    "pr-merge-command#AC-3 $label is refused with exit 3 naming the suite result",
    async ({ write }) => {
      const merge = await makeMergeEnv({ suite: null });
      await write(merge);
      const harness = harnessFor(merge);
      const run = await runPrMerge(merge.env.repo, harness.deps, {
        confirm: true,
      });
      expect(run.code, run.err).toBe(3);
      expect(run.err).toMatch(/suite/i);
      expectNothingMerged(merge, harness);
    },
  );
});

describe("pr merge --confirm when every check holds", () => {
  it("pr-merge-command#AC-4 the merge call is gh pr merge with --merge and --match-head-commit, and the URL and the merge commit are printed", async () => {
    const merge = await makeMergeEnv();
    const harness = harnessFor(merge);
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(0);
    const merges = harness.runner.callsOf("merge");
    expect(merges.map((call) => call.argv)).toEqual([
      [
        merge.tool.path,
        "pr",
        "merge",
        String(PR_NUMBER),
        "--merge",
        "--match-head-commit",
        merge.sha,
      ],
    ]);
    const calls = harness.runner.calls();
    const mergeIndex = calls.findIndex((call) => call.argv[2] === "merge");
    const lastChecks = calls.map((call) => call.argv[2]).lastIndexOf("checks");
    expect(lastChecks).toBeGreaterThanOrEqual(0);
    expect(mergeIndex).toBeGreaterThan(lastChecks);
    expect(run.out).toContain(PR_URL);
    expect(run.out).toContain(MERGE_OID);
    expect(harness.runner.callsOf("create")).toEqual([]);
    expect(mrChangingCalls(harness.runner)).toEqual([]);
    expect(merge.tool.calls()).toEqual([]);
  });

  it("pr-merge-command#AC-4 with pr_tool glab the merge call is glab mr merge with --sha and --yes", async () => {
    const merge = await makeMergeEnv({ toolName: "glab", configExtra: CI_OFF });
    const harness = harnessFor(merge);
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(0);
    expect(harness.runner.callsOf("merge").map((call) => call.argv)).toEqual([
      [
        merge.tool.path,
        "mr",
        "merge",
        String(PR_NUMBER),
        "--sha",
        merge.sha,
        "--yes",
      ],
    ]);
    expect(run.out).toContain(PR_URL);
    expect(run.out).toContain(MERGE_OID);
    expect(merge.tool.calls()).toEqual([]);
  });

  it("pr-merge-command#AC-5 property: for any MR/PR number and head SHA, with gh and glab, the merge argv holds none of --admin, --auto, --squash, --rebase, --delete-branch", async () => {
    const fixtures = {
      gh: await makeMergeEnv({ configExtra: CI_OFF }),
      glab: await makeMergeEnv({ toolName: "glab", configExtra: CI_OFF }),
    };
    let round = 0;
    await assertProperty(
      fc.asyncProperty(
        fc.constantFrom("gh" as const, "glab" as const),
        fc.integer({ min: 1, max: 999_999 }),
        fc.string({ maxLength: 16 }),
        async (tool, number, content) => {
          const merge = fixtures[tool];
          round += 1;
          writeAndCommit(
            merge.env.topicDir,
            { "round.txt": `${String(round)}\n${content}\n` },
            `round ${String(round)}`,
          );
          gitSync(
            merge.env.topicDir,
            "push",
            "-q",
            "origin",
            `refs/heads/${TOPIC}:refs/heads/${TOPIC}`,
          );
          const sha = headOf(merge.env.topicDir);
          await recordSuiteResult(merge.commonDir, sha, "passed");
          const harness = harnessFor(merge, {
            pullRequests: [
              openPullRequest(sha, {
                number,
                url: `https://example.invalid/acme/demo/pull/${String(number)}`,
              }),
            ],
            checks: [null],
          });
          const run = await runPrMerge(merge.env.repo, harness.deps, {
            confirm: true,
          });
          expect(run.code, run.err).toBe(0);
          const merges = harness.runner.callsOf("merge");
          expect(merges).toHaveLength(1);
          const argv = merges[0]?.argv ?? [];
          const forbidden: readonly string[] = MERGE_FORBIDDEN_FLAGS;
          expect(
            argv.filter((element) =>
              forbidden.some(
                (flag) => element === flag || element.startsWith(`${flag}=`),
              ),
            ),
          ).toEqual([]);
          expect(argv).toEqual(
            tool === "gh"
              ? [
                  merge.tool.path,
                  "pr",
                  "merge",
                  String(number),
                  "--merge",
                  "--match-head-commit",
                  sha,
                ]
              : [
                  merge.tool.path,
                  "mr",
                  "merge",
                  String(number),
                  "--sha",
                  sha,
                  "--yes",
                ],
          );
        },
      ),
      { numRuns: 10 },
    );
  });
});

describe("pr merge intent refusals", () => {
  it.each([
    {
      label: "an unknown intent id",
      intent: "ghost-9f8e7d6c",
      arrange: (): void => undefined,
      named: "ghost-9f8e7d6c",
    },
    {
      label: "an intent without a git block",
      intent: INTENT_ID,
      arrange: (merge: MergeEnv): void => {
        writeAndCommit(
          merge.env.repo,
          { [REQUIREMENTS_PATH]: intentRequirementsMd(undefined) },
          "drop the git block of the intent",
        );
      },
      named: INTENT_ID,
    },
    {
      label: "an intent whose target is its topic",
      intent: INTENT_ID,
      arrange: (merge: MergeEnv): void => {
        writeAndCommit(
          merge.env.repo,
          {
            [REQUIREMENTS_PATH]: requirementsMd({
              schema: "aidlc-git-state/v2",
              topic_branch: TOPIC,
              target_branch: TOPIC,
              topic_worktree: merge.env.topicDir,
              provider: "git",
            }),
          },
          "record the topic branch as the target",
        );
      },
      named: TOPIC,
    },
  ])(
    "pr-merge-command#AC-6 $label is refused with exit 3 before any pr_tool call, with and without --confirm",
    async ({ intent, arrange, named }) => {
      const merge = await makeMergeEnv();
      arrange(merge);
      for (const confirm of [false, true]) {
        const harness = harnessFor(merge);
        const run = await runPrMerge(merge.env.repo, harness.deps, {
          confirm,
          intent,
        });
        expect(run.code, run.err).toBe(3);
        expect(run.err).toContain(named);
        expect(harness.runner.calls()).toEqual([]);
      }
      expect(merge.tool.calls()).toEqual([]);
    },
  );
});

describe("pr merge failure report", () => {
  it("publish-merge-failure-report#AC-1 a failed merge call exits 1 and prints the finished steps, the failed step with the pr_tool error, the MR/PR URL and the remaining commands", async () => {
    const merge = await makeMergeEnv();
    const harness = harnessFor(merge, {
      mergeReply: { status: 1, stderr: `${MERGE_ERROR}\n` },
    });
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(1);
    expect(reportLine(run.err, "finished")).toBeDefined();
    expect(reportLine(run.err, "failed")).toContain("pr merge");
    expect(run.err).toContain(MERGE_ERROR);
    expect(reportLine(run.err, "MR/PR")).toContain(PR_URL);
    expect(reportLine(run.err, "remaining")).toBeDefined();
  });

  it("publish-merge-failure-report#AC-2 after a failed merge the runner saw one merge call with the same flags and no close, edit or rebase call, and the MR/PR stays open", async () => {
    const merge = await makeMergeEnv();
    const harness = harnessFor(merge, {
      mergeReply: { status: 1, stderr: `${MERGE_ERROR}\n` },
    });
    const before = refsOf(merge.env.bare);
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(1);
    expect(harness.runner.callsOf("merge").map((call) => call.argv)).toEqual([
      [
        merge.tool.path,
        "pr",
        "merge",
        String(PR_NUMBER),
        "--merge",
        "--match-head-commit",
        merge.sha,
      ],
    ]);
    expect(mrChangingCalls(harness.runner)).toEqual([]);
    expect(harness.runner.callsOf("create")).toEqual([]);
    expect(harness.runner.pullRequests.map((pr) => pr.state)).toEqual([
      "OPEN",
    ]);
    expect(refsOf(merge.env.bare)).toBe(before);
    expect(merge.tool.calls()).toEqual([]);
  });
});
