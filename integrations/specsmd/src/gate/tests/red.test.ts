// EN: Tests of story red-gate-failure-classification (AC-3, AC-4, AC-5, EC-1, EC-3).
// RU: Тесты истории red-gate-failure-classification (AC-3, AC-4, AC-5, EC-1, EC-3).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import {
  cleanupTempDirs,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { validateGateReport } from "./gate-report.js";
import { runRedGate, type RedGateOptions } from "./red.js";
import {
  checkSchema,
  FAKE_TOOL,
  fixture,
  type FakeTest,
  makeEffective,
  makeProfile,
  readSchema,
  vitestJson,
} from "./test-helpers.js";
import type { EffectiveConfig, GateReport } from "./types.js";

afterEach(cleanupTempDirs);

const NODE = process.execPath;
const NOW = (): Date => new Date("2026-10-05T14:00:00.000Z");
const T_ONE = "src/x.test.ts::splits by heading";
const T_TWO = "src/x.test.ts::group > joins";

function plan(body: string): string {
  return `# Test plan\n\n\`\`\`yaml aidlc-traceability\nschema: aidlc-traceability/v1\n${body}\n\`\`\`\n`;
}

const BASIC_PLAN = plan(`criteria:
  "s#AC-1": { tests: ["${T_ONE}"] }
  "s#AC-2": { tests: ["${T_TWO}"] }
  "s#EC-1": { manual: "needs a 2 GB file" }`);

interface Setup {
  cwd: string;
  tool: string;
  reports: string;
  options: (overrides?: Partial<RedGateOptions>) => RedGateOptions;
  report: (name: string, content: string) => string;
}

function setup(
  planText: string,
  configOverrides: Partial<EffectiveConfig> = {},
): Setup {
  const cwd = makeRepo({ "memory-bank/bolts/b1/vc-02-test-plan.md": planText });
  const scratch = makeTempDir();
  const tool = join(scratch, "fake.mjs");
  writeFileSync(tool, FAKE_TOOL);
  return {
    cwd,
    tool,
    reports: scratch,
    report(name, content) {
      const path = join(scratch, name);
      writeFileSync(path, content);
      return path;
    },
    options(overrides = {}) {
      return {
        cwd,
        bolt: "b1",
        round: 1,
        attempt: 1,
        config: makeEffective(configOverrides),
        testPlanPath: "memory-bank/bolts/b1/vc-02-test-plan.md",
        gatesDir: "memory-bank/bolts/b1/verification/gates",
        now: NOW,
        ...overrides,
      };
    },
  };
}

function withTestCommand(
  command: readonly string[],
  extra: Partial<EffectiveConfig["profile_config"]> = {},
): Partial<EffectiveConfig> {
  return {
    profile_config: makeProfile({
      commands: { ...makeProfile().commands, test: command },
      ...extra,
    }),
  };
}

function failing(file: string, name: string, message: string): FakeTest {
  return { file, name, status: "failed", message };
}

function readReport(path: string): GateReport {
  return JSON.parse(readFileSync(path, "utf8")) as GateReport;
}

describe("planned mode (AC-3, AC-4)", () => {
  function bothFail(s: Setup): string {
    return s.report(
      "ok.json",
      vitestJson(s.cwd, [
        failing(
          "src/x.test.ts",
          "splits by heading",
          "AssertionError: expected 1 to be 2",
        ),
        failing("src/x.test.ts", "group > joins", "NotImplementedError: joins"),
      ]),
    );
  }

  it("exits 0 and writes gates/red-<round>-<attempt>.json when every planned test fails for an accepted reason", async () => {
    const s = setup(BASIC_PLAN);
    const report = bothFail(s);
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
      }),
    );
    expect(outcome.exitCode).toBe(GATE_EXIT.PASS);
    expect(outcome.reportPath).toBe(
      join(s.cwd, "memory-bank/bolts/b1/verification/gates/red-1-1.json"),
    );
    const written = readReport(outcome.reportPath);
    expect(written).toEqual(outcome.report);
    expect(written).toMatchObject({
      schema: "aidlc-gate-report/v1",
      gate: "red",
      bolt: "b1",
      round: 1,
      attempt: 1,
      ok: true,
      exit_code: 0,
      mode: "planned",
      profile: "ts",
      reviewed_tree: null,
      created: "2026-10-05T14:00:00.000Z",
    });
    expect(
      written.classifications?.map((item) => [
        item.test,
        item.class,
        item.criteria,
      ]),
    ).toEqual([
      [T_ONE, "assertion", ["s#AC-1"]],
      [T_TWO, "not-implemented", ["s#AC-2"]],
    ]);
    expect(validateGateReport(written)).toEqual([]);
    expect(checkSchema(readSchema("gate-report"), written)).toEqual([]);
  });

  it("writes byte-identical reports for identical runs", async () => {
    const s = setup(BASIC_PLAN);
    const options = s.options({
      config: makeEffective(
        withTestCommand([NODE, s.tool, "{out}", bothFail(s), "1"]),
      ),
    });
    const first = readFileSync((await runRedGate(options)).reportPath, "utf8");
    const second = readFileSync((await runRedGate(options)).reportPath, "utf8");
    expect(second).toBe(first);
  });

  it("exits 3 listing a planned test that passes (AC-4)", async () => {
    const s = setup(BASIC_PLAN);
    const report = s.report(
      "pass.json",
      vitestJson(s.cwd, [
        { file: "src/x.test.ts", name: "splits by heading", status: "passed" },
        failing("src/x.test.ts", "group > joins", "AssertionError: x"),
      ]),
    );
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
      }),
    );
    expect(outcome.exitCode).toBe(GATE_EXIT.FAIL);
    expect(outcome.report.ok).toBe(false);
    expect(outcome.report.failing_tests).toEqual([T_ONE]);
    expect(existsSync(outcome.reportPath)).toBe(true);
  });

  it("fails with class missing when a planned test is absent from the report (EC-1)", async () => {
    const s = setup(BASIC_PLAN);
    const report = s.report(
      "partial.json",
      vitestJson(s.cwd, [
        failing("src/x.test.ts", "splits by heading", "AssertionError: x"),
      ]),
    );
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
      }),
    );
    expect(outcome.exitCode).toBe(3);
    expect(
      outcome.report.classifications?.find((item) => item.test === T_TWO)
        ?.class,
    ).toBe("missing");
    expect(outcome.report.failing_tests).toEqual([T_TWO]);
  });

  it("fails for suite errors reported as build or import", async () => {
    const s = setup(
      plan(
        `criteria:\n  "s#AC-1": { tests: ["src/syntax-error.test.ts::never runs"] }\n  "s#AC-2": { tests: ["src/import-error.test.ts::import error > never runs"] }`,
      ),
    );
    const report = s.report(
      "mixed.json",
      fixture("vitest-mixed.json").split("/work/repo").join(s.cwd),
    );
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
      }),
    );
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.classifications?.map((item) => item.class)).toEqual([
      "build",
      "import",
    ]);
  });

  it("reads Go reports from stdout and honours the profile sentinel", async () => {
    const s = setup(
      plan(`criteria:
  "s#AC-1": { tests: ["internal/verify/ledger_test.go::TestPlain"] }
  "s#AC-2": { tests: ["internal/verify/ledger_test.go::TestFind", "internal/worker/worker_test.go::TestGoroutine"] }`),
    );
    const report = s.report("go.ndjson", fixture("go-test-mixed.ndjson"));
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "-", report, "1"], {
            report_format: "go-test-json",
            sentinel: "ErrNotImplemented",
          }),
        ),
      }),
    );
    expect(outcome.exitCode).toBe(0);
    expect(outcome.report.classifications?.map((item) => item.class)).toEqual([
      "assertion",
      "not-implemented",
      "not-implemented",
    ]);
  });

  it("includes property tests", async () => {
    const s = setup(
      plan(
        `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\nproperties:\n  - { ref: "s#AC-3", test: "src/x.test.ts::round trip" }`,
      ),
    );
    const report = s.report(
      "prop.json",
      vitestJson(s.cwd, [
        failing("src/x.test.ts", "splits by heading", "AssertionError: x"),
        failing("src/x.test.ts", "round trip", "AssertionError: y"),
      ]),
    );
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
      }),
    );
    expect(outcome.exitCode).toBe(0);
    expect(outcome.report.classifications).toHaveLength(2);
  });
});

describe("traceability checks", () => {
  it("fails when a criterion has neither a test nor a manual reason", async () => {
    const s = setup(
      plan(
        `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: [] }`,
      ),
    );
    const report = s.report(
      "r.json",
      vitestJson(s.cwd, [
        failing("src/x.test.ts", "splits by heading", "AssertionError: x"),
      ]),
    );
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
      }),
    );
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.problems?.join("\n")).toMatch(/s#AC-2/);
  });

  it("fails when an expected criterion is absent from the block", async () => {
    const s = setup(BASIC_PLAN);
    const report = s.report(
      "r.json",
      vitestJson(s.cwd, [
        failing("src/x.test.ts", "splits by heading", "AssertionError: x"),
        failing("src/x.test.ts", "group > joins", "AssertionError: y"),
      ]),
    );
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
        expectedCriteria: ["s#AC-1", "s#AC-2", "s#AC-3", "s#EC-1"],
      }),
    );
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.problems?.join("\n")).toMatch(/s#AC-3/);
    expect(outcome.report.problems?.join("\n")).not.toMatch(/s#EC-1/);
  });

  it("fails with a report instead of throwing when the block is missing or the plan unreadable", async () => {
    const s = setup("# no block\n");
    const outcome = await runRedGate(s.options());
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.problems?.join("\n")).toMatch(/aidlc-traceability/);
    const missing = await runRedGate(s.options({ testPlanPath: "nope.md" }));
    expect(missing.exitCode).toBe(3);
    expect(missing.report.problems?.join("\n")).toMatch(/nope\.md/);
  });
});

describe("test command execution", () => {
  it("exits 5 naming the program when the test command cannot start (EC-1)", async () => {
    const s = setup(BASIC_PLAN);
    await expect(
      runRedGate(
        s.options({
          config: makeEffective(
            withTestCommand(["definitely-not-installed-tool", "run"]),
          ),
        }),
      ),
    ).rejects.toMatchObject({
      exitCode: GATE_EXIT.CONFIG,
      message: expect.stringContaining(
        "definitely-not-installed-tool",
      ) as unknown,
    });
  });

  it("classifies every planned test as timeout when the command times out", async () => {
    const s = setup(BASIC_PLAN);
    const report = s.report("slow.json", "{}");
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1", "5000"]),
        ),
        timeoutMs: 300,
      }),
    );
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.classifications?.map((item) => item.class)).toEqual([
      "timeout",
      "timeout",
    ]);
  });

  it("fails with a problem when the command leaves no readable report", async () => {
    const s = setup(BASIC_PLAN);
    const report = s.report("empty.json", "");
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "none", report, "2"]),
        ),
      }),
    );
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.problems?.join("\n")).toMatch(/report/);
    expect(
      outcome.report.classifications?.every((item) => item.class === "missing"),
    ).toBe(true);
  });

  it("uses test_selected with the regex and packages of the planned tests", async () => {
    const s = setup(
      plan(
        `criteria:\n  "s#AC-1": { tests: ["internal/verify/ledger_test.go::TestPlain"] }`,
      ),
    );
    const report = s.report("go.ndjson", fixture("go-test-mixed.ndjson"));
    const config = makeEffective({
      profile_config: makeProfile({
        report_format: "go-test-json",
        sentinel: "ErrNotImplemented",
        commands: {
          ...makeProfile().commands,
          test: ["definitely-not-installed-tool"],
          test_selected: [
            NODE,
            s.tool,
            "-",
            report,
            "1",
            "{regex}",
            "{packages}",
          ],
        },
      }),
    });
    const outcome = await runRedGate(s.options({ config }));
    expect(outcome.exitCode).toBe(0);
    const calls = readFileSync(`${report}.calls`, "utf8").trim().split("\n");
    expect(JSON.parse(calls[0] ?? "[]")).toEqual([
      "-",
      report,
      "1",
      "^(?:TestPlain)$",
      "./internal/verify",
    ]);
  });
});

describe("findings mode (AC-5)", () => {
  const FINDINGS_PLAN = plan(`criteria:
  "s#AC-1": { tests: ["${T_ONE}"] }
extensions:
  "f-aaaaaaaaaaaa": { tests: ["src/y.test.ts::reproduces"], epoch: 2 }
  "f-bbbbbbbbbbbb": { tests: ["src/y.test.ts::passes today"], epoch: 2 }
  "f-cccccccccccc": { tests: ["src/y.test.ts::later"], epoch: 3 }`);

  async function runFindings(
    reportTests: (cwd: string) => FakeTest[],
    extra: Partial<RedGateOptions> = {},
  ): Promise<GateReport & { exitCode: number }> {
    const s = setup(FINDINGS_PLAN);
    const report = s.report("f.json", vitestJson(s.cwd, reportTests(s.cwd)));
    const outcome = await runRedGate(
      s.options({
        findings: true,
        epoch: 2,
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
        ...extra,
      }),
    );
    return { ...outcome.report, exitCode: outcome.exitCode };
  }

  it("marks a finding whose test passes as not-reproduced and does not fail for it", async () => {
    const result = await runFindings(() => [
      failing("src/y.test.ts", "reproduces", "AssertionError: x"),
      { file: "src/y.test.ts", name: "passes today", status: "passed" },
    ]);
    expect(result.exitCode).toBe(0);
    expect(result.mode).toBe("findings");
    expect(result.not_reproduced).toEqual(["f-bbbbbbbbbbbb"]);
    expect(
      result.classifications?.map((item) => [
        item.test,
        item.finding,
        item.class,
      ]),
    ).toEqual([
      ["src/y.test.ts::reproduces", "f-aaaaaaaaaaaa", "assertion"],
      ["src/y.test.ts::passes today", "f-bbbbbbbbbbbb", "passed"],
    ]);
    expect(result.failing_tests).toEqual([]);
  });

  it("ignores planned criteria tests and extensions of other epochs", async () => {
    const result = await runFindings(() => [
      failing("src/y.test.ts", "reproduces", "AssertionError: x"),
      failing("src/y.test.ts", "passes today", "AssertionError: x"),
    ]);
    expect(result.classifications?.map((item) => item.test)).not.toContain(
      T_ONE,
    );
    expect(result.classifications?.map((item) => item.test)).not.toContain(
      "src/y.test.ts::later",
    );
  });

  it("still fails for a finding test that fails for a rejected reason", async () => {
    const result = await runFindings(() => [
      failing("src/y.test.ts", "reproduces", "TypeError: boom"),
      failing("src/y.test.ts", "passes today", "AssertionError: x"),
    ]);
    expect(result.exitCode).toBe(3);
    expect(result.failing_tests).toEqual(["src/y.test.ts::reproduces"]);
  });

  it("passes when every finding test passes", async () => {
    const result = await runFindings(() => [
      { file: "src/y.test.ts", name: "reproduces", status: "passed" },
      { file: "src/y.test.ts", name: "passes today", status: "passed" },
    ]);
    expect(result.exitCode).toBe(0);
    expect(result.not_reproduced).toEqual(["f-aaaaaaaaaaaa", "f-bbbbbbbbbbbb"]);
  });

  it("fails when the plan lists no finding-linked tests", async () => {
    const s = setup(BASIC_PLAN);
    const outcome = await runRedGate(s.options({ findings: true }));
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.problems?.join("\n")).toMatch(/finding/);
  });
});

describe("misc", () => {
  it("gives the written file a stable name for repeated attempts", async () => {
    const s = setup(BASIC_PLAN);
    const outcome = await runRedGate(s.options({ attempt: 3, round: 2 }));
    expect(outcome.reportPath.endsWith("red-2-3.json")).toBe(true);
    writeFiles(s.cwd, {});
  });
});

describe("criteria of the plan document (red-gate-plan-criteria-coverage)", () => {
  const PLAN_DOC = "memory-bank/bolts/b1/vc-01-plan.md";
  const doc = (refs: string[]): string =>
    `# Plan\n\n## Criteria\n\n${refs.map((ref) => `- \`${ref}\`: text`).join("\n")}\n\n## Scope\n`;

  async function run(
    document: string | undefined,
    refsInPlan = BASIC_PLAN,
  ): Promise<Awaited<ReturnType<typeof runRedGate>>> {
    const s = setup(refsInPlan);
    if (document !== undefined) {
      writeFiles(s.cwd, { [PLAN_DOC]: document });
    }
    const report = s.report(
      "tests.json",
      vitestJson(s.cwd, [
        failing("src/x.test.ts", "splits by heading", "AssertionError: x"),
        failing("src/x.test.ts", "group > joins", "AssertionError: y"),
      ]),
    );
    return runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
        criteriaPlanPath: PLAN_DOC,
      }),
    );
  }

  it("fails and names a criterion of the plan document that the test plan omits", async () => {
    const outcome = await run(doc(["s#AC-1", "s#AC-2", "s#EC-1", "s#AC-3"]));
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.problems?.join("\n")).toMatch(/s#AC-3/);
    expect(outcome.report.problems?.join("\n")).not.toMatch(/s#AC-1/);
  });

  it("passes when every criterion is covered", async () => {
    expect((await run(doc(["s#AC-1", "s#AC-2", "s#EC-1"]))).exitCode).toBe(0);
  });

  it("adds no expectation when the plan document does not exist", async () => {
    expect((await run(undefined)).exitCode).toBe(0);
  });

  it("fails when the plan document lists no criteria", async () => {
    const outcome = await run("# Plan\n\n## Scope\n");
    expect(outcome.exitCode).toBe(3);
    expect(outcome.report.problems?.join("\n")).toMatch(/lists no criteria/);
  });

  it("keeps the explicit expectedCriteria next to the plan document", async () => {
    const s = setup(BASIC_PLAN);
    writeFiles(s.cwd, { [PLAN_DOC]: doc(["s#AC-1"]) });
    const report = s.report(
      "tests.json",
      vitestJson(s.cwd, [
        failing("src/x.test.ts", "splits by heading", "AssertionError: x"),
        failing("src/x.test.ts", "group > joins", "AssertionError: y"),
      ]),
    );
    const outcome = await runRedGate(
      s.options({
        config: makeEffective(
          withTestCommand([NODE, s.tool, "{out}", report, "1"]),
        ),
        criteriaPlanPath: PLAN_DOC,
        expectedCriteria: ["s#AC-9"],
      }),
    );
    expect(outcome.report.problems?.join("\n")).toMatch(/s#AC-9/);
  });
});
