// EN: Tests of the static scan of `.each` / `.for` calls (stories lock-names-source-fallback AC-2, AC-3; runner-listed-lock-names AC-4).
// RU: Тесты статического разбора вызовов `.each` / `.for` (истории lock-names-source-fallback AC-2, AC-3; runner-listed-lock-names AC-4).
import { describe, expect, it } from "vitest";
import { scanTestFile } from "./test-scan.js";

const TS_PROFILE = {
  assertion_patterns: ["expect("],
  skip_patterns: [".skip(", ".only(", ".todo("],
};

function scan(lines: readonly string[]) {
  return scanTestFile("src/x.test.ts", `${lines.join("\n")}\n`, TS_PROFILE);
}

describe("static scan of each-calls", () => {
  it("keeps the describe.each level", () => {
    const result = scan([
      "const t = [1, 2];",
      'describe.each(t)("group", () => {',
      '  it("a", () => { expect(1).toBe(1); });',
      "});",
    ]);
    expect(result.tests).toEqual(["group > a"]);
    expect(result.unresolved_titles).toBe(0);
  });

  it("keeps the level of describe.for, suite.each and an each-table with brackets", () => {
    const result = scan([
      'describe.for([[1, (2)], [3, 4]])("for group", () => {',
      '  it("b", () => {});',
      "});",
      'suite.each([{ a: 1 }])("suite group", () => {',
      '  test("c", () => {});',
      "});",
      'describe.each([["x", [1, 2]]])("nested", () => {',
      '  describe("inner", () => {',
      '    it("d", () => {});',
      "  });",
      "});",
    ]);
    expect(result.tests).toEqual([
      "for group > b",
      "nested > inner > d",
      "suite group > c",
    ]);
    expect(result.unresolved_titles).toBe(0);
  });

  it("records a resolved each-test under its plain title with the enclosing levels", () => {
    const result = scan([
      'describe("outer", () => {',
      '  it.each([1, 2])("plain title", () => {});',
      '  test.for([1])("other title", () => {});',
      "});",
    ]);
    expect(result.tests).toEqual([
      "outer > other title",
      "outer > plain title",
    ]);
    expect(result.unresolved_titles).toBe(0);
  });

  it("counts unresolved titles", () => {
    const result = scan([
      "const t = [1];",
      'describe.each(t)("$name case", () => {',
      '  it("x", () => {});',
      "});",
      'it.each(t)("adds %i", () => {});',
      'test.for(t)("for %s", () => {});',
      "for (const v of t) {",
      "  it(`title ${v}`, () => {});",
      "}",
      'it.each(t)("plain", () => {});',
      "it(`static`, () => {});",
      'it("100% sure $x", () => {});',
    ]);
    expect(result.unresolved_titles).toBe(4);
    expect(result.tests).toEqual([
      "$name case > x",
      "100% sure $x",
      "plain",
      "static",
    ]);
  });

  it("treats every vitest format placeholder of an each-title as unresolved", () => {
    const placeholders = [
      "%s",
      "%d",
      "%i",
      "%f",
      "%j",
      "%o",
      "%#",
      "%$",
      "$id",
    ];
    for (const placeholder of placeholders) {
      const result = scan([`it.each([1])("case ${placeholder}", () => {});`]);
      expect(result.unresolved_titles, placeholder).toBe(1);
      expect(result.tests, placeholder).toEqual([]);
    }
  });

  it("returns names sorted and without duplicates", () => {
    const result = scan([
      'it("b", () => {});',
      'it("a", () => {});',
      'it("b", () => {});',
      'describe("z", () => { it("y", () => {}); });',
    ]);
    expect(result.tests).toEqual(["a", "b", "z > y"]);
  });

  it("ignores member calls such as regex.test", () => {
    const result = scan([
      'describe("group", () => {',
      '  it("real", () => {',
      '    expect(new RegExp("a").test("abc")).toBe(true);',
      "    expect(/x/.test('x')).toBe(true);",
      '    expect(obj?.test("q")).toBe(1);',
      "  });",
      "});",
      'pattern.test("phantom");',
      'describe.skip("skipped", () => {',
      '  it.each([1])("plain", () => {});',
      "});",
    ]);
    expect(result.tests).toEqual(["group > real", "skipped > plain"]);
    expect(result.unresolved_titles).toBe(0);
  });
});

describe("static scan of tagged-template each-calls", () => {
  it("counts an it.each table with placeholders in the title as unresolved", () => {
    const result = scan([
      "it.each`",
      "  a | b",
      "  ${1} | ${2}",
      '`("adds $a", ({ a }) => {',
      "  expect(a).toBe(1);",
      "});",
    ]);
    expect(result.unresolved_titles).toBe(1);
    expect(result.tests).toEqual([]);
  });

  it("resolves an it.each table without placeholders like the call form", () => {
    const result = scan([
      "it.each`",
      "  a | b",
      "  ${1} | ${2}",
      '`("plain title", () => {});',
    ]);
    expect(result.unresolved_titles).toBe(0);
    expect(result.tests).toEqual(["plain title"]);
  });

  it("counts a describe.each table with placeholders and keeps its suite level", () => {
    const result = scan([
      "describe.each`",
      "  a | b",
      "  ${1} | ${2}",
      '`("group $a", () => {',
      '  it("x", () => {});',
      "});",
    ]);
    expect(result.unresolved_titles).toBe(1);
    expect(result.tests).toEqual(["group $a > x"]);
  });

  it("keeps the suite level of a describe.each table without placeholders", () => {
    const result = scan([
      "describe.each`",
      "  a | b",
      "  ${1} | ${2}",
      '`("group", () => {',
      '  it("x", () => {});',
      "});",
    ]);
    expect(result.unresolved_titles).toBe(0);
    expect(result.tests).toEqual(["group > x"]);
  });
});

describe("static scan of each-calls with a non-literal title", () => {
  it("counts an identifier title of it.each as unresolved", () => {
    const result = scan([
      'const t = "x %i";',
      "it.each([1])(t, (n) => {",
      "  expect(n).toBe(1);",
      "});",
    ]);
    expect(result.unresolved_titles).toBe(1);
    expect(result.tests).toEqual([]);
  });

  it("counts an identifier title of describe.each and a call-expression title of test.for", () => {
    const result = scan([
      'const name = "group %s";',
      "describe.each([1])(name, () => {});",
      "test.for([1])(String(name), () => {});",
    ]);
    expect(result.unresolved_titles).toBe(2);
  });
});
