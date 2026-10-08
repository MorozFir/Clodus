import { describe, expect, it } from "vitest";
import { GlobSyntaxError } from "./errors.js";
import { compileGlob, expandBraces, globMatch, globMatchAny } from "./glob.js";

type Row = readonly [pattern: string, path: string, expected: boolean];

// EN: Table of cases for the documented semantics: POSIX paths, `**` crosses
// EN: segments, `*` and `?` stay inside a segment, braces are alternatives.
// RU: Таблица случаев для документированной семантики: POSIX-пути, `**`
// RU: пересекает сегменты, `*` и `?` остаются внутри сегмента, фигурные скобки - альтернативы.
const TABLE: readonly Row[] = [
  // literal
  ["a.txt", "a.txt", true],
  ["a.txt", "b.txt", false],
  ["a.txt", "dir/a.txt", false],
  ["a.txt", "aXtxt", false],
  // star stays inside a segment
  ["*.ts", "a.ts", true],
  ["*.ts", "dir/a.ts", false],
  ["*.ts", "a.tsx", false],
  ["*", "anything", true],
  ["*", "a/b", false],
  ["src/*.ts", "src/a.ts", true],
  ["src/*.ts", "src/x/a.ts", false],
  ["a*b", "ab", true],
  ["a*b", "axxb", true],
  ["a*b", "a/b", false],
  // dotfiles are matched
  ["*", ".hidden", true],
  ["**/*.md", ".claude/x.md", true],
  // question mark
  ["a?c", "abc", true],
  ["a?c", "ac", false],
  ["a?c", "a/c", false],
  // globstar
  ["**", "a", true],
  ["**", "a/b/c", true],
  ["src/**", "src/a.ts", true],
  ["src/**", "src/x/y/a.ts", true],
  ["src/**", "src", false],
  ["src/**", "other/a.ts", false],
  ["**/a.ts", "a.ts", true],
  ["**/a.ts", "x/a.ts", true],
  ["**/a.ts", "x/y/a.ts", true],
  ["**/a.ts", "x/b.ts", false],
  ["a/**/b", "a/b", true],
  ["a/**/b", "a/x/b", true],
  ["a/**/b", "a/x/y/b", true],
  ["a/**/b", "a/xb", false],
  ["a/**/b", "ab", false],
  ["**/*.test.ts", "src/shared/cli.test.ts", true],
  ["**/*.test.ts", "cli.test.ts", true],
  ["**/*.test.ts", "src/cli.ts", false],
  ["a**b", "axxb", true],
  ["a**b", "a/b", false],
  // braces
  ["*.{ts,js}", "a.ts", true],
  ["*.{ts,js}", "a.js", true],
  ["*.{ts,js}", "a.md", false],
  ["{a,b}/c", "a/c", true],
  ["{a,b}/c", "b/c", true],
  ["{a,b}/c", "c/c", false],
  ["x{a,b}{1,2}", "xa1", true],
  ["x{a,b}{1,2}", "xb2", true],
  ["x{a,b}{1,2}", "xc1", false],
  ["{a,{b,c}}d", "bd", true],
  ["{a,{b,c}}d", "cd", true],
  ["{a,{b,c}}d", "ad", true],
  ["{a,{b,c}}d", "dd", false],
  ["a{,b}", "a", true],
  ["a{,b}", "ab", true],
  ["{src,test}/**/*.ts", "test/e2e/x.ts", true],
  ["{src,test}/**/*.ts", "docs/x.ts", false],
  // regular expression characters are literal
  ["a+b(c).txt", "a+b(c).txt", true],
  ["a+b(c).txt", "aab(c).txt", false],
  ["a|b", "a|b", true],
  ["a|b", "a", false],
  ["^a$", "^a$", true],
  // escapes
  ["a\\*b", "a*b", true],
  ["a\\*b", "axb", false],
  ["\\{a,b\\}", "{a,b}", true],
  // manifest style globs used by the sync command
  [
    ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/**",
    ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-01-plan-template.md",
    true,
  ],
  [
    ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md",
    ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md",
    true,
  ],
  [
    "memory-bank/bolts/*/verification/state.json",
    "memory-bank/bolts/b1/verification/state.json",
    true,
  ],
  [
    "memory-bank/bolts/*/verification/state.json",
    "memory-bank/bolts/a/b/verification/state.json",
    false,
  ],
  // empty pattern and empty path
  ["", "", true],
  ["", "a", false],
  ["*", "", true],
];

describe("globMatch", () => {
  it.each(TABLE)("%s vs %s -> %s", (pattern, path, expected) => {
    expect(globMatch(pattern, path)).toBe(expected);
  });
});

describe("globMatchAny", () => {
  it("is true when any pattern matches", () => {
    expect(globMatchAny(["*.md", "src/**"], "src/a.ts")).toBe(true);
    expect(globMatchAny(["*.md", "src/**"], "docs/a.ts")).toBe(false);
    expect(globMatchAny([], "a")).toBe(false);
  });
});

describe("compileGlob", () => {
  it("returns an anchored regular expression", () => {
    const re = compileGlob("a/*.ts");
    expect(re.test("a/x.ts")).toBe(true);
    expect(re.test("xa/x.ts")).toBe(false);
    expect(re.test("a/x.tsx")).toBe(false);
  });

  it("returns a stateless matcher usable repeatedly", () => {
    const re = compileGlob("*.ts");
    expect([re.test("a.ts"), re.test("a.ts"), re.test("a.ts")]).toEqual([
      true,
      true,
      true,
    ]);
  });
});

describe("expandBraces", () => {
  it("expands alternatives, nesting and empty items", () => {
    expect(expandBraces("a{b,c}d")).toEqual(["abd", "acd"]);
    expect(expandBraces("{a,{b,c}}")).toEqual(["a", "b", "c"]);
    expect(expandBraces("x{,y}")).toEqual(["x", "xy"]);
    expect(expandBraces("{a,b}{1,2}")).toEqual(["a1", "a2", "b1", "b2"]);
    expect(expandBraces("plain")).toEqual(["plain"]);
  });
});

describe("syntax errors", () => {
  it.each(["{a,b", "a}", "{a,{b}", "a\\"])("rejects %s", (pattern) => {
    expect(() => compileGlob(pattern)).toThrow(GlobSyntaxError);
  });
});
