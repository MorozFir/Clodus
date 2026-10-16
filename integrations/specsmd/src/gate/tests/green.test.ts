// EN: Tests of story green-gate-changed-line-coverage (AC-1..AC-6, EC-1..EC-3).
// RU: Тесты истории green-gate-changed-line-coverage (AC-1..AC-6, EC-1..EC-3).
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { writeTreeOfWorkTree } from "../../shared/git.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { validateGateReport } from "./gate-report.js";
import { runGreenGate, type GreenGateOptions } from "./green.js";
import { createLock } from "./lock.js";
import {
  checkSchema,
  FAKE_SEQUENCE_TOOL,
  FAKE_TOOL,
  fixture,
  makeEffective,
  makeProfile,
  readSchema,
  vitestJson,
  type FakeTest,
} from "./test-helpers.js";
import type {
  Command,
  EffectiveConfig,
  GateReport,
  TestLock,
} from "./types.js";

afterEach(cleanupTempDirs);

const NODE = process.execPath;
const NOW = (): Date => new Date("2026-10-05T14:00:00.000Z");
const OK: Command = [NODE, "-e", "process.exit(0)"];
const FAIL: Command = [
  NODE,
  "-e",
  "console.error('boom line'); process.exit(1)",
];

const IMPL =
  "export function f(a: number): number {\n  if (a > 1) {\n    return a;\n  }\n  return 0;\n}\n";
const IMPL_TEST = `import { it, expect } from "vitest";
it("one", () => { expect(1).toBe(1); });
it("two", () => { expect(2).toBe(2); });
`;
const PASS_TESTS: FakeTest[] = [
  { file: "src/impl.test.ts", name: "one", status: "passed" },
  { file: "src/impl.test.ts", name: "two", status: "passed" },
];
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
const FULL_LCOV =
  "SF:src/impl.ts\nDA:1,1\nDA:2,1\nDA:3,1\nDA:5,1\nDA:6,1\nend_of_record\n";

interface Project {
  cwd: string;
  tool: string;
  seq: string;
  base: string;
  lock: TestLock;
  file: (name: string, content: string) => string;
  options: (overrides?: Partial<GreenGateOptions>) => GreenGateOptions;
  config: (
    commands: Partial<
      Record<
        keyof EffectiveConfig["profile_config"]["commands"],
        Command | null
      >
    >,
    extra?: Partial<EffectiveConfig>,
  ) => EffectiveConfig;
  calls: (report: string) => string[][];
}

async function project(
  files: Record<string, string> = {},
  afterBase: Record<string, string> = {
    "src/impl.ts": IMPL,
    "src/impl.test.ts": IMPL_TEST,
  },
  withPlan = true,
): Promise<Project> {
  const cwd = makeRepo(files);
  const base = gitSync(cwd, "rev-parse", "HEAD");
  writeFiles(cwd, afterBase);
  // EN: The stability step reruns the tests listed in the traceability block of the bolt test plan.
  // RU: Шаг стабильности перезапускает тесты из блока трассировки плана тестов болта.
  if (withPlan) {
    writeFiles(cwd, { [PLAN_PATH]: PLAN });
  }
  const scratch = makeTempDir();
  const tool = join(scratch, "fake.mjs");
  const seq = join(scratch, "seq.mjs");
  writeFileSync(tool, FAKE_TOOL);
  writeFileSync(seq, FAKE_SEQUENCE_TOOL);
  const lockConfig = makeEffective();
  const lock = await createLock({
    cwd,
    bolt: "b1",
    config: lockConfig,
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
  const self: Project = {
    cwd,
    tool,
    seq,
    base,
    lock,
    file(name, content) {
      const path = join(scratch, name);
      writeFileSync(path, content);
      return path;
    },
    config(commands, extra = {}) {
      return makeEffective({
        profile_config: makeProfile({
          commands: {
            build: null,
            typecheck: null,
            lint: null,
            test: OK,
            test_selected: null,
            coverage: null,
            mutation: null,
            ...commands,
          },
        }),
        ...extra,
      });
    },
    options(overrides = {}) {
      return {
        cwd,
        bolt: "b1",
        round: 1,
        attempt: 1,
        config: self.config({ test: OK }),
        lock,
        baseCommit: base,
        gatesDir: "memory-bank/bolts/b1/verification/gates",
        now: NOW,
        ...overrides,
      };
    },
    calls(report) {
      const path = `${report}.calls`;
      return existsSync(path)
        ? readFileSync(path, "utf8")
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line) as string[])
        : [];
    },
  };
  return self;
}

function stepStatuses(report: GateReport): Record<string, string> {
  return Object.fromEntries(
    report.steps.map((step) => [step.name, step.status]),
  );
}

describe("clean implementation (AC-1)", () => {
  it("passes every step, records reviewed_tree and exits 0", async () => {
    const p = await project();
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const lcov = p.file("lcov.info", FULL_LCOV);
    const config = p.config({
      build: OK,
      typecheck: OK,
      lint: OK,
      test: [NODE, p.tool, "{out}", tests, "0"],
      coverage: [NODE, p.tool, "{dir}/lcov.info", lcov, "0"],
    });
    const outcome = await runGreenGate(p.options({ config }));
    expect(outcome.exitCode).toBe(GATE_EXIT.PASS);
    const report = outcome.report;
    expect(report).toMatchObject({
      gate: "green",
      ok: true,
      exit_code: 0,
      lock_epoch: 1,
      profile: "ts",
    });
    expect(stepStatuses(report)).toEqual({
      tamper: "pass",
      build: "pass",
      typecheck: "pass",
      lint: "pass",
      test: "pass",
      stability: "pass",
      coverage: "pass",
      mutation: "skipped",
    });
    expect(report.reviewed_tree).toBe(
      await writeTreeOfWorkTree(p.cwd, p.base, { exclude: ["memory-bank"] }),
    );
    expect(outcome.reportPath).toBe(
      join(p.cwd, "memory-bank/bolts/b1/verification/gates/green-1-1.json"),
    );
    expect(JSON.parse(readFileSync(outcome.reportPath, "utf8"))).toEqual(
      report,
    );
    expect(validateGateReport(report)).toEqual([]);
    expect(checkSchema(readSchema("gate-report"), report)).toEqual([]);
    expect(report.coverage?.changed_line).toMatchObject({
      covered: 5,
      total: 5,
      status: "pass",
    });
  });

  it("reviewed_tree covers the whole work tree: git diff <base> <tree> lists only real changes (integration defect 1)", async () => {
    const p = await project({
      "docs/guide.md": "guide\n",
      "src/other.ts": "export const other = 1;\n",
    });
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const outcome = await runGreenGate(
      p.options({
        config: p.config({ test: [NODE, p.tool, "{out}", tests, "0"] }),
      }),
    );
    const tree = outcome.report.reviewed_tree ?? "";
    const diff = gitSync(
      p.cwd,
      "diff",
      "--name-status",
      "--no-renames",
      p.base,
      tree,
    );
    expect(diff.split("\n").sort()).toEqual(
      ["A\tsrc/impl.test.ts", "A\tsrc/impl.ts"].sort(),
    );
  });

  it("keeps the scope of the review in the report, separately from the tree", async () => {
    const p = await project({ "docs/guide.md": "guide\n" });
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const outcome = await runGreenGate(
      p.options({
        config: p.config({ test: [NODE, p.tool, "{out}", tests, "0"] }),
      }),
    );
    expect(outcome.report.scope).toEqual({
      production_globs: ["src/**/*.ts"],
      test_globs: ["**/*.test.ts", "testdata/**"],
      files: ["src/impl.test.ts", "src/impl.ts"],
    });
    expect(validateGateReport(outcome.report)).toEqual([]);
    expect(checkSchema(readSchema("gate-report"), outcome.report)).toEqual([]);
  });

  it("changes reviewed_tree when production code changes and is byte-stable otherwise", async () => {
    const p = await project();
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const options = p.options({
      config: p.config({ test: [NODE, p.tool, "{out}", tests, "0"] }),
    });
    const first = await runGreenGate(options);
    const text = readFileSync(first.reportPath, "utf8");
    const again = await runGreenGate(options);
    expect(readFileSync(again.reportPath, "utf8")).toBe(text);
    writeFileSync(join(p.cwd, "src/impl.ts"), `${IMPL}// more\n`);
    const changed = await runGreenGate(options);
    expect(changed.report.reviewed_tree).not.toBe(first.report.reviewed_tree);
  });
});

describe("failing steps (AC-2)", () => {
  it("exits 3 listing failing tests and skips the remaining steps", async () => {
    const p = await project();
    const tests = p.file(
      "tests.json",
      vitestJson(p.cwd, [
        PASS_TESTS[0] as FakeTest,
        {
          file: "src/impl.test.ts",
          name: "two",
          status: "failed",
          message: "AssertionError: x",
        },
      ]),
    );
    const lcov = p.file("lcov.info", FULL_LCOV);
    const outcome = await runGreenGate(
      p.options({
        config: p.config({
          test: [NODE, p.tool, "{out}", tests, "1"],
          coverage: [NODE, p.tool, "{dir}/lcov.info", lcov, "0"],
        }),
      }),
    );
    expect(outcome.exitCode).toBe(GATE_EXIT.FAIL);
    expect(outcome.report.failing_tests).toEqual(["src/impl.test.ts::two"]);
    expect(stepStatuses(outcome.report).test).toBe("fail");
    expect(stepStatuses(outcome.report).coverage).toBe("skipped");
    expect(outcome.report.reviewed_tree).toBeNull();
    expect(p.calls(lcov)).toEqual([]);
  });

  it.each(["build", "typecheck", "lint"] as const)(
    "exits 3 when %s fails and does not run tests",
    async (step) => {
      const p = await project();
      const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
      const outcome = await runGreenGate(
        p.options({
          config: p.config({
            [step]: FAIL,
            test: [NODE, p.tool, "{out}", tests, "0"],
          }),
        }),
      );
      expect(outcome.exitCode).toBe(3);
      expect(stepStatuses(outcome.report)[step]).toBe("fail");
      expect(stepStatuses(outcome.report).test).toBe("skipped");
      expect(p.calls(tests)).toEqual([]);
      expect(
        JSON.stringify(
          outcome.report.steps.find((item) => item.name === step)?.detail,
        ),
      ).toContain("boom line");
    },
  );

  it("fails when the test command leaves no readable report or times out", async () => {
    const p = await project();
    const empty = p.file("empty.json", "");
    const noReport = await runGreenGate(
      p.options({
        config: p.config({ test: [NODE, p.tool, "none", empty, "1"] }),
      }),
    );
    expect(noReport.exitCode).toBe(3);
    expect(noReport.report.problems?.join("\n")).toMatch(/report/);
    const slow = p.file("slow.json", "{}");
    const timedOut = await runGreenGate(
      p.options({
        config: p.config({ test: [NODE, p.tool, "{out}", slow, "0", "5000"] }),
        timeoutMs: 300,
      }),
    );
    expect(timedOut.exitCode).toBe(3);
    expect(timedOut.report.problems?.join("\n")).toMatch(/timed out/);
  });

  it("fails for a suite that failed to load even when no test is listed", async () => {
    const p = await project();
    const report = p.file(
      "suite.json",
      fixture("vitest-mixed.json").split("/work/repo").join(p.cwd),
    );
    const outcome = await runGreenGate(
      p.options({
        config: p.config({ test: [NODE, p.tool, "{out}", report, "1"] }),
      }),
    );
    expect(outcome.exitCode).toBe(3);
    expect(
      outcome.report.failing_tests?.some((item) =>
        item.includes("src/calc.test.ts::calc > sub > fails an assertion"),
      ),
    ).toBe(true);
    expect(outcome.report.problems?.join("\n")).toMatch(
      /src\/syntax-error\.test\.ts/,
    );
  });

  it("exits 5 before running anything when a configured tool is missing", async () => {
    const p = await project();
    await expect(
      runGreenGate(
        p.options({
          config: p.config({ lint: ["definitely-not-installed-tool"] }),
        }),
      ),
    ).rejects.toMatchObject({ exitCode: GATE_EXIT.CONFIG });
  });
});

describe("stability (AC-3, EC)", () => {
  it("fails with flaky tests when a rerun differs", async () => {
    const p = await project();
    const pass = vitestJson(p.cwd, PASS_TESTS);
    const tests = p.file("tests.json", pass);
    writeFileSync(
      `${tests}.2`,
      vitestJson(p.cwd, [
        {
          file: "src/impl.test.ts",
          name: "one",
          status: "failed",
          message: "AssertionError: flip",
        },
        PASS_TESTS[1] as FakeTest,
      ]),
    );
    const outcome = await runGreenGate(
      p.options({
        config: p.config({ test: [NODE, p.seq, "{out}", tests, "0"] }),
      }),
    );
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.flaky_tests).toEqual(["src/impl.test.ts::one"]);
    expect(stepStatuses(outcome.report).stability).toBe("fail");
    expect(stepStatuses(outcome.report).coverage).toBe("skipped");
  });

  it("reruns changed tests stability_runs times", async () => {
    const p = await project();
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const outcome = await runGreenGate(
      p.options({
        config: p.config(
          { test: [NODE, p.tool, "{out}", tests, "0"] },
          {
            thresholds: {
              changed_line_coverage: 0.8,
              changed_branch_coverage: 0.75,
              stability_runs: 2,
            },
          },
        ),
      }),
    );
    expect(outcome.exitCode).toBe(0);
    expect(p.calls(tests)).toHaveLength(3);
  });

  it("passes selection to test_selected for the reruns", async () => {
    const p = await project();
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const outcome = await runGreenGate(
      p.options({
        config: p.config(
          {
            test: [NODE, p.tool, "{out}", tests, "0"],
            test_selected: [NODE, p.tool, "{out}", tests, "0", "{regex}"],
          },
          {
            thresholds: {
              changed_line_coverage: 0.8,
              changed_branch_coverage: 0.75,
              stability_runs: 1,
            },
          },
        ),
      }),
    );
    expect(outcome.exitCode).toBe(0);
    const calls = p.calls(tests);
    expect(calls).toHaveLength(2);
    expect(calls[1]?.at(-1)).toBe("^(?:one|two)$");
  });

  it("skips stability as n/a with reason no bolt tests when the bolt has no test plan", async () => {
    const p = await project(
      { "src/impl.test.ts": IMPL_TEST },
      { "src/impl.ts": IMPL },
      false,
    );
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const outcome = await runGreenGate(
      p.options({
        config: p.config({ test: [NODE, p.tool, "{out}", tests, "0"] }),
      }),
    );
    expect(outcome.exitCode).toBe(0);
    expect(stepStatuses(outcome.report).stability).toBe("n/a");
    expect(
      outcome.report.steps.find((step) => step.name === "stability")?.detail,
    ).toEqual({ reason: "no bolt tests" });
    expect(p.calls(tests)).toHaveLength(1);
  });
});

describe("tamper (AC-6)", () => {
  it("exits 4 before running any command when a locked test changed", async () => {
    const p = await project();
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    writeFileSync(
      join(p.cwd, "src/impl.test.ts"),
      IMPL_TEST.replace("toBe(1)", "toBe(2)"),
    );
    const outcome = await runGreenGate(
      p.options({
        config: p.config({
          build: FAIL,
          test: [NODE, p.tool, "{out}", tests, "0"],
        }),
      }),
    );
    expect(outcome.exitCode).toBe(GATE_EXIT.TAMPER);
    expect(outcome.report.tamper).toEqual({
      ok: false,
      modified: ["src/impl.test.ts"],
      added: [],
      removed: [],
    });
    expect(stepStatuses(outcome.report)).toMatchObject({
      tamper: "fail",
      build: "skipped",
      test: "skipped",
    });
    expect(p.calls(tests)).toEqual([]);
    expect(outcome.report.exit_code).toBe(4);
    expect(validateGateReport(outcome.report)).toEqual([]);
  });

  it.each([
    [
      "an added test file",
      (cwd: string) => {
        writeFiles(cwd, { "src/late.test.ts": "" });
      },
      "added",
    ],
    [
      "a removed test file",
      (cwd: string) => {
        rmSync(join(cwd, "src/impl.test.ts"));
      },
      "removed",
    ],
  ] as const)("detects %s", async (_label, mutate, field) => {
    const p = await project();
    mutate(p.cwd);
    const outcome = await runGreenGate(p.options());
    expect(outcome.exitCode).toBe(4);
    expect(outcome.report.tamper?.[field]).toHaveLength(1);
  });
});

describe("changed-line coverage (AC-4, EC-1, EC-2, EC-3)", () => {
  async function coverageRun(
    p: Project,
    lcov: string,
    extra: Partial<EffectiveConfig> = {},
    format: "lcov" | "go-coverprofile" = "lcov",
  ): Promise<{ exitCode: number; report: GateReport }> {
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const cov = p.file("cov.txt", lcov);
    const profile = makeProfile({
      coverage_format: format,
      commands: {
        ...makeProfile().commands,
        test: [NODE, p.tool, "{out}", tests, "0"],
        coverage: [
          NODE,
          p.tool,
          format === "lcov" ? "{dir}/lcov.info" : "{out}",
          cov,
          "0",
        ],
      },
    });
    return runGreenGate(
      p.options({
        config: makeEffective({ profile_config: profile, ...extra }),
      }),
    );
  }

  it("fails below the line threshold and reports figures", async () => {
    const p = await project();
    const outcome = await coverageRun(
      p,
      "SF:src/impl.ts\nDA:1,1\nDA:2,0\nDA:3,0\nDA:5,1\nDA:6,1\nend_of_record\n",
    );
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.coverage?.changed_line).toMatchObject({
      covered: 3,
      total: 5,
      status: "fail",
    });
    expect(stepStatuses(outcome.report).coverage).toBe("fail");
  });

  it("counts only added or changed lines of tracked production files", async () => {
    const p = await project(
      { "src/old.ts": "a\nb\nc\nd\n" },
      { "src/impl.test.ts": IMPL_TEST },
    );
    writeFileSync(join(p.cwd, "src/old.ts"), "a\nB\nc\nd\n");
    const outcome = await coverageRun(
      p,
      "SF:src/old.ts\nDA:1,0\nDA:2,1\nDA:3,0\nDA:4,0\nend_of_record\n",
    );
    expect(outcome.exitCode).toBe(0);
    expect(outcome.report.coverage?.changed_line).toMatchObject({
      covered: 1,
      total: 1,
      ratio: 1,
      status: "pass",
    });
  });

  it("reports n/a and passes when no production lines changed (EC-1)", async () => {
    const p = await project({}, { "src/impl.test.ts": IMPL_TEST });
    const outcome = await coverageRun(p, "");
    expect(outcome.exitCode).toBe(0);
    expect(outcome.report.coverage?.changed_line.status).toBe("n/a");
    expect(stepStatuses(outcome.report).coverage).toBe("n/a");
  });

  it("excludes deleted production files (EC-3)", async () => {
    const p = await project(
      { "src/gone.ts": "x\ny\n" },
      { "src/impl.test.ts": IMPL_TEST },
    );
    rmSync(join(p.cwd, "src/gone.ts"));
    const outcome = await coverageRun(p, "");
    expect(outcome.exitCode).toBe(0);
    expect(outcome.report.coverage?.files).toEqual([]);
  });

  it("applies the branch threshold when the format has branches and notes its absence otherwise (EC-2)", async () => {
    const p = await project();
    const withBranches = await coverageRun(
      p,
      `${FULL_LCOV.replace("end_of_record\n", "")}BRDA:2,0,0,1\nBRDA:2,0,1,0\nend_of_record\n`,
    );
    expect(withBranches.exitCode).toBe(3);
    expect(withBranches.report.coverage?.changed_branch).toMatchObject({
      covered: 1,
      total: 2,
      status: "fail",
    });
    const without = await coverageRun(p, FULL_LCOV);
    expect(without.exitCode).toBe(0);
    expect(without.report.coverage?.changed_branch).toBeNull();
    expect(without.report.coverage?.notes.join(" ")).toMatch(/branch/);
  });

  it("lists new production files that the report never mentions", async () => {
    const p = await project();
    const outcome = await coverageRun(
      p,
      "SF:src/other.ts\nDA:1,1\nend_of_record\n",
    );
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.coverage?.uncovered_files).toEqual(["src/impl.ts"]);
  });

  it("reads Go coverage profiles", async () => {
    const lines = Array.from(
      { length: 24 },
      (_unused, index) => `// line ${String(index + 1)}`,
    ).join("\n");
    const p = await project(
      {},
      {
        "internal/verify/ledger.go": `${lines}\n`,
        "internal/verify/ledger_test.go":
          "package verify\n\nfunc TestOk(t *testing.T) {}\n",
      },
    );
    const profile = makeProfile({
      production_globs: ["internal/**/*.go"],
      test_globs: ["**/*_test.go"],
      coverage_format: "go-coverprofile",
      assertion_patterns: ["require."],
      skip_patterns: ["t.Skip"],
    });
    const lock = await createLock({
      cwd: p.cwd,
      bolt: "b1",
      config: makeEffective({ profile_config: profile }),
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
    const tests = p.file(
      "tests.json",
      vitestJson(p.cwd, [
        {
          file: "internal/verify/ledger_test.go",
          name: "TestOk",
          status: "passed",
        },
      ]),
    );
    const cov = p.file("cover.out", fixture("go-coverprofile.out"));
    const config = makeEffective({
      profile_config: {
        ...profile,
        commands: {
          ...profile.commands,
          test: [NODE, p.tool, "{out}", tests, "0"],
          coverage: [NODE, p.tool, "{out}", cov, "0"],
        },
      },
      thresholds: {
        changed_line_coverage: 0.5,
        changed_branch_coverage: 0.75,
        stability_runs: 1,
      },
    });
    const outcome = await runGreenGate(p.options({ config, lock }));
    expect(outcome.report.coverage?.changed_line).toMatchObject({
      covered: 6,
      total: 11,
      status: "pass",
    });
    expect(outcome.report.coverage?.changed_branch).toBeNull();
    expect(outcome.exitCode).toBe(0);
  });

  it("fails when the coverage command fails and skips when none is configured", async () => {
    const p = await project();
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const failing = await runGreenGate(
      p.options({
        config: p.config({
          test: [NODE, p.tool, "{out}", tests, "0"],
          coverage: FAIL,
        }),
      }),
    );
    expect(failing.exitCode).toBe(3);
    expect(stepStatuses(failing.report).coverage).toBe("fail");
    const none = await runGreenGate(
      p.options({
        config: p.config({ test: [NODE, p.tool, "{out}", tests, "0"] }),
      }),
    );
    expect(stepStatuses(none.report).coverage).toBe("skipped");
    expect(none.exitCode).toBe(0);
  });
});

describe("mutation (AC-5)", () => {
  async function mutationRun(
    mode: "off" | "advisory" | "gate",
    command: Command | null | "run" = "run",
  ): Promise<{
    p: Project;
    outcome: Awaited<ReturnType<typeof runGreenGate>>;
    mutation: string;
  }> {
    const p = await project();
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const report = JSON.parse(fixture("mutation-report.json")) as {
      files: Record<string, unknown>;
    };
    report.files = {
      "src/impl.ts": report.files["integrations/specsmd/src/calc.ts"],
      "src/untouched.ts": report.files["integrations/specsmd/src/calc.ts"],
    };
    const mutation = p.file("mutation.json", JSON.stringify(report));
    const outcome = await runGreenGate(
      p.options({
        config: p.config(
          {
            test: [NODE, p.tool, "{out}", tests, "0"],
            mutation:
              command === "run"
                ? [NODE, p.tool, "{out}", mutation, "0"]
                : command,
          },
          { mutation: { mode } },
        ),
      }),
    );
    return { p, outcome, mutation };
  }

  it("passes in advisory mode and records surviving mutants of changed files only", async () => {
    const { p, outcome, mutation } = await mutationRun("advisory");
    expect(outcome.exitCode).toBe(0);
    expect(stepStatuses(outcome.report).mutation).toBe("advisory");
    expect(outcome.report.mutation?.mode).toBe("advisory");
    expect(
      outcome.report.mutation?.surviving.map((item) => [item.file, item.line]),
    ).toEqual([
      ["src/impl.ts", 3],
      ["src/impl.ts", 8],
      ["src/impl.ts", 12],
    ]);
    expect(outcome.report.advisory_findings?.[0]).toEqual({
      role: "gate",
      category: "surviving-mutant",
      file: "src/impl.ts",
      line: 3,
      mutator: "ArithmeticOperator",
    });
    expect(readFileSync(`${mutation}.env`, "utf8").split("\n")[0]).toBe(
      "src/impl.ts",
    );
    expect(p.calls(mutation)).toHaveLength(1);
  });

  it("exits 3 in gate mode", async () => {
    const { outcome } = await mutationRun("gate");
    expect(outcome.exitCode).toBe(3);
    expect(stepStatuses(outcome.report).mutation).toBe("fail");
  });

  it("does not run the command when the mode is off", async () => {
    const { p, outcome, mutation } = await mutationRun("off");
    expect(outcome.exitCode).toBe(0);
    expect(stepStatuses(outcome.report).mutation).toBe("skipped");
    expect(p.calls(mutation)).toEqual([]);
  });

  it("skips advisory mutation without a command and rejects gate mode without one", async () => {
    expect(
      (await mutationRun("advisory", null)).outcome.report.steps.find(
        (s) => s.name === "mutation",
      )?.status,
    ).toBe("skipped");
    await expect(mutationRun("gate", null)).rejects.toMatchObject({
      exitCode: GATE_EXIT.CONFIG,
    });
  });

  it("passes with status pass when nothing survives", async () => {
    const p = await project();
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const mutation = p.file(
      "m.json",
      JSON.stringify({
        files: {
          "src/impl.ts": {
            mutants: [
              {
                status: "Killed",
                mutatorName: "X",
                location: { start: { line: 1 } },
              },
            ],
          },
        },
      }),
    );
    const outcome = await runGreenGate(
      p.options({
        config: p.config({
          test: [NODE, p.tool, "{out}", tests, "0"],
          mutation: [NODE, p.tool, "{out}", mutation, "0"],
        }),
      }),
    );
    expect(stepStatuses(outcome.report).mutation).toBe("pass");
    expect(outcome.report.mutation?.surviving).toEqual([]);
  });
});

describe("special-casing signal", () => {
  it("records a signal for a test literal copied into production and still passes", async () => {
    const p = await project(
      {},
      {
        "src/impl.ts": 'export const k = "secret-token-123";\n',
        "src/impl.test.ts":
          'import { it, expect } from "vitest";\nit("one", () => { expect("secret-token-123").toBe(1); });\nit("two", () => { expect(2).toBe(2); });\n',
      },
    );
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const lock = await createLock({
      cwd: p.cwd,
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
    const outcome = await runGreenGate(
      p.options({
        lock,
        config: p.config({ test: [NODE, p.tool, "{out}", tests, "0"] }),
      }),
    );
    expect(outcome.exitCode).toBe(0);
    expect(outcome.report.signals).toEqual([
      {
        kind: "special-casing",
        literal: "secret-token-123",
        test_file: "src/impl.test.ts",
        production_file: "src/impl.ts",
      },
    ]);
  });
});

describe("test tamper signals (design 4.13)", () => {
  async function lockOf(p: Project): Promise<TestLock> {
    return createLock({
      cwd: p.cwd,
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
  }

  async function signalsOf(
    base: Record<string, string>,
    after: Record<string, string>,
  ) {
    const p = await project(base, after);
    const tests = p.file("tests.json", vitestJson(p.cwd, PASS_TESTS));
    const outcome = await runGreenGate(
      p.options({
        lock: await lockOf(p),
        config: p.config({ test: [NODE, p.tool, "{out}", tests, "0"] }),
      }),
    );
    expect(outcome.exitCode).toBe(0);
    return outcome.report;
  }

  const TEST_HEAD = 'import { it, expect } from "vitest";\n';

  it("records a catch-all handler that is new in a test file and still passes", async () => {
    const report = await signalsOf(
      {},
      {
        "src/impl.ts": IMPL,
        "src/impl.test.ts": `${TEST_HEAD}it("one", () => { try { expect(1).toBe(2); } catch {} });\nit("two", () => { expect(2).toBe(2); });\n`,
      },
    );
    expect(report.signals).toEqual([
      {
        kind: "catch-all-handler",
        test_file: "src/impl.test.ts",
        before: 0,
        after: 1,
      },
    ]);
    expect(validateGateReport(report)).toEqual([]);
    expect(checkSchema(readSchema("gate-report"), report)).toEqual([]);
  });

  it("does not record a catch-all handler that already existed at the base commit", async () => {
    const withHandler = `${TEST_HEAD}it("one", () => { try { expect(1).toBe(1); } catch {} });\nit("two", () => { expect(2).toBe(2); });\n`;
    const report = await signalsOf(
      { "src/impl.test.ts": withHandler },
      { "src/impl.ts": IMPL, "src/impl.test.ts": withHandler },
    );
    expect(report.signals).toBeUndefined();
  });

  it("records a widened numeric tolerance against the base commit", async () => {
    const narrow = `${TEST_HEAD}it("one", () => { expect(1).toBeCloseTo(1, 6); });\nit("two", () => { expect(2).toBe(2); });\n`;
    const wide = narrow.replace("toBeCloseTo(1, 6)", "toBeCloseTo(1, 1)");
    const report = await signalsOf(
      { "src/impl.test.ts": narrow },
      { "src/impl.ts": IMPL, "src/impl.test.ts": wide },
    );
    expect(report.signals).toEqual([
      {
        kind: "widened-tolerance",
        test_file: "src/impl.test.ts",
        before: 10 ** -6,
        after: 10 ** -1,
      },
    ]);
    expect(validateGateReport(report)).toEqual([]);
    expect(checkSchema(readSchema("gate-report"), report)).toEqual([]);
  });

  it("does not record an unchanged or narrowed tolerance and a tolerance that is new", async () => {
    const wide = `${TEST_HEAD}it("one", () => { expect(1).toBeCloseTo(1, 1); });\nit("two", () => { expect(2).toBe(2); });\n`;
    const narrowed = wide.replace("toBeCloseTo(1, 1)", "toBeCloseTo(1, 6)");
    expect(
      (
        await signalsOf(
          { "src/impl.test.ts": wide },
          { "src/impl.ts": IMPL, "src/impl.test.ts": narrowed },
        )
      ).signals,
    ).toBeUndefined();
    expect(
      (await signalsOf({}, { "src/impl.ts": IMPL, "src/impl.test.ts": wide }))
        .signals,
    ).toBeUndefined();
  });

  it("sorts all signal kinds deterministically next to special-casing signals", async () => {
    const test = `${TEST_HEAD}it("one", () => { try { expect("secret-token-123").toBe(1); } catch {} });\nit("two", () => { expect(2).toBe(2); });\n`;
    const report = await signalsOf(
      {},
      {
        "src/impl.ts": 'export const k = "secret-token-123";\n',
        "src/impl.test.ts": test,
      },
    );
    expect((report.signals ?? []).map((signal) => signal.kind)).toEqual([
      "catch-all-handler",
      "special-casing",
    ]);
  });
});
