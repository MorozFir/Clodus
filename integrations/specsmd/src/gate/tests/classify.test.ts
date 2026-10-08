// EN: Tests of failure classification (story red-gate-failure-classification, AC-1, AC-2, EC-1, EC-2, EC-4).
// RU: Тесты классификации падений (история red-gate-failure-classification, AC-1, AC-2, EC-1, EC-2, EC-4).
import { describe, expect, it } from "vitest";
import { classifyTests } from "./classify.js";
import { parseGoTestJson } from "./parse-go-test-json.js";
import { parseVitestJson } from "./parse-vitest-json.js";
import { fixture } from "./test-helpers.js";
import type { ParsedTestReport } from "./test-report.js";
import type { FailureClass } from "./types.js";

function classes(
  ids: readonly string[],
  report: ParsedTestReport,
  sentinel: string,
): Record<string, FailureClass> {
  const result = classifyTests(
    ids.map((id) => ({ id, criteria: [] })),
    report,
    sentinel,
  );
  return Object.fromEntries(result.map((item) => [item.test, item.class]));
}

describe("go test -json fixtures", () => {
  const report = parseGoTestJson(fixture("go-test-mixed.ndjson"));
  const table: [string, FailureClass][] = [
    [
      "internal/verify/ledger_test.go::TestLedger_Transition/open_to_fixed",
      "assertion",
    ],
    ["internal/verify/ledger_test.go::TestPlain", "assertion"],
    ["internal/verify/ledger_test.go::TestFind", "not-implemented"],
    ["internal/verify/ledger_test.go::TestOk", "passed"],
    ["internal/verify/ledger_test.go::TestIndexPanics", "panic"],
    ["internal/verify/ledger_test.go::TestSkipped", "missing"],
    ["internal/verify/ledger_test.go::TestAbsent", "missing"],
    ["internal/worker/worker_test.go::TestGoroutine", "not-implemented"],
    ["internal/panicker/panicker_test.go::TestGoroutineBoom", "panic"],
    ["internal/slow/slow_test.go::TestSlow", "timeout"],
    ["internal/broken/broken_test.go::TestAnything", "build"],
    ["internal/imports/imports_test.go::TestAnything", "import"],
    ["internal/a/same_test.go::TestSame", "passed"],
    ["internal/b/same_test.go::TestSame", "assertion"],
  ];

  it.each(table)("classifies %s as %s", (id, expected) => {
    expect(classes([id], report, "ErrNotImplemented")[id]).toBe(expected);
  });

  it("accepts only assertion and not-implemented", () => {
    const result = classifyTests(
      table.map(([id]) => ({ id, criteria: ["s#AC-1"] })),
      report,
      "ErrNotImplemented",
    );
    for (const item of result) {
      expect(item.accepted).toBe(
        item.class === "assertion" || item.class === "not-implemented",
      );
      expect(item.criteria).toEqual(["s#AC-1"]);
      expect(item.finding).toBeNull();
    }
  });

  it("treats the sentinel as text: without the sentinel a goroutine panic is a panic (EC-2)", () => {
    expect(
      classes(
        ["internal/worker/worker_test.go::TestGoroutine"],
        report,
        "ErrOther",
      )["internal/worker/worker_test.go::TestGoroutine"],
    ).toBe("panic");
  });

  it("qualifies ids by package so equal names do not collide (EC-4)", () => {
    const result = classes(
      [
        "internal/a/same_test.go::TestSame",
        "internal/b/same_test.go::TestSame",
      ],
      report,
      "ErrNotImplemented",
    );
    expect(result["internal/a/same_test.go::TestSame"]).toBe("passed");
    expect(result["internal/b/same_test.go::TestSame"]).toBe("assertion");
  });

  it("matches a package by directory suffix on a path boundary", () => {
    expect(
      classes(
        ["internal/verif/x_test.go::TestOk"],
        report,
        "ErrNotImplemented",
      )["internal/verif/x_test.go::TestOk"],
    ).toBe("missing");
  });

  it("includes a message excerpt for failures", () => {
    const [item] = classifyTests(
      [{ id: "internal/verify/ledger_test.go::TestPlain", criteria: [] }],
      report,
      "ErrNotImplemented",
    );
    expect(item?.message).toContain("got 1, want 2");
  });
});

describe("vitest fixtures", () => {
  const report = parseVitestJson(fixture("vitest-mixed.json"), "/work/repo");
  const table: [string, FailureClass][] = [
    ["src/calc.test.ts::calc > adds", "passed"],
    ["src/calc.test.ts::calc > sub > fails an assertion", "assertion"],
    ["src/calc.test.ts::calc > sub > stub not implemented", "not-implemented"],
    ["src/calc.test.ts::calc > throws a type error", "panic"],
    ["src/calc.test.ts::calc > times out", "timeout"],
    ["src/calc.test.ts::calc > is skipped", "missing"],
    ["src/import-error.test.ts::import error > never runs", "import"],
    ["src/syntax-error.test.ts::never runs", "build"],
    ["src/absent.test.ts::nothing", "missing"],
  ];

  it.each(table)("classifies %s as %s", (id, expected) => {
    expect(classes([id], report, "NotImplementedError")[id]).toBe(expected);
  });

  it("recognizes the timeout message of other vitest versions", () => {
    const custom = parseVitestJson(
      JSON.stringify({
        testResults: [
          {
            name: "/work/repo/a.test.ts",
            status: "failed",
            message: "",
            assertionResults: [
              {
                ancestorTitles: [],
                title: "slow",
                status: "failed",
                failureMessages: ["Error: Test timed out in 5000ms."],
              },
            ],
          },
        ],
      }),
      "/work/repo",
    );
    expect(
      classes(["a.test.ts::slow"], custom, "NotImplementedError")[
        "a.test.ts::slow"
      ],
    ).toBe("timeout");
  });

  it("prefers the sentinel over other failure text", () => {
    const custom = parseVitestJson(
      JSON.stringify({
        testResults: [
          {
            name: "/work/repo/a.test.ts",
            status: "failed",
            message: "",
            assertionResults: [
              {
                ancestorTitles: [],
                title: "t",
                status: "failed",
                failureMessages: [
                  "AssertionError: expected NotImplementedError to be 1",
                ],
              },
            ],
          },
        ],
      }),
      "/work/repo",
    );
    expect(
      classes(["a.test.ts::t"], custom, "NotImplementedError")["a.test.ts::t"],
    ).toBe("not-implemented");
  });
});

describe("findings", () => {
  it("carries the finding id of a planned test", () => {
    const report = parseVitestJson(fixture("vitest-mixed.json"), "/work/repo");
    const [item] = classifyTests(
      [
        {
          id: "src/calc.test.ts::calc > adds",
          criteria: [],
          finding: "f-3b9c0d1e2a4f",
        },
      ],
      report,
      "NotImplementedError",
    );
    expect(item?.finding).toBe("f-3b9c0d1e2a4f");
  });
});
