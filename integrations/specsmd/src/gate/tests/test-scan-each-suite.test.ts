// EN: Tests of finding f-295197454861: a describe.each / suite.each level with a non-literal title stays in the names.
// RU: Тесты замечания f-295197454861: уровень describe.each / suite.each с нелитеральным названием остается в именах.
import { describe, expect, it } from "vitest";
import { scanTestFile } from "./test-scan.js";

const TS_PROFILE = {
  assertion_patterns: ["expect("],
  skip_patterns: [".skip(", ".only(", ".todo("],
};

function scan(lines: readonly string[]) {
  return scanTestFile("src/x.test.ts", `${lines.join("\n")}\n`, TS_PROFILE);
}

describe("static scan of each-suites with a non-literal title", () => {
  it("describe.each and suite.each with a non-literal title keep the level as written", () => {
    const result = scan([
      "const rows = [1, 2];",
      "describe.each(rows)(groupTitle, () => {",
      '  it("a", () => { expect(1).toBe(1); });',
      "});",
      "suite.each(rows)(suiteTitle, () => {",
      '  test("b", () => { expect(1).toBe(1); });',
      "});",
    ]);
    expect(result.tests).toEqual(["groupTitle > a", "suiteTitle > b"]);
    expect(result.unresolved_titles).toBe(2);
  });

  it("takes the title expression up to the first top-level comma and keeps outer levels", () => {
    const result = scan([
      'describe("outer", () => {',
      "  describe.each(rows)(titleOf(1, 2), () => {",
      '    it("c", () => {});',
      "  });",
      "  describe.for(rows)( plain , () => {",
      '    it("d", () => {});',
      "  });",
      "});",
    ]);
    expect(result.tests).toEqual([
      "outer > plain > d",
      "outer > titleOf(1, 2) > c",
    ]);
    expect(result.unresolved_titles).toBe(2);
  });

  it("counts a nested each-test with a placeholder title once and keeps the non-literal level", () => {
    const result = scan([
      "describe.each(rows)(groupTitle, () => {",
      '  it.each(rows)("adds %i", () => {});',
      '  it("e", () => {});',
      "});",
    ]);
    expect(result.tests).toEqual(["groupTitle > e"]);
    expect(result.unresolved_titles).toBe(2);
  });
});
