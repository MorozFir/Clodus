// EN: Round 1 repro tests of the Go helper detection (story go-subtest-owner-ranges): test files inside a utility
// EN: package, helpers whose names look like Fuzz/Example/Test functions, and comments inside import blocks.
// RU: Тесты-воспроизведения раунда 1 для поиска вспомогательных функций Go (история go-subtest-owner-ranges): тестовые
// RU: файлы внутри пакета утилит, вспомогательные функции с именами, похожими на Fuzz/Example/Test, и комментарии
// RU: внутри блоков импорта.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PACKAGE_ROOT } from "../../shared/test-helpers.js";
import { findDynamicRuns, packageDynamicRuns } from "./go-subtests.js";

const FIXTURES = join(PACKAGE_ROOT, "testdata", "go-subtests");

function fixture(name: string): string {
  return readFileSync(join(FIXTURES, name), "utf8");
}

describe("packageDynamicRuns for a test file inside a utility package", () => {
  it("a test file next to the dynamic helper of its own package is dynamic", () => {
    const result = packageDynamicRuns(
      new Map([
        [
          "selfpkg/testutil/testutil.go",
          fixture("selfpkg/testutil/testutil.go"),
        ],
        [
          "selfpkg/testutil/self_test.go",
          fixture("selfpkg/testutil/self_test.go"),
        ],
      ]),
    );
    const self = result.get("selfpkg/testutil/self_test.go");
    expect(self?.functions).toEqual(["TestSelf"]);
    expect(self?.calls).toBeGreaterThanOrEqual(1);
  });
});

describe("findDynamicRuns for helpers named like Go entry points", () => {
  it("a helper with a Fuzz prefix and a lower-case continuation in a test file is a helper", () => {
    const content = [
      "package p",
      "func FuzzyCases(t *testing.T, names []string) {",
      "\tfor _, name := range names {",
      "\t\tt.Run(name, func(t *testing.T) {})",
      "\t}",
      "}",
      "func TestA(t *testing.T) { FuzzyCases(t, nil) }",
    ].join("\n");
    const result = findDynamicRuns(content);
    expect(result.functions).toEqual(["TestA"]);
    expect(result.calls).toBe(1);
  });

  it("a helper with an Example prefix in a utility file widens its importers", () => {
    const util = [
      "package testutil",
      "func ExampleTable(t *testing.T, names []string) {",
      "\tfor _, name := range names {",
      "\t\tt.Run(name, func(t *testing.T) {})",
      "\t}",
      "}",
    ].join("\n");
    const runs = packageDynamicRuns(
      new Map([
        ["u/testutil/testutil.go", util],
        [
          "a/a_test.go",
          'package a\nimport "example.com/m/u/testutil"\nfunc TestA(t *testing.T) { testutil.ExampleTable(t, nil) }\n',
        ],
      ]),
    );
    expect(runs.get("a/a_test.go")?.functions).toEqual(["TestA"]);
  });
});

describe("packageDynamicRuns with comments in import blocks", () => {
  it("an import block with a parenthesis in a comment still widens the importer", () => {
    const runs = packageDynamicRuns(
      new Map([
        ["u/testutil/testutil.go", fixture("utilpkg/testutil/testutil.go")],
        [
          "a/a_test.go",
          'package a\nimport (\n\t"testing" // stdlib (see docs)\n\t"example.com/m/u/testutil"\n)\nfunc TestA(t *testing.T) { testutil.RunCases(t, nil) }\n',
        ],
      ]),
    );
    expect(runs.get("a/a_test.go")?.functions).toEqual(["TestA"]);
  });
});
