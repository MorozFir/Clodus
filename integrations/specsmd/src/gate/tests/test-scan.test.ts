// EN: Tests of the static test file scan (story test-lock-and-tamper-check, AC-1, AC-5).
// RU: Тесты статического разбора файлов тестов (история test-lock-and-tamper-check, AC-1, AC-5).
import { describe, expect, it } from "vitest";
import {
  countCatchAllHandlers,
  extractLiterals,
  maxTolerance,
  scanTestFile,
} from "./test-scan.js";

const TS_PROFILE = {
  assertion_patterns: ["expect(", "assert."],
  skip_patterns: [".skip(", ".only(", ".todo("],
};
const GO_PROFILE = {
  assertion_patterns: ["assert.", "require.", "t.Error", "t.Fatal"],
  skip_patterns: ["t.Skip"],
};

const TS_SOURCE = `import { describe, it, expect, test } from "vitest";
// it("commented out", () => { expect(0).toBe(0); });
describe("outer", () => {
  it("a", () => {
    expect(1).toBe(1);
    expect(2).toBe(2);
  });
  describe("inner", () => {
    test("b", () => {
      expect(3).toBe(3);
    });
    it.skip("c", () => {});
  });
  it.only("d", async () => {});
  it.todo("e");
  describe("opts", { timeout: 5 }, () => {
    it('quoted \\'single\\'', () => {});
  });
});
it("top", () => {});
const text = "it('in a string') expect(9)";
/* it("in a block comment", () => {}); */
`;

describe("scanTestFile (TypeScript)", () => {
  const scan = scanTestFile("a.test.ts", TS_SOURCE, TS_PROFILE);

  it("lists tests with ancestors joined by ' > '", () => {
    expect(scan.tests).toEqual([
      "outer > a",
      "outer > d",
      "outer > e",
      "outer > inner > b",
      "outer > inner > c",
      "outer > opts > quoted 'single'",
      "top",
    ]);
  });

  it("counts assertions outside comments and strings", () => {
    expect(scan.assertions).toBe(3);
  });

  it("counts skip markers", () => {
    expect(scan.skip_markers).toBe(3);
  });

  it("handles an empty file", () => {
    expect(scanTestFile("e.test.ts", "", TS_PROFILE)).toEqual({
      tests: [],
      assertions: 0,
      skip_markers: 0,
      unresolved_titles: 0,
    });
  });

  it("ignores template literal titles that interpolate", () => {
    const scanned = scanTestFile(
      "t.test.ts",
      "it(`dyn ${x}`, () => {});\nit(`static`, () => {});\n",
      TS_PROFILE,
    );
    expect(scanned.tests).toEqual(["static"]);
  });
});

const GO_SOURCE = `package verify

import "testing"

func TestA(t *testing.T) {
	t.Run("sub one", func(t *testing.T) {
		require.Equal(t, 1, 1)
		t.Run("deep", func(t *testing.T) { assert.True(t, true) })
	})
	t.Run("sub-two", func(t *testing.T) { t.Fatal("x") })
}

func TestB(t *testing.T) { t.Skip("later") }

func helper(t *testing.T) {}
func TestMain(m *testing.M) {}
func BenchmarkX(b *testing.B) {}
// func TestCommented(t *testing.T) {}

func TestC_Table(t *testing.T) {
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) { t.Error("boom") })
	}
}
`;

describe("scanTestFile (Go)", () => {
  const scan = scanTestFile("x_test.go", GO_SOURCE, GO_PROFILE);

  it("lists test functions and literal subtests with Go name rules", () => {
    expect(scan.tests).toEqual([
      "TestA",
      "TestA/sub-two",
      "TestA/sub_one",
      "TestA/sub_one/deep",
      "TestB",
      "TestC_Table",
    ]);
  });

  it("counts assertions and skip markers", () => {
    expect(scan.assertions).toBe(4);
    expect(scan.skip_markers).toBe(1);
  });
});

describe("extractLiterals", () => {
  it("returns string literals and long numbers of at least six characters", () => {
    const literals = extractLiterals(
      `const a = "short"; const b = 'hello world'; const c = \`template\`; const d = 1234567; const e = 12345; // "commented literal"`,
    );
    expect(literals).toEqual(["hello world", "template", "1234567"]);
  });

  it("honors a custom minimum length and removes duplicates", () => {
    expect(extractLiterals('x("abc"); y("abc"); z("abcd")', 3)).toEqual([
      "abc",
      "abcd",
    ]);
  });

  it("decodes simple escapes", () => {
    expect(extractLiterals('const a = "line\\nbreak";')).toEqual([
      "line\nbreak",
    ]);
  });

  it("skips template literals that interpolate", () => {
    expect(extractLiterals("const a = `value ${x} suffix`;")).toEqual([]);
  });

  it("reads Go raw strings", () => {
    expect(
      extractLiterals('s := `raw string value`\nt := "interpreted"'),
    ).toEqual(["raw string value", "interpreted"]);
  });
});

describe("countCatchAllHandlers (design 4.13 signals)", () => {
  const count = (content: string, file = "a.test.ts"): number =>
    countCatchAllHandlers(file, content);

  it("counts empty catch blocks, also when only a comment is inside", () => {
    expect(count("try { run(); } catch {}")).toBe(1);
    expect(count("try { run(); } catch (e) { /* ignore */ }")).toBe(1);
    expect(count("try {\n run();\n} catch (error) {\n  // nothing\n}\n")).toBe(
      1,
    );
  });

  it("counts promise catches that discard the error", () => {
    expect(count("p.catch(() => {});")).toBe(1);
    expect(count("p.catch(() => undefined);")).toBe(1);
    expect(count("p.catch(() => null);")).toBe(1);
    expect(count("p.catch(function () {});")).toBe(1);
  });

  it("does not count handlers that assert on or rethrow the error", () => {
    expect(
      count("try { run(); } catch (e) { expect(e).toBeInstanceOf(Error); }"),
    ).toBe(0);
    expect(count("p.catch((e) => { throw e; });")).toBe(0);
    expect(count("try { run(); } finally { done(); }")).toBe(0);
  });

  it("ignores text in comments and strings", () => {
    expect(count('const a = "catch {}"; // catch {}\n/* catch {} */')).toBe(0);
  });

  it("counts several handlers", () => {
    expect(count("try { a(); } catch {}\ntry { b(); } catch (e) {}")).toBe(2);
  });

  it("counts recover calls and empty error branches in Go", () => {
    const go =
      "func TestA(t *testing.T) {\n\tdefer func() { recover() }()\n\tif err != nil {\n\t}\n}\n";
    expect(count(go, "x_test.go")).toBe(2);
    expect(
      count(
        "func TestA(t *testing.T) {\n\tif err != nil {\n\t\tt.Fatal(err)\n\t}\n}\n",
        "x_test.go",
      ),
    ).toBe(0);
  });
});

describe("maxTolerance (design 4.13 signals)", () => {
  const tol = (content: string, file = "a.test.ts"): number | null =>
    maxTolerance(file, content);

  it("reads toBeCloseTo digits, with the default of two digits", () => {
    expect(tol("expect(a).toBeCloseTo(1, 5);")).toBe(10 ** -5);
    expect(tol("expect(a).toBeCloseTo(1);")).toBe(10 ** -2);
  });

  it("reads numeric tolerance options and keeps the widest value", () => {
    expect(tol("check(a, { delta: 0.5 });")).toBe(0.5);
    expect(
      tol("check(a, { epsilon: 1e-9 }); check(b, { tolerance: 0.01 });"),
    ).toBe(0.01);
    expect(tol("expect(a).toBeCloseTo(1, 8); check(a, { atol: 0.2 });")).toBe(
      0.2,
    );
  });

  it("reads the delta argument of Go assertions", () => {
    expect(tol("assert.InDelta(t, 1.0, got, 0.01)", "x_test.go")).toBe(0.01);
    expect(tol("assert.InEpsilon(t, 1.0, got, 0.001)", "x_test.go")).toBe(
      0.001,
    );
  });

  it("returns null when the file has no tolerance and ignores comments and strings", () => {
    expect(tol("expect(a).toBe(1);")).toBeNull();
    expect(tol('// toBeCloseTo(1, 1)\nconst s = "delta: 5";')).toBeNull();
  });
});
