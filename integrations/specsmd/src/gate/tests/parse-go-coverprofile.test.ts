// EN: Tests of the Go coverage profile parser (story green-gate-changed-line-coverage, AC-4).
// RU: Тесты разбора профиля покрытия Go (история green-gate-changed-line-coverage, AC-4).
import { describe, expect, it } from "vitest";
import { parseGoCoverprofile } from "./parse-go-coverprofile.js";
import { fixture } from "./test-helpers.js";

describe("parseGoCoverprofile", () => {
  const data = parseGoCoverprofile(fixture("go-coverprofile.out"));
  const ledger = data.files.get("example.com/mod/internal/verify/ledger.go");

  it("expands blocks into lines", () => {
    expect([...(ledger?.lines.keys() ?? [])].sort((a, b) => a - b)).toEqual([
      10, 11, 12, 14, 15, 16, 18, 19, 20, 21, 22,
    ]);
  });

  it("marks a line covered when any block spanning it has a count above zero", () => {
    expect(ledger?.lines.get(11)).toBe(1);
    expect(ledger?.lines.get(15)).toBe(0);
    expect(ledger?.lines.get(20)).toBe(1);
    expect(ledger?.lines.get(21)).toBe(0);
  });

  it("has no branch data", () => {
    expect(data.hasBranches).toBe(false);
    expect(ledger?.branches.size).toBe(0);
  });

  it("keeps several files apart", () => {
    expect(
      data.files.get("example.com/mod/internal/verify/extra.go")?.lines.get(6),
    ).toBe(1);
  });

  it("accepts count and atomic modes and skips malformed lines", () => {
    const parsed = parseGoCoverprofile(
      "mode: atomic\na.go:1.1,2.2 1 5\nnot a block\na.go:x,y 1 1\n",
    );
    expect(parsed.files.get("a.go")?.lines.get(1)).toBe(5);
    expect(parsed.files.get("a.go")?.lines.size).toBe(2);
  });

  it("returns an empty result for empty input", () => {
    expect(parseGoCoverprofile("").files.size).toBe(0);
  });
});
