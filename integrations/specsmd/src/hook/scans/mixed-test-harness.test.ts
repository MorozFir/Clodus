import { describe, expect, it } from "vitest";

interface Suite {
  name: string;
  status: string;
  message: string;
  assertionResults: {
    title: string;
    status: string;
    failureMessages: string[];
  }[];
}
const helperUrl = new URL("./mixed-test-helpers.js", import.meta.url).href;
const { goReport, coverProfileLcov, validateVitest } = (await import(
  helperUrl
)) as {
  goReport: (
    text: string,
    files: Map<string, string>,
    regex?: RegExp,
    expected?: string[],
  ) => Suite[];
  coverProfileLcov: (text: string, moduleName: string) => string;
  validateVitest: (report: unknown) => boolean;
};
const source = "internal/research/guard/fixture_test.go";
const files = new Map([["TestFixture", source]]);
const events = (...items: Record<string, unknown>[]) =>
  items.map((item) => JSON.stringify(item)).join("\n");

describe("mixed report adapter", () => {
  it("rejects a missing whole expected test even when the package passes", () => {
    expect(() =>
      goReport(events({ Action: "pass" }), files, undefined, ["TestFixture"]),
    ).toThrow("expected test missing");
    expect(() => goReport("", files, undefined, ["TestFixture"])).toThrow(
      "package terminal",
    );
  });

  it("rejects missing and malformed Vitest reports and detects nested failures", () => {
    expect(() => validateVitest({})).toThrow("invalid Vitest report");
    expect(() =>
      validateVitest({
        success: true,
        testResults: [{ name: "x", status: "passed" }],
      }),
    ).toThrow("invalid Vitest suite");
    expect(
      validateVitest({
        success: true,
        testResults: [
          {
            name: "x",
            status: "passed",
            assertionResults: [{ title: "a", status: "failed" }],
          },
        ],
      }),
    ).toBe(true);
    expect(
      validateVitest({
        success: true,
        testResults: [
          {
            name: "x",
            status: "passed",
            assertionResults: [{ title: "a", status: "passed" }],
          },
        ],
      }),
    ).toBe(false);
  });

  it("preserves executed dynamic names and their actual failed or skipped status", () => {
    const result = goReport(
      events(
        {
          Action: "output",
          Test: "TestFixture/dynamic",
          Output: "assertion evidence\n",
        },
        { Action: "fail", Test: "TestFixture/dynamic" },
        { Action: "skip", Test: "TestFixture/conditional" },
        { Action: "fail", Test: "TestFixture" },
        { Action: "fail", Package: "example/internal/research/guard" },
      ),
      files,
    );
    const suite = result.find((item) => item.name === source);
    expect(suite?.assertionResults).toEqual([
      {
        ancestorTitles: [],
        title: "TestFixture/dynamic",
        status: "failed",
        failureMessages: ["assertion evidence\n"],
      },
      {
        ancestorTitles: [],
        title: "TestFixture/conditional",
        status: "skipped",
        failureMessages: [],
      },
      {
        ancestorTitles: [],
        title: "TestFixture",
        status: "failed",
        failureMessages: ["Go test failed"],
      },
    ]);
    expect(suite?.status).toBe("failed");
  });

  it("does not fabricate a pass for a run event lacking a terminal outcome", () => {
    expect(() =>
      goReport(events({ Action: "run", Test: "TestFixture" }), files),
    ).toThrow("package terminal");
    expect(() =>
      goReport(
        events({ Action: "run", Test: "TestFixture" }, { Action: "pass" }),
        files,
      ),
    ).toThrow("missing terminal");
  });

  it("retains package failure even when selected test names match nothing", () => {
    const result = goReport(
      events(
        { Action: "output", Output: "compile failed\n" },
        { Action: "fail", Package: "example/internal/research/guard" },
      ),
      files,
      /^Other$/,
    );
    expect(result).toEqual([
      {
        name: "internal/research/guard",
        status: "failed",
        message: "compile failed\n",
        assertionResults: [],
      },
    ]);
  });

  it("rejects unmapped runtime names instead of silently losing a test", () => {
    expect(() =>
      goReport(
        events(
          { Action: "pass", Test: "TestMissing/dynamic" },
          { Action: "pass" },
        ),
        files,
      ),
    ).toThrow("no declaration mapping");
  });

  it("filters exact selected names while preserving their source filename", () => {
    const result = goReport(
      events(
        { Action: "pass", Test: "TestFixture/a" },
        { Action: "skip", Test: "TestFixture/b" },
        { Action: "pass" },
      ),
      files,
      /^TestFixture\/b$/,
    );
    expect(result[0]?.name).toBe(source);
    expect(
      result[0]?.assertionResults.map((item) => [item.title, item.status]),
    ).toEqual([["TestFixture/b", "skipped"]]);
  });

  it("converts measured blocks with native inclusive line and overlap semantics", () => {
    const result = coverProfileLcov(
      "mode: atomic\nexample/internal/research/guard/a.go:3.1,5.2 2 4\nexample/internal/research/guard/a.go:5.3,6.1 1 0\n",
      "example",
    );
    expect(result).toBe(
      "SF:internal/research/guard/a.go\nDA:3,4\nDA:4,4\nDA:5,4\nDA:6,0\nend_of_record\n",
    );
    expect(result).not.toContain("BRDA:");
    expect(result).not.toContain("FN:");
  });

  it("rejects malformed blocks and sources outside the measured package", () => {
    expect(() =>
      coverProfileLcov("mode: atomic\ninvalid\n", "example"),
    ).toThrow("invalid Go coverprofile");
    expect(() =>
      coverProfileLcov(
        "mode: atomic\nexample/other/a.go:1.1,2.1 1 1\n",
        "example",
      ),
    ).toThrow("unexpected coverage source");
  });
});
