// EN: Tests of the vitest JSON parser (story red-gate-failure-classification, AC-2).
// RU: Тесты разбора JSON vitest (история red-gate-failure-classification, AC-2).
import { describe, expect, it } from "vitest";
import { parseVitestJson } from "./parse-vitest-json.js";
import { fixture } from "./test-helpers.js";

const report = parseVitestJson(fixture("vitest-mixed.json"), "/work/repo");

function test(scope: string, name: string) {
  return report.tests.find(
    (item) => item.scope === scope && item.name === name,
  );
}

describe("parseVitestJson", () => {
  it("reports the format and one scope per test file, relative to the repository root", () => {
    expect(report.format).toBe("vitest-json");
    expect(report.scopes.map((item) => item.scope).sort()).toEqual([
      "src/calc.test.ts",
      "src/import-error.test.ts",
      "src/syntax-error.test.ts",
    ]);
  });

  it("names tests by ancestors and title joined with ' > '", () => {
    expect(test("src/calc.test.ts", "calc > adds")?.status).toBe("passed");
    expect(
      test("src/calc.test.ts", "calc > sub > fails an assertion")?.status,
    ).toBe("failed");
    expect(test("src/calc.test.ts", "calc > is skipped")?.status).toBe(
      "skipped",
    );
  });

  it("keeps failure messages as test output", () => {
    expect(
      test("src/calc.test.ts", "calc > sub > fails an assertion")?.output,
    ).toContain("AssertionError");
    expect(
      test("src/calc.test.ts", "calc > sub > stub not implemented")?.output,
    ).toContain("NotImplementedError");
  });

  it("turns suites that failed before running any test into setup failures", () => {
    const scopes = Object.fromEntries(
      report.scopes.map((item) => [item.scope, item.setupFailure]),
    );
    expect(scopes["src/import-error.test.ts"]).toMatchObject({
      kind: "import",
    });
    expect(scopes["src/syntax-error.test.ts"]).toMatchObject({ kind: "build" });
    expect(scopes["src/calc.test.ts"]).toBeNull();
    expect(scopes["src/syntax-error.test.ts"]?.message).toContain(
      "Transform failed",
    );
  });

  it("does not invent tests for failed suites", () => {
    expect(report.tests.filter((item) => item.scope.includes("error"))).toEqual(
      [],
    );
  });

  it("parses a report of passing tests", () => {
    const passing = parseVitestJson(
      fixture("vitest-passing.json"),
      "/work/repo",
    );
    expect(passing.tests.map((item) => [item.name, item.status])).toEqual([
      ["adds", "passed"],
      ["subtracts", "passed"],
    ]);
    expect(passing.tests[0]?.scope).toBe("src/passing.test.ts");
  });

  it("keeps absolute paths outside the root and maps pending, todo to skipped", () => {
    const json = JSON.stringify({
      testResults: [
        {
          name: "/elsewhere/a.test.ts",
          status: "passed",
          message: "",
          assertionResults: [
            {
              ancestorTitles: [],
              title: "t1",
              status: "pending",
              failureMessages: [],
            },
            {
              ancestorTitles: [],
              title: "t2",
              status: "todo",
              failureMessages: [],
            },
          ],
        },
      ],
    });
    const parsed = parseVitestJson(json, "/work/repo");
    expect(parsed.tests.map((item) => [item.scope, item.status])).toEqual([
      ["/elsewhere/a.test.ts", "skipped"],
      ["/elsewhere/a.test.ts", "skipped"],
    ]);
  });

  it("rejects input that is not a vitest report", () => {
    expect(() => parseVitestJson("{oops", "/work/repo")).toThrow(/vitest/i);
    expect(() => parseVitestJson("{}", "/work/repo")).toThrow(/vitest/i);
  });
});
