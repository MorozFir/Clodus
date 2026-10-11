// EN: Repro test of finding f-2e79b9c58157: a slash after an operand is a division, not the start of a regex literal.
// RU: Тест-воспроизведение замечания f-2e79b9c58157: косая черта после операнда является делением, а не началом регулярного выражения.
import { describe, expect, it } from "vitest";
import { scanTestFile } from "./test-scan.js";

const TS_PROFILE = {
  assertion_patterns: ["expect("],
  skip_patterns: [".skip(", ".only(", ".todo("],
};

describe("static scan with divisions after operands", () => {
  it("a division after a closing parenthesis and an identifier does not swallow a parenthesis of the suite body", () => {
    // EN: Taken as a regex, `/ 2) + k /` would hide the `)` that closes g(...), shifting the suite bounds.
    // RU: Принятое за регулярное выражение `/ 2) + k /` скрыло бы `)`, закрывающую g(...), и сдвинуло бы границы набора.
    const content = [
      'describe("outer", () => {',
      "  const q = g(h(1) / 2) + k / 3;",
      '  it("a", () => { expect(1).toBe(1); });',
      "});",
      'describe("tail", () => {',
      '  it("c", () => { expect(2).toBe(2); });',
      "});",
      "",
    ].join("\n");
    const result = scanTestFile("src/x.test.ts", content, TS_PROFILE);
    expect(result.tests).toEqual(["outer > a", "tail > c"]);
  });
});
