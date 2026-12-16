// EN: Tests of story pr-merge-ci-gate (AC-2..AC-5): the CI gate of `aidlc-git pr merge --confirm` reads the checks of the
// EN: MR/PR through the in-memory `pr_tool`, stops on a failing check, polls pending checks with the fake sleeper and
// EN: clock until they finish or `merge_request.ci_wait_ms` elapses, and decides the empty case by
// EN: `merge_request.require_ci`.
// RU: Тесты истории pr-merge-ci-gate (AC-2..AC-5): шлюз CI команды `aidlc-git pr merge --confirm` читает проверки
// RU: MR/PR через `pr_tool` в памяти, останавливается на упавшей проверке, опрашивает ожидающие проверки с поддельными
// RU: функцией паузы и часами, пока они не завершатся или не истечет `merge_request.ci_wait_ms`, и решает случай без
// RU: проверок по `merge_request.require_ci`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  CI_POLL_MS,
  assertProperty,
  harnessFor,
  makeMergeEnv,
  pollTimes,
  runPrMerge,
  type FakeCheck,
  type MergeHarness,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const CONFIG_PATH = join("memory-bank", "git.yaml");

function mergeRequestLines(entries: Record<string, string>): string[] {
  return [
    "merge_request:",
    ...Object.entries(entries).map(([key, value]) => `  ${key}: ${value}`),
  ];
}

// EN: Every interval between two consecutive polls is at least the minimum poll interval.
// RU: Каждый интервал между двумя последовательными опросами не меньше минимального интервала опроса.
function expectPollIntervals(polls: readonly number[]): void {
  for (let index = 1; index < polls.length; index += 1) {
    expect(
      (polls[index] ?? 0) - (polls[index - 1] ?? 0),
    ).toBeGreaterThanOrEqual(CI_POLL_MS);
  }
}

function expectNotMerged(harness: MergeHarness): void {
  expect(harness.runner.callsOf("merge")).toEqual([]);
  expect(harness.runner.pullRequests.every((pr) => pr.state === "OPEN")).toBe(
    true,
  );
}

function expectMergedOnce(harness: MergeHarness): void {
  expect(harness.runner.callsOf("merge")).toHaveLength(1);
}

describe("CI gate: failing checks", () => {
  it.each([
    { state: "FAILURE" },
    { state: "CANCELLED" },
    { state: "TIMED_OUT" },
    { state: "ACTION_REQUIRED" },
    { state: "cancelled" },
    { state: "STARTUP_FAILURE" },
  ])(
    "pr-merge-ci-gate#AC-2 a check in state $state stops the merge with exit 3 naming the check",
    async ({ state }) => {
      const merge = await makeMergeEnv();
      const harness = harnessFor(merge, {
        checks: [
          [
            { name: "unit-tests", state: "SUCCESS" },
            { name: "e2e-suite", state },
          ],
        ],
      });
      const run = await runPrMerge(merge.env.repo, harness.deps, {
        confirm: true,
      });
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain("e2e-suite");
      expectNotMerged(harness);
      expect(harness.clock.sleeps).toEqual([]);
    },
  );

  it("pr-merge-ci-gate#AC-2 a failing check stops the merge also with require_ci false", async () => {
    const merge = await makeMergeEnv({
      configExtra: mergeRequestLines({ require_ci: "false" }),
    });
    const harness = harnessFor(merge, {
      checks: [[{ name: "security-scan", state: "FAILURE" }]],
    });
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("security-scan");
    expectNotMerged(harness);
  });

  it("pr-merge-ci-gate#AC-2 a check that fails after pending polls stops the merge naming it", async () => {
    const merge = await makeMergeEnv();
    const harness = harnessFor(merge, {
      checks: [
        [{ name: "e2e-suite", state: "PENDING" }],
        [{ name: "e2e-suite", state: "TIMED_OUT" }],
      ],
    });
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("e2e-suite");
    expect(pollTimes(harness.runner)).toHaveLength(2);
    expectNotMerged(harness);
  });
});

describe("CI gate: pending checks", () => {
  it("pr-merge-ci-gate#AC-3 pending checks are polled at intervals of at least 10000 ms and the merge runs once they succeed", async () => {
    const merge = await makeMergeEnv();
    const harness = harnessFor(merge, {
      checks: [
        [
          { name: "build", state: "PENDING" },
          { name: "lint", state: "SUCCESS" },
        ],
        [
          { name: "build", state: "IN_PROGRESS" },
          { name: "lint", state: "SUCCESS" },
        ],
        [
          { name: "build", state: "SUCCESS" },
          { name: "lint", state: "SUCCESS" },
        ],
      ],
    });
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(0);
    const polls = pollTimes(harness.runner);
    expect(polls).toHaveLength(3);
    expectPollIntervals(polls);
    expect(harness.clock.sleeps.length).toBeGreaterThan(0);
    expectMergedOnce(harness);
    const verbs = harness.runner.calls().map((call) => call.argv[2]);
    expect(verbs.indexOf("merge")).toBeGreaterThan(verbs.lastIndexOf("checks"));
  });

  it("pr-merge-ci-gate#AC-3 checks still pending when ci_wait_ms elapses stop the merge with exit 3 naming the pending checks", async () => {
    const wait = 30_000;
    const merge = await makeMergeEnv({
      configExtra: mergeRequestLines({ ci_wait_ms: String(wait) }),
    });
    const harness = harnessFor(merge, {
      checks: [
        [
          { name: "build", state: "PENDING" },
          { name: "preview-deploy", state: "QUEUED" },
          { name: "lint", state: "SUCCESS" },
        ],
      ],
    });
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("build");
    expect(run.err).toContain("preview-deploy");
    expectNotMerged(harness);
    const polls = pollTimes(harness.runner);
    expect(polls.length).toBeGreaterThan(1);
    expectPollIntervals(polls);
    const start = polls[0] ?? 0;
    for (const at of polls.slice(0, -1)) {
      expect(at - start).toBeLessThan(wait);
    }
    expect((polls.at(-1) ?? 0) - start).toBeGreaterThanOrEqual(wait);
  });

  it("pr-merge-ci-gate#AC-3 the dry run never polls and reports pending checks as a failed condition", async () => {
    const merge = await makeMergeEnv();
    const harness = harnessFor(merge, {
      checks: [
        [{ name: "build", state: "PENDING" }],
        [{ name: "build", state: "SUCCESS" }],
      ],
    });
    const run = await runPrMerge(merge.env.repo, harness.deps);
    expect(run.code, run.err).toBe(3);
    expect(`${run.out}\n${run.err}`).toContain("build");
    expect(harness.clock.sleeps).toEqual([]);
    expect(pollTimes(harness.runner).length).toBeLessThanOrEqual(1);
    expectNotMerged(harness);
  });

  it("pr-merge-ci-gate#AC-3 property: for any sequence of pending results, polls are at least 10000 ms apart and the wait ends at the first poll whose elapsed time is not less than ci_wait_ms", async () => {
    const merge = await makeMergeEnv();
    const configFile = join(merge.env.repo, CONFIG_PATH);
    const config = readFileSync(configFile, "utf8");
    await assertProperty(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 8 }),
        fc.integer({ min: 1, max: 100_000 }),
        fc.constantFrom(
          "PENDING",
          "IN_PROGRESS",
          "QUEUED",
          "WAITING",
          "REQUESTED",
          "EXPECTED",
        ),
        async (pendingPolls, wait, pendingState) => {
          writeFileSync(
            configFile,
            `${config}${mergeRequestLines({ ci_wait_ms: String(wait) }).join("\n")}\n`,
          );
          const pending: readonly FakeCheck[] = [
            { name: "build", state: pendingState },
          ];
          const harness = harnessFor(merge, {
            checks: [
              ...Array.from({ length: pendingPolls }, () => pending),
              [{ name: "build", state: "SUCCESS" }],
            ],
          });
          const run = await runPrMerge(merge.env.repo, harness.deps, {
            confirm: true,
          });
          const polls = pollTimes(harness.runner);
          expect(polls.length, run.err).toBeGreaterThan(0);
          expectPollIntervals(polls);
          const start = polls[0] ?? 0;
          for (const at of polls.slice(0, -1)) {
            expect(at - start).toBeLessThan(wait);
          }
          if (polls.length <= pendingPolls) {
            // EN: The last poll was still pending, so the wait ran out at it.
            // RU: Последний опрос еще ожидал, значит ожидание истекло на нем.
            expect(run.code, run.err).toBe(3);
            expect(run.err).toContain("build");
            expect((polls.at(-1) ?? 0) - start).toBeGreaterThanOrEqual(wait);
            expectNotMerged(harness);
          } else {
            expect(polls).toHaveLength(pendingPolls + 1);
            expect(run.code, run.err).toBe(0);
            expectMergedOnce(harness);
          }
        },
      ),
      { numRuns: 20 },
    );
  });
});

const EMPTY_CASES = [
  {
    label: "no checks reported",
    checks: [null] as readonly (readonly FakeCheck[] | null)[],
  },
  {
    label: "an empty check list",
    checks: [[]] as readonly (readonly FakeCheck[] | null)[],
  },
];

describe("CI gate: no checks", () => {
  it.each(EMPTY_CASES)(
    "pr-merge-ci-gate#AC-4 $label with require_ci true stops the merge with exit 3 naming merge_request.require_ci",
    async ({ checks }) => {
      const merge = await makeMergeEnv({
        configExtra: mergeRequestLines({ require_ci: "true" }),
      });
      const harness = harnessFor(merge, { checks });
      const run = await runPrMerge(merge.env.repo, harness.deps, {
        confirm: true,
      });
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain("merge_request.require_ci");
      expectNotMerged(harness);
    },
  );

  it("pr-merge-ci-gate#AC-4 no checks with the default require_ci stops the merge naming merge_request.require_ci", async () => {
    const merge = await makeMergeEnv();
    const harness = harnessFor(merge, { checks: [null] });
    const run = await runPrMerge(merge.env.repo, harness.deps, {
      confirm: true,
    });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("merge_request.require_ci");
    expectNotMerged(harness);
  });

  it.each(EMPTY_CASES)(
    "pr-merge-ci-gate#AC-4 $label with require_ci false satisfies the gate and the merge runs",
    async ({ checks }) => {
      const merge = await makeMergeEnv({
        configExtra: mergeRequestLines({ require_ci: "false" }),
      });
      const harness = harnessFor(merge, { checks });
      const run = await runPrMerge(merge.env.repo, harness.deps, {
        confirm: true,
      });
      expect(run.code, run.err).toBe(0);
      expectMergedOnce(harness);
      expect(harness.clock.sleeps).toEqual([]);
    },
  );
});

describe("CI gate: passing checks", () => {
  it.each([
    { label: "success", states: ["SUCCESS"] },
    { label: "skipped", states: ["SKIPPED"] },
    { label: "neutral", states: ["NEUTRAL"] },
    {
      label: "success, skipped and neutral",
      states: ["SUCCESS", "SKIPPED", "NEUTRAL"],
    },
    { label: "lower-case success and neutral", states: ["success", "neutral"] },
  ])(
    "pr-merge-ci-gate#AC-5 checks in state $label satisfy the gate and the merge runs",
    async ({ states }) => {
      const merge = await makeMergeEnv();
      const harness = harnessFor(merge, {
        checks: [
          states.map((state, index) => ({
            name: `check-${String(index)}`,
            state,
          })),
        ],
      });
      const run = await runPrMerge(merge.env.repo, harness.deps, {
        confirm: true,
      });
      expect(run.code, run.err).toBe(0);
      expectMergedOnce(harness);
      expect(harness.clock.sleeps).toEqual([]);
    },
  );
});
