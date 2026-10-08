// EN: Tests of the `go test -json` parser (story red-gate-failure-classification, AC-1).
// RU: Тесты разбора `go test -json` (история red-gate-failure-classification, AC-1).
import { describe, expect, it } from "vitest";
import { parseGoTestJson } from "./parse-go-test-json.js";
import { fixture } from "./test-helpers.js";

const report = parseGoTestJson(fixture("go-test-mixed.ndjson"));

function test(scope: string, name: string) {
  return report.tests.find(
    (item) => item.scope === scope && item.name === name,
  );
}
function scope(name: string) {
  return report.scopes.find((item) => item.scope === name);
}

const VERIFY = "example.com/mod/internal/verify";

describe("parseGoTestJson", () => {
  it("reports the format and one scope per package", () => {
    expect(report.format).toBe("go-test-json");
    expect(report.scopes.map((item) => item.scope).sort()).toEqual([
      "example.com/mod/internal/a",
      "example.com/mod/internal/b",
      "example.com/mod/internal/broken",
      "example.com/mod/internal/imports",
      "example.com/mod/internal/panicker",
      "example.com/mod/internal/slow",
      "example.com/mod/internal/verify",
      "example.com/mod/internal/worker",
    ]);
  });

  it("maps pass, fail and skip actions to statuses", () => {
    expect(test(VERIFY, "TestOk")?.status).toBe("passed");
    expect(test(VERIFY, "TestPlain")?.status).toBe("failed");
    expect(test(VERIFY, "TestSkipped")?.status).toBe("skipped");
    expect(test(VERIFY, "TestLedger_Transition/open_to_fixed")?.status).toBe(
      "failed",
    );
  });

  it("collects the output lines of a test, not of other tests", () => {
    expect(test(VERIFY, "TestPlain")?.output).toContain("got 1, want 2");
    expect(test(VERIFY, "TestOk")?.output).not.toContain("got 1");
    expect(
      test(VERIFY, "TestLedger_Transition/open_to_fixed")?.output,
    ).toContain("Error Trace");
  });

  it("marks tests that started but never finished as unfinished", () => {
    expect(
      test("example.com/mod/internal/worker", "TestGoroutine")?.status,
    ).toBe("unfinished");
    expect(test("example.com/mod/internal/slow", "TestSlow")?.status).toBe(
      "unfinished",
    );
  });

  it("detects package level panics and timeouts", () => {
    expect(scope("example.com/mod/internal/worker")).toMatchObject({
      panicked: true,
      timedOut: false,
    });
    expect(scope("example.com/mod/internal/slow")).toMatchObject({
      panicked: true,
      timedOut: true,
    });
    expect(scope(VERIFY)).toMatchObject({ panicked: false, timedOut: false });
    expect(scope("example.com/mod/internal/worker")?.output).toContain(
      "ErrNotImplemented",
    );
  });

  it("detects build and setup failures and tells missing packages from compile errors", () => {
    expect(
      scope("example.com/mod/internal/broken")?.setupFailure,
    ).toMatchObject({
      kind: "build",
    });
    expect(
      scope("example.com/mod/internal/broken")?.setupFailure?.message,
    ).toContain("undefined: Compute");
    expect(
      scope("example.com/mod/internal/imports")?.setupFailure,
    ).toMatchObject({
      kind: "import",
    });
    expect(scope(VERIFY)?.setupFailure).toBeNull();
  });

  it("keeps same-named tests of different packages apart", () => {
    expect(test("example.com/mod/internal/a", "TestSame")?.status).toBe(
      "passed",
    );
    expect(test("example.com/mod/internal/b", "TestSame")?.status).toBe(
      "failed",
    );
  });

  it("ignores blank lines and non-JSON noise", () => {
    const parsed = parseGoTestJson(
      '\nnot json\n{"Action":"run","Package":"p","Test":"TestX"}\n{"Action":"pass","Package":"p","Test":"TestX"}\n',
    );
    expect(parsed.tests).toEqual([
      { scope: "p", name: "TestX", status: "passed", output: "" },
    ]);
  });

  it("returns an empty report for empty input", () => {
    expect(parseGoTestJson("")).toEqual({
      format: "go-test-json",
      scopes: [],
      tests: [],
    });
  });
});
