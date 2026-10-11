// EN: Tests of the Go dynamic run detection per owner function and per package (story go-subtest-owner-ranges):
// EN: owner ranges of benchmarks, fuzz targets and examples, helpers in other files and in test utility packages,
// EN: and dynamic functions that the run reports without subtests.
// RU: Тесты поиска динамических запусков Go по функции-владельцу и по пакету (история go-subtest-owner-ranges):
// RU: диапазоны бенчмарков, fuzz-целей и примеров, вспомогательные функции в других файлах и в пакетах
// RU: тестовых утилит, а также динамические функции, о которых запуск сообщает без подтестов.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import {
  findDynamicRuns,
  goSubtestNames,
  packageDynamicRuns,
  scanGoRuns,
} from "./go-subtests.js";
import { makeProfile } from "./test-helpers.js";
import type { ProfileConfig } from "./types.js";

afterEach(cleanupTempDirs);

const FIXTURES = join(PACKAGE_ROOT, "testdata", "go-subtests");
const HAS_GO = spawnSync("go", ["version"], { encoding: "utf8" }).status === 0;
// EN: Tests that run `go` are skipped when the toolchain is not installed: there is nothing to run.
// RU: Тесты, запускающие `go`, пропускаются, если набор инструментов не установлен: запускать нечего.
const goIt = it.skipIf(!HAS_GO);

function fixture(name: string): string {
  return readFileSync(join(FIXTURES, name), "utf8");
}

function goProfile(): ProfileConfig {
  const base = makeProfile();
  return makeProfile({
    report_format: "go-test-json",
    test_globs: ["**/*_test.go"],
    commands: {
      ...base.commands,
      test_selected: ["go", "test", "-json", "-run", "{regex}", "{packages}"],
    },
  });
}

// EN: Names of an independent `go test -json` run of one package directory, restricted to given functions.
// RU: Имена независимого запуска `go test -json` одного каталога пакета, ограниченные заданными функциями.
function reportedNames(
  cwd: string,
  directory: string,
  functions: readonly string[],
): string[] {
  const run = spawnSync("go", ["test", "-json", `./${directory}`], {
    cwd,
    encoding: "utf8",
  });
  const names = new Set<string>();
  for (const line of run.stdout.split("\n")) {
    if (!line.startsWith("{")) {
      continue;
    }
    const event = JSON.parse(line) as { Action?: string; Test?: string };
    if (event.Action !== "run" || event.Test === undefined) {
      continue;
    }
    if (functions.includes(event.Test.split("/")[0] ?? "")) {
      names.add(event.Test);
    }
  }
  return [...names].sort();
}

const MIXED = [
  "package p",
  "func TestA(t *testing.T) {",
  '\tt.Run("lit", func(t *testing.T) {})',
  "}",
  "func BenchmarkB(b *testing.B) {",
  "\tfor _, name := range names {",
  "\t\tb.Run(name, func(b *testing.B) {})",
  "\t}",
  "}",
  "func FuzzC(f *testing.F) {",
  "\tf.Run(name, func(t *testing.T) {})",
  "}",
  "func ExampleD() {",
  "\tx.Run(name, 1)",
  "}",
].join("\n");

describe("findDynamicRuns owner ranges", () => {
  it("dynamic runs in Benchmark, Fuzz and Example functions are ignored", () => {
    expect(findDynamicRuns(MIXED)).toEqual({ functions: [], calls: 0 });
  });

  it("a dynamic run in a Test function is counted next to ignored runs of a benchmark", () => {
    const content = [
      "package p",
      "func TestA(t *testing.T) {",
      "\tt.Run(name, func(t *testing.T) {})",
      "}",
      "func TestB(t *testing.T) {",
      '\tt.Run("lit", func(t *testing.T) {})',
      "}",
      "func BenchmarkC(b *testing.B) {",
      "\tb.Run(name, func(b *testing.B) {})",
      "}",
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({
      functions: ["TestA"],
      calls: 1,
    });
  });

  it("a dynamic run outside every range is a helper call and lists all tests", () => {
    const content = [
      "package p",
      "func runAll(t *testing.T, names []string) {",
      "\tfor _, name := range names {",
      "\t\tt.Run(name, func(t *testing.T) {})",
      "\t}",
      "}",
      "func TestB(t *testing.T) { runAll(t, nil) }",
      "func TestA(t *testing.T) { runAll(t, nil) }",
      "func BenchmarkC(b *testing.B) {",
      "\tb.Run(name, func(b *testing.B) {})",
      "}",
    ].join("\n");
    expect(scanGoRuns(content)).toEqual({
      functions: ["TestA", "TestB"],
      calls: 1,
      tests: ["TestA", "TestB"],
      helper: true,
    });
  });

  it("a file without dynamic runs lists its test names and no helper", () => {
    const content = [
      "package p",
      "func TestZ(t *testing.T) {}",
      "func TestM(m *testing.M) {}",
      "func TestY(t *testing.T) {}",
    ].join("\n");
    expect(scanGoRuns(content)).toEqual({
      functions: [],
      calls: 0,
      tests: ["TestY", "TestZ"],
      helper: false,
    });
  });
});

describe("findDynamicRuns owner range properties", () => {
  it("literal tests with dynamic runs in benchmarks, fuzz targets and examples have no dynamic functions", () => {
    expect(findDynamicRuns(MIXED).functions).toEqual([]);
    expect(findDynamicRuns(MIXED).calls).toBe(0);
    const ident = fc.stringMatching(/^[A-Z][a-z]{2,7}$/);
    fc.assert(
      fc.property(
        fc.uniqueArray(ident, { minLength: 0, maxLength: 4 }),
        fc.uniqueArray(ident, { minLength: 1, maxLength: 4 }),
        fc.constantFrom("b", "f", "x"),
        fc.constantFrom("Benchmark", "Fuzz", "Example"),
        (tests, others, receiver, kind) => {
          const lines = ["package p"];
          for (const name of tests) {
            lines.push(
              `func Test${name}(t *testing.T) {`,
              `\tt.Run("${name}", func(t *testing.T) {})`,
              "}",
            );
          }
          for (const name of others) {
            lines.push(
              `func ${kind}${name}() {`,
              `\t${receiver}.Run(${name}, func() {})`,
              "}",
            );
          }
          const runs = findDynamicRuns(lines.join("\n"));
          expect(runs.functions).toEqual([]);
          expect(runs.calls).toBe(0);
        },
      ),
    );
  });
});

describe("packageDynamicRuns", () => {
  it("a helper in one test file makes every test function of the directory dynamic", () => {
    const files = new Map<string, string>([
      [
        "pkg/a_test.go",
        'package pkg\nfunc TestA(t *testing.T) {\n\tt.Run("lit", func(t *testing.T) {})\n}\n',
      ],
      [
        "pkg/b_test.go",
        [
          "package pkg",
          "func runAll(t *testing.T, names []string) {",
          "\tfor _, name := range names {",
          "\t\tt.Run(name, func(t *testing.T) {})",
          "\t}",
          "}",
          "func TestB(t *testing.T) { runAll(t, nil) }",
        ].join("\n"),
      ],
      [
        "other/c_test.go",
        'package other\nfunc TestC(t *testing.T) {\n\tt.Run("lit", func(t *testing.T) {})\n}\n',
      ],
    ]);
    const result = packageDynamicRuns(files);
    expect([...result.keys()].sort()).toEqual([
      "pkg/a_test.go",
      "pkg/b_test.go",
    ]);
    expect(result.get("pkg/a_test.go")).toEqual({
      functions: ["TestA"],
      calls: 1,
      tests: ["TestA"],
      helper: false,
    });
    const b = result.get("pkg/b_test.go");
    expect(b?.functions).toEqual(["TestB"]);
    expect(b?.helper).toBe(true);
    expect(b?.calls).toBeGreaterThanOrEqual(1);
  });

  it("a helper called from two test functions lists both of them", () => {
    const files = new Map<string, string>([
      ["helpers/shared_test.go", fixture("helpers/shared_test.go")],
      ["helpers/cases_test.go", fixture("helpers/cases_test.go")],
    ]);
    const result = packageDynamicRuns(files);
    expect([...result.keys()]).toEqual(["helpers/cases_test.go"]);
    const cases = result.get("helpers/cases_test.go");
    expect(cases?.functions).toEqual(["TestAlpha", "TestBeta"]);
    expect(cases?.calls).toBe(2);
    expect(cases?.tests).toEqual(["TestAlpha", "TestBeta"]);
    expect(cases?.helper).toBe(false);
  });

  it("a test file importing a utility package with a dynamic run is dynamic", () => {
    const util = fixture("utilpkg/testutil/testutil.go");
    const files = new Map<string, string>([
      ["utilpkg/testutil/testutil.go", util],
      ["utilpkg/table_test.go", fixture("utilpkg/table_test.go")],
      [
        "utilpkg/alias_test.go",
        'package utilpkg\nimport (\n\t"testing"\n\ttu "example.com/gosub/utilpkg/testutil"\n)\nfunc TestAlias(t *testing.T) { tu.RunCases(t, nil) }\n',
      ],
      [
        "single/single_test.go",
        'package single\nimport "example.com/gosub/utilpkg/testutil"\nfunc TestSingle(t *testing.T) { testutil.RunCases(t, nil) }\n',
      ],
      [
        "unrelated/unrelated_test.go",
        'package unrelated\nimport "example.com/gosub/utilpkg/other"\nfunc TestUnrelated(t *testing.T) { other.Do(t) }\n',
      ],
      [
        "plain/plain_test.go",
        'package plain\nfunc TestPlain(t *testing.T) {\n\tt.Run("lit", func(t *testing.T) {})\n}\n',
      ],
    ]);
    const result = packageDynamicRuns(files);
    expect([...result.keys()].sort()).toEqual([
      "single/single_test.go",
      "utilpkg/alias_test.go",
      "utilpkg/table_test.go",
    ]);
    expect(result.get("utilpkg/table_test.go")?.functions).toEqual([
      "TestUtil",
    ]);
    expect(result.get("utilpkg/alias_test.go")?.functions).toEqual([
      "TestAlias",
    ]);
    expect(result.get("single/single_test.go")?.functions).toEqual([
      "TestSingle",
    ]);
    expect(result.get("utilpkg/table_test.go")?.calls).toBeGreaterThanOrEqual(
      1,
    );
  });

  it("a utility package whose dynamic run is in a benchmark does not make its importers dynamic", () => {
    const util = [
      "package testutil",
      "func Bench(b *testing.B, names []string) {",
      "}",
      "func BenchmarkAll(b *testing.B) {",
      "\tb.Run(name, func(b *testing.B) {})",
      "}",
    ].join("\n");
    const files = new Map<string, string>([
      ["utilpkg/testutil/bench_test.go", util],
      ["utilpkg/table_test.go", fixture("utilpkg/table_test.go")],
    ]);
    expect(packageDynamicRuns(files).size).toBe(0);
  });

  it("files without dynamic runs give an empty result", () => {
    const files = new Map<string, string>([
      ["lit/lit_test.go", fixture("literal_test.go")],
    ]);
    expect(packageDynamicRuns(files).size).toBe(0);
  });
});

describe("goSubtestNames across files", () => {
  goIt(
    "reports the names a helper in another file creates for every test of the package",
    async () => {
      const names = [
        "helpers/shared_test.go",
        "helpers/cases_test.go",
        "helpers/plain_test.go",
      ];
      const files = new Map<string, string>();
      const repo: Record<string, string> = { "go.mod": fixture("go.mod") };
      for (const name of names) {
        files.set(name, fixture(name));
        repo[name] = fixture(name);
      }
      const cwd = makeRepo(repo);
      const outcomes = await goSubtestNames({
        cwd,
        profile: goProfile(),
        files,
        timeoutMs: 120_000,
      });
      expect(outcomes.has("helpers/shared_test.go")).toBe(false);
      expect(outcomes.get("helpers/cases_test.go")).toEqual({
        ok: true,
        names: reportedNames(cwd, "helpers", ["TestAlpha", "TestBeta"]),
      });
      expect(outcomes.get("helpers/plain_test.go")).toEqual({
        ok: true,
        names: ["TestPlainLit", "TestPlainLit/lit"],
      });
    },
    180_000,
  );

  goIt(
    "reports the names a utility package helper creates for the importing test",
    async () => {
      const repo: Record<string, string> = {
        "go.mod": fixture("go.mod"),
        "utilpkg/testutil/testutil.go": fixture("utilpkg/testutil/testutil.go"),
        "utilpkg/table_test.go": fixture("utilpkg/table_test.go"),
      };
      const cwd = makeRepo(repo);
      const outcomes = await goSubtestNames({
        cwd,
        profile: goProfile(),
        files: new Map(Object.entries(repo)),
        timeoutMs: 120_000,
      });
      expect(outcomes.get("utilpkg/table_test.go")).toEqual({
        ok: true,
        names: ["TestUtil", "TestUtil/x", "TestUtil/y"],
      });
      expect(outcomes.has("utilpkg/testutil/testutil.go")).toBe(false);
    },
    180_000,
  );
});

describe("goSubtestNames for functions without subtests", () => {
  goIt(
    "a failed or skipped dynamic function without subtests is not obtained and a passing one is resolved",
    async () => {
      const names = [
        "early/early_test.go",
        "skipped/skipped_test.go",
        "empty/empty_test.go",
      ];
      const files = new Map<string, string>();
      const repo: Record<string, string> = { "go.mod": fixture("go.mod") };
      for (const name of names) {
        files.set(name, fixture(name));
        repo[name] = fixture(name);
      }
      const outcomes = await goSubtestNames({
        cwd: makeRepo(repo),
        profile: goProfile(),
        files,
        timeoutMs: 120_000,
      });
      const early = outcomes.get("early/early_test.go");
      const skipped = outcomes.get("skipped/skipped_test.go");
      expect(early?.ok).toBe(false);
      expect(early?.ok === false ? early.reason : "").toContain(
        "TestEarly reported no subtests",
      );
      expect(skipped?.ok).toBe(false);
      expect(skipped?.ok === false ? skipped.reason : "").toContain(
        "TestSkippedEarly reported no subtests",
      );
      expect(outcomes.get("empty/empty_test.go")).toEqual({
        ok: true,
        names: ["TestEmptyTable"],
      });
    },
    180_000,
  );
});
