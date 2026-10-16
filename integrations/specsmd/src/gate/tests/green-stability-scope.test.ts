// EN: Tests of story stability-bolt-tests (AC-1..AC-4): the stability step reruns only the locked tests of the bolt plan.
// RU: Тесты истории stability-bolt-tests (AC-1..AC-4): шаг стабильности перезапускает только закрепленные тесты плана болта.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { runGreenGate } from "./green.js";
import { createLock } from "./lock.js";
import {
  FAKE_SEQUENCE_TOOL,
  makeEffective,
  makeProfile,
  vitestJson,
  type FakeTest,
} from "./test-helpers.js";
import type { GateReport, NamesSource, TestLock } from "./types.js";

afterEach(cleanupTempDirs);

const NODE = process.execPath;
const NOW = (): Date => new Date("2026-10-14T14:00:00.000Z");
const PLAN_PATH = "memory-bank/bolts/b1/vc-02-test-plan.md";
const IMPL =
  "export function f(a: number): number {\n  if (a > 1) {\n    return a;\n  }\n  return 0;\n}\n";
const IMPL_NAMES = ["one", "two", "three", "four", "five"];
const impl = (name: string): string => `src/impl.test.ts::${name}`;
const LEGACY = "src/old.test.ts::legacy";
const source = (names: readonly string[]): string =>
  `import { it, expect } from "vitest";\n${names
    .map((name) => `it("${name}", () => { expect(1).toBe(1); });\n`)
    .join("")}`;

const passed = (file: string, name: string): FakeTest => ({
  file,
  name,
  status: "passed",
});
const ALL: FakeTest[] = [
  ...IMPL_NAMES.map((name) => passed("src/impl.test.ts", name)),
  passed("src/old.test.ts", "legacy"),
];
const without = (...names: string[]): FakeTest[] =>
  ALL.filter((item) => !names.includes(item.name));

interface PlanParts {
  readonly criteria?: Record<string, string[]>;
  readonly properties?: string[];
  readonly extensions?: Record<string, string[]>;
}

function planText(parts: PlanParts): string {
  const properties = (parts.properties ?? []).map((test, index) => ({
    ref: `s#AC-${String(index + 1)}`,
    test,
  }));
  const extensions = Object.fromEntries(
    Object.entries(parts.extensions ?? {}).map(([id, tests]) => [
      id,
      { tests, epoch: 2 },
    ]),
  );
  return [
    "# Test plan",
    "",
    "```yaml aidlc-traceability",
    "schema: aidlc-traceability/v1",
    `criteria: ${JSON.stringify(
      Object.fromEntries(
        Object.entries(parts.criteria ?? {}).map(([id, tests]) => [
          id,
          { tests },
        ]),
      ),
    )}`,
    `properties: ${JSON.stringify(properties)}`,
    `extensions: ${JSON.stringify(extensions)}`,
    "```",
    "",
  ].join("\n");
}

interface Setup {
  readonly cwd: string;
  readonly writePlan: (text: string) => void;
  readonly removePlan: () => void;
  readonly rerun: (n: number, tests: readonly FakeTest[]) => void;
  readonly reset: () => void;
  readonly calls: () => string[][];
  readonly selections: () => string[][];
  readonly run: () => Promise<{ exitCode: number; report: GateReport }>;
}

// EN: Names selected by a `{regex}` argument of the form ^(?:a|b)$, sorted.
// RU: Имена, выбранные аргументом `{regex}` вида ^(?:a|b)$, по возрастанию.
function namesOf(regex: string | undefined): string[] {
  return (regex ?? "")
    .replace(/^\^\(\?:/, "")
    .replace(/\)\$$/, "")
    .split("|")
    .sort();
}

async function setup(
  options: { runs?: number; source?: NamesSource } = {},
): Promise<Setup> {
  const cwd = makeRepo({ "src/old.test.ts": source(["legacy"]) });
  const base = gitSync(cwd, "rev-parse", "HEAD");
  writeFiles(cwd, {
    "src/impl.ts": IMPL,
    "src/impl.test.ts": source(IMPL_NAMES),
  });
  const scratch = makeTempDir();
  const seq = join(scratch, "seq.mjs");
  writeFileSync(seq, FAKE_SEQUENCE_TOOL);
  const tests = join(scratch, "tests.json");
  writeFileSync(tests, vitestJson(cwd, ALL));
  const scanned: TestLock = await createLock({
    cwd,
    bolt: "b1",
    config: makeEffective(),
    now: NOW,
    redReport: {
      schema: "aidlc-gate-report/v1",
      gate: "red",
      bolt: "b1",
      round: 0,
      attempt: 1,
      created: "x",
      ok: true,
      exit_code: 0,
      profile: "ts",
      steps: [],
      reviewed_tree: null,
    },
  });
  const entry = scanned.files["src/impl.test.ts"];
  if (entry === undefined) {
    throw new Error("the lock misses src/impl.test.ts");
  }
  const lock: TestLock = {
    ...scanned,
    files: {
      ...scanned.files,
      "src/impl.test.ts": {
        ...entry,
        ...(options.source === undefined
          ? {}
          : { names_source: options.source }),
      },
    },
  };
  const defaults = makeEffective();
  const config = makeEffective({
    thresholds: { ...defaults.thresholds, stability_runs: options.runs ?? 3 },
    profile_config: makeProfile({
      commands: {
        ...makeProfile().commands,
        test: [NODE, seq, "{out}", tests, "0"],
        test_selected: [NODE, seq, "{out}", tests, "0", "{regex}"],
      },
    }),
  });
  const calls = (): string[][] =>
    existsSync(`${tests}.calls`)
      ? readFileSync(`${tests}.calls`, "utf8")
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line) as string[])
      : [];
  return {
    cwd,
    writePlan: (text) => {
      writeFiles(cwd, { [PLAN_PATH]: text });
    },
    removePlan: () => {
      rmSync(join(cwd, PLAN_PATH), { force: true });
    },
    rerun: (n, list) => {
      writeFileSync(`${tests}.${String(n)}`, vitestJson(cwd, list));
    },
    reset: () => {
      rmSync(`${tests}.calls`, { force: true });
      rmSync(`${tests}.count`, { force: true });
    },
    calls,
    // EN: Calls after the first one (the full test step) are the stability reruns.
    // RU: Вызовы после первого (полный шаг тестов) - это повторные запуски стабильности.
    selections: () => calls().slice(1),
    run: () =>
      runGreenGate({
        cwd,
        bolt: "b1",
        round: 1,
        attempt: 1,
        config,
        lock,
        baseCommit: base,
        gatesDir: "memory-bank/bolts/b1/verification/gates",
        now: NOW,
      }),
  };
}

function stability(report: GateReport): { status: string; detail?: unknown } {
  const step = report.steps.find((item) => item.name === "stability");
  if (step === undefined) {
    throw new Error("no stability step");
  }
  return step;
}

const FULL_PLAN: PlanParts = {
  criteria: { "s#AC-1": [impl("one"), LEGACY] },
  properties: [impl("two")],
  extensions: { "f-1": [impl("four")] },
};

describe("green stability scope", () => {
  it("selects exactly the planned criteria, property and extension ids in every rerun", async () => {
    const s = await setup();
    s.writePlan(planText(FULL_PLAN));
    const outcome = await s.run();
    expect(outcome.exitCode).toBe(0);
    const reruns = s.selections();
    expect(reruns).toHaveLength(3);
    for (const call of reruns) {
      expect(namesOf(call.at(-1))).toEqual(["four", "legacy", "one", "two"]);
    }
    expect(stability(outcome.report)).toMatchObject({
      status: "pass",
      detail: { runs: 3, tests: 4, unreported: 0 },
    });
  });

  it("does not select an unplanned locked test of a changed test file", async () => {
    const s = await setup();
    s.writePlan(planText({ criteria: { "s#AC-1": [impl("one")] } }));
    await s.run();
    const reruns = s.selections();
    expect(reruns).toHaveLength(3);
    for (const call of reruns) {
      expect(namesOf(call.at(-1))).toEqual(["one"]);
    }
  });

  it("selects a planned locked test of a test file unchanged since the base commit", async () => {
    const s = await setup();
    s.writePlan(planText({ criteria: { "s#AC-1": [LEGACY] } }));
    const outcome = await s.run();
    expect(outcome.exitCode).toBe(0);
    const reruns = s.selections();
    expect(reruns).toHaveLength(3);
    for (const call of reruns) {
      expect(namesOf(call.at(-1))).toEqual(["legacy"]);
    }
  });

  it("does not select, report flaky or report unreported a planned id missing from the lock", async () => {
    const s = await setup();
    s.writePlan(
      planText({
        criteria: { "s#AC-1": [impl("one"), impl("ghost")] },
        extensions: { "f-1": ["src/missing.test.ts::absent"] },
      }),
    );
    const outcome = await s.run();
    expect(outcome.exitCode).toBe(0);
    for (const call of s.selections()) {
      expect(namesOf(call.at(-1))).toEqual(["one"]);
    }
    expect(outcome.report.flaky_tests).toEqual([]);
    expect(outcome.report.unreported_tests).toEqual([]);
    expect(stability(outcome.report)).toMatchObject({
      status: "pass",
      detail: { tests: 1, unreported: 0 },
    });
  });

  it("is n/a with reason no bolt tests when the test plan file is missing", async () => {
    const s = await setup();
    s.removePlan();
    const outcome = await s.run();
    expect(outcome.exitCode).toBe(0);
    expect(stability(outcome.report)).toEqual({
      name: "stability",
      status: "n/a",
      detail: { reason: "no bolt tests" },
    });
    expect(s.calls()).toHaveLength(1);
  });

  it("is n/a with reason no bolt tests when the test plan has no traceability block", async () => {
    const s = await setup();
    s.writePlan("# Test plan\n\nNo block here.\n");
    const outcome = await s.run();
    expect(outcome.exitCode).toBe(0);
    expect(stability(outcome.report)).toEqual({
      name: "stability",
      status: "n/a",
      detail: { reason: "no bolt tests" },
    });
    expect(s.calls()).toHaveLength(1);
  });

  it("is n/a with reason no bolt tests when every planned id is missing from the lock", async () => {
    const s = await setup();
    s.writePlan(
      planText({
        criteria: { "s#AC-1": [impl("ghost")] },
        properties: ["src/missing.test.ts::absent"],
      }),
    );
    const outcome = await s.run();
    expect(outcome.exitCode).toBe(0);
    expect(stability(outcome.report)).toEqual({
      name: "stability",
      status: "n/a",
      detail: { reason: "no bolt tests" },
    });
    expect(s.calls()).toHaveLength(1);
    expect(outcome.report.flaky_tests).toBeUndefined();
    expect(outcome.report.unreported_tests).toBeUndefined();
  });

  it("classes a planned id failing in one rerun as flaky and ignores a failing unplanned test", async () => {
    const s = await setup();
    s.writePlan(planText({ criteria: { "s#AC-1": [impl("one")] } }));
    const failed = (name: string): FakeTest => ({
      file: "src/impl.test.ts",
      name,
      status: "failed",
      message: "AssertionError: flip",
    });
    s.rerun(2, [failed("one"), failed("three"), ...without("one", "three")]);
    const outcome = await s.run();
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.flaky_tests).toEqual([impl("one")]);
    expect(outcome.report.unreported_tests).toEqual([]);
    expect(stability(outcome.report).status).toBe("fail");
  });

  it("classes a planned id absent from every rerun report as unreported with its names source", async () => {
    const s = await setup({ source: "runner" });
    s.writePlan(
      planText({ criteria: { "s#AC-1": [impl("one"), impl("two")] } }),
    );
    for (const n of [2, 3, 4]) {
      s.rerun(n, without("two", "three"));
    }
    const outcome = await s.run();
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.unreported_tests).toEqual([
      { test: impl("two"), reason: "not-in-report", names_source: "runner" },
    ]);
    expect(outcome.report.flaky_tests).toEqual([]);
    expect(stability(outcome.report)).toMatchObject({
      status: "fail",
      detail: { tests: 2, unreported: 1 },
    });
  });
});

describe("green stability scope properties", () => {
  it("selects exactly the locked bolt ids for any partition of locked names", async () => {
    // EN: Plain example first: two planned names, one unlocked planned id, the rest unplanned.
    // RU: Сначала простой пример: два запланированных имени, один незакрепленный запланированный id, остальные вне плана.
    const s = await setup({ runs: 1 });
    s.writePlan(
      planText({
        criteria: { "s#AC-1": [impl("two"), impl("five"), impl("ghost")] },
      }),
    );
    await s.run();
    expect(namesOf(s.selections()[0]?.at(-1))).toEqual(["five", "two"]);

    await fc.assert(
      fc.asyncProperty(
        fc.subarray([...IMPL_NAMES, "legacy"]),
        fc.boolean(),
        async (planned, addUnlocked) => {
          s.reset();
          const ids = planned.map((name) =>
            name === "legacy" ? LEGACY : impl(name),
          );
          s.writePlan(
            planText({
              criteria: {
                "s#AC-1": addUnlocked ? [...ids, impl("ghost")] : ids,
              },
            }),
          );
          const outcome = await s.run();
          expect(outcome.exitCode).toBe(0);
          if (planned.length === 0) {
            expect(s.calls()).toHaveLength(1);
            expect(stability(outcome.report).status).toBe("n/a");
          } else {
            const reruns = s.selections();
            expect(reruns).toHaveLength(1);
            expect(namesOf(reruns[0]?.at(-1))).toEqual([...planned].sort());
          }
        },
      ),
      { numRuns: 6 },
    );
  }, 120000);
});
