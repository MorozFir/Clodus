// EN: Additional tests of the dynamic Go subtest detection and of the reported names (story
// EN: go-dynamic-subtest-names): composite names, calls that are not `t.Run`, `TestMain`, helpers and aborted runs.
// RU: Дополнительные тесты поиска динамических подтестов Go и отчитанных имен (история
// RU: go-dynamic-subtest-names): составные имена, вызовы не `t.Run`, `TestMain`, вспомогательные функции и прерванные запуски.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import { findDynamicRuns, goSubtestNames } from "./go-subtests.js";
import { makeProfile } from "./test-helpers.js";
import type { ProfileConfig } from "./types.js";

afterEach(cleanupTempDirs);

const FIXTURES = join(PACKAGE_ROOT, "testdata", "go-subtests");
const HAS_GO = spawnSync("go", ["version"], { encoding: "utf8" }).status === 0;
// EN: Tests that run `go` are skipped when the toolchain is not installed: there is nothing to run.
// RU: Тесты, запускающие `go`, пропускаются, если набор инструментов не установлен: запускать нечего.
const goIt = it.skipIf(!HAS_GO);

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

function goMod(): string {
  return readFileSync(join(FIXTURES, "go.mod"), "utf8");
}

const PANIC_SECOND = [
  "package gosub",
  "",
  'import "testing"',
  "",
  "func TestPanic(t *testing.T) {",
  '\tfor _, n := range []string{"a", "b", "c"} {',
  "\t\tt.Run(n, func(t *testing.T) {",
  '\t\t\tif n == "b" {',
  '\t\t\t\tpanic("boom")',
  "\t\t\t}",
  "\t\t})",
  "\t}",
  "}",
  "",
].join("\n");

const STUB_PANIC = [
  "package gosub",
  "",
  'import "testing"',
  "",
  'func Parse(string) int { panic("not implemented") }',
  "",
  "func TestParse(t *testing.T) {",
  '\tfor _, in := range []string{"x", "y", "z"} {',
  "\t\tt.Run(in, func(t *testing.T) { Parse(in) })",
  "\t}",
  "}",
  "",
].join("\n");

describe("findDynamicRuns with composite names", () => {
  it("a name built from a literal prefix and a variable is dynamic", () => {
    const content = [
      "package p",
      "func TestX(t *testing.T) {",
      "\tfor _, tc := range cases {",
      '\t\tt.Run("case "+tc.name, func(t *testing.T) {})',
      "\t}",
      "}",
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({
      functions: ["TestX"],
      calls: 1,
    });
  });

  it("a literal followed by a call or a format is dynamic and a lone literal is not", () => {
    const content = [
      "package p",
      "func TestA(t *testing.T) {",
      '\tt.Run("a-"+strconv.Itoa(i), func(t *testing.T) {})',
      "}",
      "func TestB(t *testing.T) {",
      '\tt.Run("lit", func(t *testing.T) {})',
      "\tt.Run(`raw`, func(t *testing.T) {})",
      "}",
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({
      functions: ["TestA"],
      calls: 1,
    });
  });
});

describe("findDynamicRuns ignores calls that are not t.Run", () => {
  it("a Run call without arguments inside a literal subtest is not dynamic", () => {
    const content = [
      "package p",
      'import ("os/exec"; "testing")',
      "func TestCLI(t *testing.T) {",
      '\tt.Run("help", func(t *testing.T) {',
      '\t\tcmd := exec.Command("go", "version")',
      "\t\tif err := cmd.Run(); err != nil { t.Fatal(err) }",
      "\t})",
      "}",
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({ functions: [], calls: 0 });
  });

  it("a Run call with a single argument is not dynamic", () => {
    const content = [
      "package p",
      "func TestServer(t *testing.T) {",
      '\tt.Run("serve", func(t *testing.T) {',
      "\t\tif err := srv.Run(ctx); err != nil { t.Fatal(err) }",
      "\t})",
      "}",
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({ functions: [], calls: 0 });
  });

  it("a Run call with a nested argument list counts its arguments by depth", () => {
    const content = [
      "package p",
      "func TestNest(t *testing.T) {",
      "\tsrv.Run(f(a, b))",
      "\tt.Run(name, func(t *testing.T) {})",
      "}",
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({
      functions: ["TestNest"],
      calls: 1,
    });
  });
});

describe("findDynamicRuns with TestMain and helpers", () => {
  it("TestMain is not a dynamic test function", () => {
    const content = [
      "package p",
      'import ("os"; "testing")',
      "func TestMain(m *testing.M) { os.Exit(m.Run()) }",
      'func TestLit(t *testing.T) { t.Run("a", func(t *testing.T) {}) }',
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({ functions: [], calls: 0 });
  });

  it("a file with TestMain and a table test lists only the table test", () => {
    const content = [
      "package p",
      'import ("os"; "testing")',
      "func TestMain(m *testing.M) { os.Exit(m.Run()) }",
      "func TestTable(t *testing.T) {",
      "\tfor _, tc := range cases { t.Run(tc.name, func(t *testing.T) {}) }",
      "}",
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({
      functions: ["TestTable"],
      calls: 1,
    });
  });

  it("a dynamic call in a helper lists every test function of the file", () => {
    const content = [
      "package p",
      "func runCases(t *testing.T, names []string) {",
      "\tfor _, n := range names { t.Run(n, func(t *testing.T) {}) }",
      "}",
      'func TestOne(t *testing.T) { runCases(t, []string{"a"}) }',
      'func TestTwo(t *testing.T) { runCases(t, []string{"b"}) }',
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({
      functions: ["TestOne", "TestTwo"],
      calls: 1,
    });
  });
});

describe("goSubtestNames with aborted runs", () => {
  goIt(
    "reports a run whose subtest panicked after the first case as not obtained",
    async () => {
      const cwd = makeRepo({
        "go.mod": goMod(),
        "panic_test.go": PANIC_SECOND,
      });
      const outcomes = await goSubtestNames({
        cwd,
        profile: goProfile(),
        files: new Map([["panic_test.go", PANIC_SECOND]]),
        timeoutMs: 120_000,
      });
      const outcome = outcomes.get("panic_test.go");
      expect(outcome?.ok).toBe(false);
      expect(!outcome?.ok && outcome?.reason.length).toBeGreaterThan(0);
    },
    180_000,
  );

  goIt(
    "reports a run whose first subtest panicked in a stub as not obtained",
    async () => {
      const cwd = makeRepo({ "go.mod": goMod(), "parse_test.go": STUB_PANIC });
      const outcomes = await goSubtestNames({
        cwd,
        profile: goProfile(),
        files: new Map([["parse_test.go", STUB_PANIC]]),
        timeoutMs: 120_000,
      });
      expect(outcomes.get("parse_test.go")?.ok).toBe(false);
    },
    180_000,
  );
});
