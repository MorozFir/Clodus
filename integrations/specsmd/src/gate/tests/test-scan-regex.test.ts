// EN: Tests of findings f-b4925ff79b7f and f-119f64afa7d6: regex literals with parentheses do not move suite bounds.
// EN: Division operators are not taken for regex literals.
// RU: Тесты замечаний f-b4925ff79b7f и f-119f64afa7d6: регулярные выражения со скобками не сдвигают границы наборов.
// RU: Операторы деления не принимаются за регулярные выражения.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { scanTestFile } from "./test-scan.js";

const TS_PROFILE = {
  assertion_patterns: ["expect("],
  skip_patterns: [".skip(", ".only(", ".todo("],
};

function scan(lines: readonly string[]) {
  return scanTestFile("src/x.test.ts", `${lines.join("\n")}\n`, TS_PROFILE);
}

describe("static scan with regex literals", () => {
  it("a regex literal with a closing parenthesis in a describe body keeps the suite prefix of later tests", () => {
    const result = scan([
      'describe("outer", () => {',
      "  const closing = /\\)/;",
      '  it("a", () => { expect(1).toBe(1); });',
      '  it("b", () => { expect(2).toBe(2); });',
      "});",
    ]);
    expect(result.tests).toEqual(["outer > a", "outer > b"]);
  });

  it("a regex literal in a nested describe keeps the ancestor suite", () => {
    const result = scan([
      'describe("outer", () => {',
      '  describe("inner", () => {',
      "    const closing = /a)b/g;",
      '    it("a", () => { expect(1).toBe(1); });',
      "  });",
      '  it("b", () => { expect(2).toBe(2); });',
      "});",
    ]);
    expect(result.tests).toEqual(["outer > b", "outer > inner > a"]);
  });

  it("a regex literal in describe.each bodies with a literal and a non-literal title keeps the suite prefix", () => {
    const result = scan([
      "const rows = [1, 2];",
      'describe.each(rows)("literal %s", () => {',
      "  const closing = /\\)/;",
      '  it("a", () => { expect(1).toBe(1); });',
      "});",
      "describe.each(rows)(groupTitle, () => {",
      "  const opening = /[(]/;",
      '  it("b", () => { expect(2).toBe(2); });',
      "});",
      'describe("tail", () => {',
      '  it("c", () => { expect(3).toBe(3); });',
      "});",
    ]);
    expect(result.tests).toEqual([
      "groupTitle > b",
      "literal %s > a",
      "tail > c",
    ]);
  });

  it("an assertion pattern inside a regex literal keeps the assertion count while the suite prefix is kept", () => {
    const result = scan([
      'describe("outer", () => {',
      "  const pattern = /expect([a-z])\\)/;",
      '  it("a", () => { expect(1).toBe(1); });',
      "});",
    ]);
    expect(result.tests).toEqual(["outer > a"]);
    expect(result.assertions).toBe(2);
  });
});

describe("static scan with division operators", () => {
  it("division inside a suite body is not a regex literal and a later regex literal still works", () => {
    const result = scan([
      'describe("outer", () => {',
      "  const half = (total) / 2 / 3;",
      "  const ratio = a / b;",
      "  const closing = /\\)/;",
      '  it("a", () => { expect(1).toBe(1); });',
      "  const quarter = arr[0] / 4;",
      '  it("b", () => { expect(2).toBe(2); });',
      "});",
      'describe("tail", () => {',
      '  it("c", () => { expect(3).toBe(3); });',
      "});",
    ]);
    expect(result.tests).toEqual(["outer > a", "outer > b", "tail > c"]);
  });
});

describe("static scan properties of division operators", () => {
  const DIVISIONS = ["a / b", "(x) / 2", "n / m / k", "arr[0] / 4"];

  function source(names: readonly string[], picks: readonly number[]) {
    const lines = ['describe("suite", () => {', "  const closing = /\\)/;"];
    names.forEach((name, index) => {
      const division = DIVISIONS[(picks[index] ?? 0) % DIVISIONS.length];
      lines.push(`  const v${String(index)} = ${division ?? "a / b"};`);
      lines.push(`  it("${name}", () => { expect(1).toBe(1); });`);
    });
    lines.push("});", 'describe("tail", () => {');
    lines.push('  it("last", () => { expect(2).toBe(2); });', "});");
    return lines;
  }

  function expected(names: readonly string[]): string[] {
    return [...names.map((name) => `suite > ${name}`), "tail > last"].sort();
  }

  it("for any suite body of tests and division expressions, the names are the tests with the suite prefix", () => {
    expect(scan(source(["one", "two"], [0, 1])).tests).toEqual(
      expected(["one", "two"]),
    );
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.stringMatching(/^[a-z]{3,8}$/), {
          minLength: 1,
          maxLength: 4,
        }),
        fc.array(fc.nat(10), { minLength: 4, maxLength: 4 }),
        (names, picks) => {
          expect(scan(source(names, picks)).tests).toEqual(expected(names));
        },
      ),
      { numRuns: 25 },
    );
  });
});
