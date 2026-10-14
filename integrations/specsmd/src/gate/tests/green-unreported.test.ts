// EN: Tests of story unreported-locked-tests-signal (AC-1..AC-3, EC-1): the stability step of the green gate.
// RU: Тесты истории unreported-locked-tests-signal (AC-1..AC-3, EC-1): шаг стабильности зеленых ворот.
import { writeFileSync } from "node:fs";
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
import type {
  EffectiveConfig,
  GateReport,
  NamesSource,
  TestLock,
} from "./types.js";

afterEach(cleanupTempDirs);

const NODE = process.execPath;
const NOW = (): Date => new Date("2026-10-05T14:00:00.000Z");
const IMPL =
  "export function f(a: number): number {\n  if (a > 1) {\n    return a;\n  }\n  return 0;\n}\n";
const IMPL_TEST = `import { it, expect } from "vitest";
it("one", () => { expect(1).toBe(1); });
it("two", () => { expect(2).toBe(2); });
`;
const PLAN_PATH = "memory-bank/bolts/b1/vc-02-test-plan.md";
const PLAN = `# Test plan

\`\`\`yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "s#AC-1": { tests: ["src/impl.test.ts::one", "src/impl.test.ts::two"] }
properties: []
extensions: {}
\`\`\`
`;
const ONE = "src/impl.test.ts::one";
const TWO = "src/impl.test.ts::two";
const PASSED_ONE: FakeTest = {
  file: "src/impl.test.ts",
  name: "one",
  status: "passed",
};
const PASSED_TWO: FakeTest = {
  file: "src/impl.test.ts",
  name: "two",
  status: "passed",
};
// EN: A test of another file keeps a rerun report non-empty when it omits the locked tests.
// RU: Тест другого файла не дает отчету повторного запуска стать пустым, когда в нем нет зафиксированных тестов.
const OTHER: FakeTest = {
  file: "src/other.test.ts",
  name: "other",
  status: "passed",
};
const FAILED = (name: string): FakeTest => ({
  file: "src/impl.test.ts",
  name,
  status: "failed",
  message: "AssertionError: flip",
});

interface Project {
  readonly cwd: string;
  readonly tests: string;
  readonly cwdReport: (tests: readonly FakeTest[]) => string;
  readonly rerun: (n: number, content: string) => void;
  readonly run: () => Promise<{ exitCode: number; report: GateReport }>;
}

async function project(source: NamesSource): Promise<Project> {
  const cwd = makeRepo({});
  const base = gitSync(cwd, "rev-parse", "HEAD");
  writeFiles(cwd, {
    "src/impl.ts": IMPL,
    "src/impl.test.ts": IMPL_TEST,
    [PLAN_PATH]: PLAN,
  });
  const scratch = makeTempDir();
  const seq = join(scratch, "seq.mjs");
  writeFileSync(seq, FAKE_SEQUENCE_TOOL);
  const tests = join(scratch, "tests.json");
  const body = (list: readonly FakeTest[]): string => vitestJson(cwd, list);
  writeFileSync(tests, body([PASSED_ONE, PASSED_TWO]));
  const scanned = await createLock({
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
      "src/impl.test.ts": { ...entry, names_source: source },
    },
  };
  const config: EffectiveConfig = makeEffective({
    profile_config: makeProfile({
      commands: {
        ...makeProfile().commands,
        test: [NODE, seq, "{out}", tests, "0"],
      },
    }),
  });
  return {
    cwd,
    tests,
    cwdReport: body,
    rerun(n, content) {
      writeFileSync(`${tests}.${String(n)}`, content);
    },
    run() {
      return runGreenGate({
        cwd,
        bolt: "b1",
        round: 1,
        attempt: 1,
        config,
        lock,
        baseCommit: base,
        gatesDir: "memory-bank/bolts/b1/verification/gates",
        now: NOW,
      });
    },
  };
}

// EN: Reruns 2..4 are the three stability reruns (run 1 is the full test step).
// RU: Запуски 2..4 - три повторных запуска (запуск 1 - полный шаг тестов).
function setReruns(
  p: Project,
  reports: readonly (readonly FakeTest[])[],
): void {
  reports.forEach((list, index) => {
    p.rerun(index + 2, p.cwdReport(list));
  });
}

function stability(report: GateReport): { status: string; detail?: unknown } {
  const step = report.steps.find((item) => item.name === "stability");
  if (step === undefined) {
    throw new Error("no stability step");
  }
  return step;
}

describe("green stability unreported tests", () => {
  it("an id absent from every rerun is unreported with reason and names_source, not flaky", async () => {
    for (const source of ["scan", "runner"] as const) {
      const p = await project(source);
      setReruns(p, [
        [PASSED_TWO, OTHER],
        [PASSED_TWO, OTHER],
        [PASSED_TWO, OTHER],
      ]);
      const outcome = await p.run();
      expect(outcome.report.unreported_tests).toEqual([
        { test: ONE, reason: "not-in-report", names_source: source },
      ]);
      expect(outcome.report.flaky_tests).toEqual([]);
      expect(outcome.exitCode).toBe(3);
    }
  });

  it("stability fails with a problem naming the ids and the re-lock/amend hint", async () => {
    const p = await project("runner");
    setReruns(p, [[OTHER], [OTHER], [OTHER]]);
    const outcome = await p.run();
    expect(outcome.exitCode).toBe(3);
    expect(stability(outcome.report).status).toBe("fail");
    expect(outcome.report.problems ?? []).toContain(
      `stability: locked tests not reported by the runner: ${ONE}, ${TWO}; re-lock the test names or amend them through aidlc-gate conflict`,
    );
    expect(stability(outcome.report).detail).toMatchObject({ unreported: 2 });
    expect(outcome.report.unreported_tests?.map((item) => item.test)).toEqual([
      ONE,
      TWO,
    ]);
    expect(
      outcome.report.steps.find((item) => item.name === "coverage")?.status,
    ).toBe("skipped");
  });

  it("a test failing in one of three reruns is flaky, not unreported", async () => {
    const p = await project("scan");
    setReruns(p, [
      [PASSED_TWO, FAILED("one")],
      [PASSED_ONE, PASSED_TWO],
      [PASSED_ONE, PASSED_TWO],
    ]);
    const outcome = await p.run();
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.flaky_tests).toEqual([ONE]);
    expect(outcome.report.unreported_tests).toEqual([]);
    expect(outcome.report.problems?.join("\n") ?? "").not.toMatch(
      /not reported by the runner/,
    );
  });

  it("reruns without a report make all ids flaky and record a problem", async () => {
    const p = await project("scan");
    setReruns(p, [[PASSED_ONE, PASSED_TWO]]);
    p.rerun(2, "not a report");
    p.rerun(3, "not a report");
    p.rerun(4, "not a report");
    const outcome = await p.run();
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.flaky_tests).toEqual([ONE, TWO]);
    expect(outcome.report.unreported_tests).toEqual([]);
    const problems = outcome.report.problems ?? [];
    for (const n of [2, 3, 4]) {
      expect(problems).toContain(
        `stability rerun ${String(n - 1)} produced no test report`,
      );
    }
  });

  it("an id omitted by every produced report stays unreported when another rerun has no report", async () => {
    const p = await project("scan");
    setReruns(p, [
      [PASSED_TWO, OTHER],
      [PASSED_TWO, OTHER],
    ]);
    p.rerun(4, "not a report");
    const outcome = await p.run();
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.unreported_tests).toEqual([
      { test: ONE, reason: "not-in-report", names_source: "scan" },
    ]);
    expect(outcome.report.flaky_tests).toEqual([TWO]);
    expect(outcome.report.problems ?? []).toContain(
      "stability rerun 3 produced no test report",
    );
  });
});

type Outcome = "passed" | "failed" | "missing";

function reportOf(name: string, outcome: Outcome): FakeTest[] {
  if (outcome === "missing") {
    return [];
  }
  return [
    outcome === "passed"
      ? { file: "src/impl.test.ts", name, status: "passed" }
      : FAILED(name),
  ];
}

describe("green stability classification properties", () => {
  it("lists an id in at most one of unreported and flaky, unreported exactly when every report omits it", async () => {
    // EN: Plain example first: id one is omitted by all reruns, id two fails once.
    // RU: Сначала простой пример: тест one отсутствует во всех повторных запусках, two падает один раз.
    const example = await project("scan");
    setReruns(example, [
      [FAILED("two"), OTHER],
      [PASSED_TWO, OTHER],
      [PASSED_TWO, OTHER],
    ]);
    const exampleOutcome = await example.run();
    expect(exampleOutcome.report.unreported_tests?.map((i) => i.test)).toEqual([
      ONE,
    ]);
    expect(exampleOutcome.report.flaky_tests).toEqual([TWO]);

    const p = await project("runner");
    const outcome = fc.constantFrom<Outcome>("passed", "failed", "missing");
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.tuple(outcome, outcome), { minLength: 3, maxLength: 3 }),
        async (runs) => {
          for (const suffix of ["count"]) {
            writeFileSync(`${p.tests}.${suffix}`, "0");
          }
          setReruns(
            p,
            runs.map(([one, two]) => [
              ...reportOf("one", one),
              ...reportOf("two", two),
              OTHER,
            ]),
          );
          const result = await p.run();
          const unreported = (result.report.unreported_tests ?? []).map(
            (item) => item.test,
          );
          const flaky = result.report.flaky_tests ?? [];
          const expectedUnreported = [
            ["one", runs.map((run) => run[0])],
            ["two", runs.map((run) => run[1])],
          ]
            .filter(([, list]) =>
              (list as Outcome[]).every((item) => item === "missing"),
            )
            .map(([name]) => `src/impl.test.ts::${String(name)}`);
          const expectedFlaky = [
            ["one", runs.map((run) => run[0])],
            ["two", runs.map((run) => run[1])],
          ]
            .filter(([, list]) =>
              (list as Outcome[]).some((item) => item !== "passed"),
            )
            .map(([name]) => `src/impl.test.ts::${String(name)}`)
            .filter((id) => !expectedUnreported.includes(id));
          expect(unreported).toEqual(expectedUnreported);
          expect(flaky).toEqual(expectedFlaky);
          expect(unreported.filter((id) => flaky.includes(id))).toEqual([]);
        },
      ),
      { numRuns: 8 },
    );
  }, 120000);
});
