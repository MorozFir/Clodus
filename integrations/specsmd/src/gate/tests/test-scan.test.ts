// EN: Tests of the static test file scan (story test-lock-and-tamper-check, AC-1, AC-5).
// RU: Тесты статического разбора файлов тестов (история test-lock-and-tamper-check, AC-1, AC-5).
import { describe, expect, it } from "vitest";
import { extractLiterals, scanTestFile } from "./test-scan.js";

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
      "outer > inner > b",
      "outer > inner > c",
      "outer > d",
      "outer > e",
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
      "TestA/sub_one",
      "TestA/sub_one/deep",
      "TestA/sub-two",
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
