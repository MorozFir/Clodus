// EN: Repro tests of findings f-4be7d4ca751d (skipIf/runIf calls), f-730feadafd4a (each-suite callback bound)
// EN: and f-7f6001277672 (normalised each-suite title) in the static scan.
// RU: Тесты воспроизведения замечаний f-4be7d4ca751d (вызовы skipIf/runIf), f-730feadafd4a (граница колбэка
// RU: each-набора) и f-7f6001277672 (нормализация названия each-набора) в статическом разборе.
import { describe, expect, it } from "vitest";
import { scanTestFile } from "./test-scan.js";

const TS_PROFILE = {
  assertion_patterns: ["expect("],
  skip_patterns: [".skip(", ".only(", ".todo("],
};

function scan(lines: readonly string[]) {
  return scanTestFile("src/x.test.ts", `${lines.join("\n")}\n`, TS_PROFILE);
}

describe("static scan of conditional skip calls", () => {
  it("records titles of it.skipIf, test.runIf and tests inside describe.skipIf", () => {
    const result = scan([
      'it.skipIf(cond)("x", () => { expect(1).toBe(1); });',
      'test.runIf(cond)("y", () => { expect(1).toBe(1); });',
      'describe.skipIf(cond)("g", () => {',
      '  it("z", () => { expect(1).toBe(1); });',
      "});",
    ]);
    expect(result.tests).toEqual(["g > z", "x", "y"]);
    expect(result.unresolved_titles).toBe(0);
  });
});

describe("static scan of each-suite callback bounds", () => {
  it("a referenced callback does not borrow the body of a later describe", () => {
    const result = scan([
      "describe.each(rows)(titleExpr, callbackRef);",
      'describe("other", () => {',
      '  it("x", () => { expect(1).toBe(1); });',
      "});",
    ]);
    expect(result.tests).toEqual(["other > x"]);
  });
});

describe("static scan of each-suite title normalisation", () => {
  it("drops comments and collapses whitespace runs of a multi-line title expression", () => {
    const block = scan([
      "describe.each(rows)(",
      "  titleOf( /* c */ a,",
      " b ),",
      '  () => { it("a", () => {}); });',
    ]);
    expect(block.tests).toEqual(["titleOf( a, b ) > a"]);

    const line = scan([
      "describe.each(rows)(",
      "  titleOf(a, // note",
      "    b),",
      '  () => { it("a", () => {}); });',
    ]);
    expect(line.tests).toEqual(["titleOf(a, b) > a"]);
  });
});
