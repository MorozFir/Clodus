// EN: Tests of `parseFailingTests` (story coverage-failure-names-test, plan design decision 6): vitest lines
// EN: `FAIL  <file> > <test path>` and Go lines `--- FAIL: <name>` with the package of the following `FAIL <package>`
// EN: line; output without such lines gives an empty list.
// RU: Тесты `parseFailingTests` (история coverage-failure-names-test, проектное решение 6 плана): строки vitest
// RU: `FAIL  <file> > <test path>` и строки Go `--- FAIL: <name>` с пакетом следующей строки `FAIL <package>`; вывод
// RU: без таких строк дает пустой список.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseFailingTests } from "./failing-tests.js";

const VITEST_OUTPUT = [
  " RUN  v3.2.7 /work/repo",
  "",
  " ❯ src/impl.test.ts (3 tests | 1 failed) 12ms",
  "   ✓ impl > accepts one 1ms",
  "   × impl > rejects zero 3ms",
  "     → expected 0 to be 1",
  " ✓ src/other.test.ts (2 tests) 4ms",
  "",
  "⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯",
  "",
  " FAIL  src/impl.test.ts > impl > rejects zero",
  "AssertionError: expected 0 to be 1",
  " ❯ src/impl.test.ts:9:17",
  "",
  " Test Files  1 failed | 1 passed (2)",
  "      Tests  1 failed | 4 passed (5)",
  "",
].join("\n");

const GO_OUTPUT = [
  "=== RUN   TestLedger_Empty",
  "--- FAIL: TestLedger_Empty (0.00s)",
  "    ledger_test.go:9: want 1, got 0",
  "=== RUN   TestLedger_Split",
  "=== RUN   TestLedger_Split/two_parts",
  "--- FAIL: TestLedger_Split (0.00s)",
  "    --- FAIL: TestLedger_Split/two_parts (0.00s)",
  "        ledger_test.go:20: mismatch",
  "FAIL",
  "coverage: 61.0% of statements",
  "FAIL\texample.com/clodus/internal/verify\t0.012s",
  "ok  \texample.com/clodus/internal/rag\t0.020s\tcoverage: 90.0% of statements",
  "FAIL",
  "",
].join("\n");

describe("coverage-failure-names-test AC-1 parseFailingTests names the failing test and its file", () => {
  it("coverage-failure-names-test AC-1 reads the file and the test path of vitest FAIL lines", () => {
    const cases: {
      name: string;
      output: string;
      expected: { file: string; name: string }[];
    }[] = [
      {
        name: "one failing test in a describe block",
        output: VITEST_OUTPUT,
        expected: [{ file: "src/impl.test.ts", name: "impl > rejects zero" }],
      },
      {
        name: "two failing tests in two files, in output order",
        output: [
          " FAIL  src/b.test.ts > joins parts",
          "AssertionError: expected 2 to be 3",
          " FAIL  src/gate/a.test.ts > parser > nested > rejects empty input",
          "Error: NotImplementedError: parse",
        ].join("\n"),
        expected: [
          { file: "src/b.test.ts", name: "joins parts" },
          {
            file: "src/gate/a.test.ts",
            name: "parser > nested > rejects empty input",
          },
        ],
      },
    ];
    for (const item of cases) {
      expect(parseFailingTests(item.output), item.name).toEqual(item.expected);
    }
  });

  it("coverage-failure-names-test AC-1 reads Go FAIL lines with the package of the following FAIL package line", () => {
    const cases: {
      name: string;
      output: string;
      expected: { file: string; name: string }[];
    }[] = [
      {
        name: "top-level test, parent and subtest of one package",
        output: GO_OUTPUT,
        expected: [
          {
            file: "example.com/clodus/internal/verify",
            name: "TestLedger_Empty",
          },
          {
            file: "example.com/clodus/internal/verify",
            name: "TestLedger_Split",
          },
          {
            file: "example.com/clodus/internal/verify",
            name: "TestLedger_Split/two_parts",
          },
        ],
      },
      {
        name: "two packages, each test gets its own package",
        output: [
          "--- FAIL: TestAlpha (0.00s)",
          "FAIL",
          "FAIL\texample.com/m/alpha\t0.010s",
          "--- FAIL: TestBeta_Case (0.01s)",
          "FAIL",
          "FAIL\texample.com/m/beta\t0.020s",
        ].join("\n"),
        expected: [
          { file: "example.com/m/alpha", name: "TestAlpha" },
          { file: "example.com/m/beta", name: "TestBeta_Case" },
        ],
      },
      {
        name: "no package line after the test",
        output: "--- FAIL: TestOrphan (0.00s)\n    orphan_test.go:3: boom\n",
        expected: [{ file: "", name: "TestOrphan" }],
      },
    ];
    for (const item of cases) {
      expect(parseFailingTests(item.output), item.name).toEqual(item.expected);
    }
  });

  it("coverage-failure-names-test AC-1 parses a long hostile output in bounded time", () => {
    const outputs = [
      `--- FAIL: ${"a".repeat(200_000)}`,
      ` FAIL  ${" > ".repeat(60_000)}`,
      `${"FAIL ".repeat(60_000)}\n${"--- FAIL: ".repeat(30_000)}`,
    ];
    for (const output of outputs) {
      const started = Date.now();

      parseFailingTests(output);

      expect(Date.now() - started).toBeLessThan(2_000);
    }
  });
});

describe("coverage-failure-names-test AC-2 parseFailingTests invents no test name", () => {
  it("coverage-failure-names-test AC-2 returns an empty list for output that fails for another reason", () => {
    const cases: { name: string; output: string }[] = [
      { name: "empty output", output: "" },
      {
        name: "vitest coverage threshold",
        output: [
          " ✓ src/impl.test.ts (2 tests) 3ms",
          " Test Files  1 passed (1)",
          "      Tests  2 passed (2)",
          "ERROR: Coverage for lines (61%) does not meet global threshold (80%)",
        ].join("\n"),
      },
      {
        name: "go build failure",
        output:
          "# example.com/m/alpha\n./alpha.go:3:1: syntax error: unexpected }\n",
      },
      {
        name: "passing go tests",
        output:
          "--- PASS: TestAlpha (0.00s)\nPASS\nok  \texample.com/m/alpha\t0.010s\n",
      },
      {
        name: "module not found",
        output: "Error: Cannot find module '@vitest/coverage-v8'\n",
      },
    ];
    for (const item of cases) {
      expect(parseFailingTests(item.output), item.name).toEqual([]);
    }
  });

  it("coverage-failure-names-test AC-2 property: for any coverage output that contains no FAIL test line parseFailingTests returns an empty list", () => {
    const line = fc.oneof(
      fc.constantFrom(
        " ✓ src/impl.test.ts (3 tests) 5ms",
        "   ✓ impl > accepts one 1ms",
        " Test Files  2 passed (2)",
        "      Tests  1 failed | 4 passed (5)",
        "--- PASS: TestAlpha (0.00s)",
        "=== RUN   TestAlpha",
        "PASS",
        "ok  \texample.com/m/alpha\t0.010s",
        "coverage: 61.0% of statements",
        " % Coverage report from v8",
        "ERROR: Coverage for lines (61%) does not meet global threshold (80%)",
        "",
      ),
      fc.string({ maxLength: 80 }).filter((text) => !text.includes("FAIL")),
    );
    const out = fc.check(
      fc.property(fc.array(line, { maxLength: 30 }), (lines) => {
        expect(parseFailingTests(lines.join("\n"))).toEqual([]);
      }),
      { numRuns: 300 },
    );

    expect(out.failed, fc.defaultReportMessage(out) ?? "").toBe(false);
  });
});
