// EN: Tests of the lcov parser (story green-gate-changed-line-coverage, AC-4).
// RU: Тесты разбора lcov (история green-gate-changed-line-coverage, AC-4).
import { describe, expect, it } from "vitest";
import { parseLcov } from "./parse-lcov.js";
import { fixture } from "./test-helpers.js";

describe("parseLcov", () => {
  const data = parseLcov(fixture("vitest-coverage.lcov"));
  const file = data.files.get("src/calc.ts");

  it("reads instrumented lines with hit counts", () => {
    expect(data.files.size).toBe(1);
    expect(file?.lines.get(1)).toBe(1);
    expect(file?.lines.get(2)).toBe(0);
    expect(file?.lines.get(9)).toBe(0);
    expect(file?.lines.has(16)).toBe(false);
    expect(file?.lines.size).toBe(15);
  });

  it("reads branches per line and treats '-' as not taken", () => {
    expect(data.hasBranches).toBe(true);
    expect(file?.branches.get(4)).toEqual({ total: 1, taken: 1 });
    expect(file?.branches.get(8)).toEqual({ total: 1, taken: 0 });
  });

  it("aggregates several branches of one line", () => {
    const parsed = parseLcov(
      "SF:a.ts\nDA:5,1\nBRDA:5,0,0,3\nBRDA:5,0,1,-\nBRDA:5,1,0,0\nend_of_record\n",
    );
    expect(parsed.files.get("a.ts")?.branches.get(5)).toEqual({
      total: 3,
      taken: 1,
    });
  });

  it("reports no branches when the tracefile has no BRDA records", () => {
    const parsed = parseLcov("SF:a.ts\nDA:1,1\nend_of_record\n");
    expect(parsed.hasBranches).toBe(false);
    expect(parsed.files.get("a.ts")?.branches.size).toBe(0);
  });

  it("sums the hits of repeated records of the same file", () => {
    const parsed = parseLcov(
      "SF:a.ts\nDA:1,1\nDA:2,0\nend_of_record\nSF:a.ts\nDA:1,2\nDA:2,1\nend_of_record\n",
    );
    expect(parsed.files.get("a.ts")?.lines.get(1)).toBe(3);
    expect(parsed.files.get("a.ts")?.lines.get(2)).toBe(1);
  });

  it("ignores unknown records, blank lines and CRLF endings", () => {
    const parsed = parseLcov(
      "TN:\r\nSF:a.ts\r\nFN:1,f\r\nDA:3,1,abcdef\r\n\r\nend_of_record\r\n",
    );
    expect(parsed.files.get("a.ts")?.lines.get(3)).toBe(1);
  });

  it("ignores DA lines outside a record and malformed lines", () => {
    const parsed = parseLcov(
      "DA:1,1\nSF:a.ts\nDA:x,y\nDA:2\nDA:4,1\nend_of_record\n",
    );
    expect([...(parsed.files.get("a.ts")?.lines ?? [])]).toEqual([[4, 1]]);
  });

  it("returns an empty result for empty input", () => {
    const parsed = parseLcov("");
    expect(parsed.files.size).toBe(0);
    expect(parsed.hasBranches).toBe(false);
  });
});
