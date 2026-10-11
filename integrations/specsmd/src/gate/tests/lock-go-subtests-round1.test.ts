// EN: Additional tests of the lock names of Go tests (story go-dynamic-subtest-names): composite names, calls that
// EN: are not `t.Run`, `TestMain`, helpers and runs that panic.
// RU: Дополнительные тесты имен Go-тестов в блокировке (история go-dynamic-subtest-names): составные имена, вызовы не
// RU: `t.Run`, `TestMain`, вспомогательные функции и запуски с паникой.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import { createLock } from "./lock.js";
import { makeEffective, makeProfile } from "./test-helpers.js";
import type { EffectiveConfig, GateReport, TestLock } from "./types.js";

afterEach(cleanupTempDirs);

const FIXTURES = join(PACKAGE_ROOT, "testdata", "go-subtests");
const HAS_GO = spawnSync("go", ["version"], { encoding: "utf8" }).status === 0;
// EN: Tests that run `go` are skipped when the toolchain is not installed: there is nothing to run.
// RU: Тесты, запускающие `go`, пропускаются, если набор инструментов не установлен: запускать нечего.
const goIt = it.skipIf(!HAS_GO);
const WARNING = "Go subtest names come from the static scan";

const RED: GateReport = {
  schema: "aidlc-gate-report/v1",
  gate: "red",
  bolt: "b1",
  round: 0,
  attempt: 1,
  created: "2026-10-11T09:00:00Z",
  ok: true,
  exit_code: 0,
  profile: "go",
  steps: [],
  reviewed_tree: null,
};

function goConfig(
  selected: readonly string[] = [
    "go",
    "test",
    "-json",
    "-run",
    "{regex}",
    "{packages}",
  ],
): EffectiveConfig {
  const base = makeProfile();
  return makeEffective({
    profile: "go",
    profile_config: makeProfile({
      report_format: "go-test-json",
      test_globs: ["**/*_test.go"],
      assertion_patterns: ["t.Fatal", "t.Error"],
      skip_patterns: ["t.Skip"],
      commands: { ...base.commands, test_selected: selected },
    }),
  });
}

function repoWith(name: string, content: string): string {
  return makeRepo({
    "go.mod": readFileSync(join(FIXTURES, "go.mod"), "utf8"),
    [name]: content,
  });
}

async function lockOf(
  cwd: string,
  config: EffectiveConfig,
  warnings: string[],
): Promise<TestLock> {
  return createLock({
    cwd,
    bolt: "b1",
    config,
    redReport: RED,
    now: () => new Date("2026-10-11T10:00:00.000Z"),
    timeoutMs: 120_000,
    onWarning: (message) => warnings.push(message),
  });
}

const NO_BINARY = ["aidlc-no-such-binary-xyz", "{regex}", "{packages}"];

const PREFIXED = [
  "package gosub",
  "",
  'import "testing"',
  "",
  "func TestPrefixed(t *testing.T) {",
  '\tfor _, name := range []string{"one", "two"} {',
  '\t\tt.Run("case "+name, func(t *testing.T) {})',
  "\t}",
  "}",
  "",
].join("\n");

const HELPER = [
  "package gosub",
  "",
  'import "testing"',
  "",
  "func runCases(t *testing.T, names []string) {",
  "\tfor _, n := range names {",
  "\t\tt.Run(n, func(t *testing.T) {})",
  "\t}",
  "}",
  "",
  'func TestHelper(t *testing.T) { runCases(t, []string{"case one", "case two"}) }',
  "",
].join("\n");

const WITH_MAIN = [
  "package gosub",
  "",
  'import (\n\t"os"\n\t"testing"\n)',
  "",
  "func TestMain(m *testing.M) { os.Exit(m.Run()) }",
  "",
  "func TestTable(t *testing.T) {",
  '\tfor _, name := range []string{"case one", "case two"} {',
  "\t\tt.Run(name, func(t *testing.T) {})",
  "\t}",
  "}",
  "",
].join("\n");

const MAIN_ONLY = [
  "package gosub",
  "",
  'import (\n\t"os"\n\t"testing"\n)',
  "",
  "func TestMain(m *testing.M) { os.Exit(m.Run()) }",
  "",
  'func TestLit(t *testing.T) { t.Run("only", func(t *testing.T) {}) }',
  "",
].join("\n");

const EXEC_RUN = [
  "package gosub",
  "",
  'import (\n\t"os/exec"\n\t"testing"\n)',
  "",
  "func TestCLI(t *testing.T) {",
  '\tt.Run("help", func(t *testing.T) {',
  '\t\tcmd := exec.Command("go", "version")',
  "\t\tif err := cmd.Run(); err != nil {",
  "\t\t\tt.Fatal(err)",
  "\t\t}",
  "\t})",
  "}",
  "",
].join("\n");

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

describe("createLock with composite Go subtest names", () => {
  goIt(
    "a name built from a literal prefix is locked with the names of the run",
    async () => {
      const cwd = repoWith("prefixed_test.go", PREFIXED);
      const warnings: string[] = [];
      const entry = (await lockOf(cwd, goConfig(), warnings)).files[
        "prefixed_test.go"
      ];
      expect(entry?.tests).toEqual([
        "TestPrefixed",
        "TestPrefixed/case_one",
        "TestPrefixed/case_two",
      ]);
      expect(entry?.names_source).toBe("runner");
      expect(entry?.unresolved_titles).toBe(0);
      expect(
        warnings.filter((message) =>
          message.includes("Go subtest names come from the static scan"),
        ),
      ).toEqual([]);
    },
    180_000,
  );

  it("a name built from a literal prefix counts as unresolved when the run cannot start", async () => {
    const cwd = repoWith("prefixed_test.go", PREFIXED);
    const warnings: string[] = [];
    const entry = (await lockOf(cwd, goConfig(NO_BINARY), warnings)).files[
      "prefixed_test.go"
    ];
    expect(entry?.names_source).toBe("scan");
    expect(entry?.unresolved_titles).toBe(1);
    expect(
      warnings.some((message) =>
        message.startsWith(`prefixed_test.go: ${WARNING}: `),
      ),
    ).toBe(true);
  });
});

describe("createLock with calls that are not t.Run", () => {
  it("a Run call without arguments in a literal subtest does not start a run", async () => {
    const cwd = repoWith("cli_test.go", EXEC_RUN);
    const warnings: string[] = [];
    // EN: A command that cannot start would produce a warning if a run were attempted for the file.
    // RU: Команда, которую нельзя запустить, дала бы предупреждение, если бы для файла был сделан запуск.
    const entry = (await lockOf(cwd, goConfig(NO_BINARY), warnings)).files[
      "cli_test.go"
    ];
    expect(entry?.tests).toEqual(["TestCLI", "TestCLI/help"]);
    expect(entry?.names_source).toBe("scan");
    expect(entry?.unresolved_titles).toBe(0);
    expect(
      warnings.filter((message) =>
        message.includes("Go subtest names come from the static scan"),
      ),
    ).toEqual([]);
  });
});

describe("createLock with TestMain", () => {
  it("a file with TestMain only does not start a run", async () => {
    const cwd = repoWith("main_test.go", MAIN_ONLY);
    const warnings: string[] = [];
    const entry = (await lockOf(cwd, goConfig(NO_BINARY), warnings)).files[
      "main_test.go"
    ];
    expect(entry?.names_source).toBe("scan");
    expect(entry?.unresolved_titles).toBe(0);
    expect(
      warnings.filter((message) =>
        message.includes("Go subtest names come from the static scan"),
      ),
    ).toEqual([]);
  });

  goIt(
    "a table test sharing a file with TestMain is locked with the names of the run",
    async () => {
      const cwd = repoWith("table_test.go", WITH_MAIN);
      const warnings: string[] = [];
      const entry = (await lockOf(cwd, goConfig(), warnings)).files[
        "table_test.go"
      ];
      expect(entry?.names_source).toBe("runner");
      expect(entry?.unresolved_titles).toBe(0);
      expect(entry?.tests).toContain("TestTable/case_one");
      expect(entry?.tests).toContain("TestTable/case_two");
      expect(
        warnings.filter((message) =>
          message.includes("Go subtest names come from the static scan"),
        ),
      ).toEqual([]);
    },
    180_000,
  );
});

describe("createLock with a dynamic t.Run in a helper", () => {
  goIt(
    "a helper called from a test function is locked with the names of the run",
    async () => {
      const cwd = repoWith("helper_test.go", HELPER);
      const warnings: string[] = [];
      const entry = (await lockOf(cwd, goConfig(), warnings)).files[
        "helper_test.go"
      ];
      expect(entry?.tests).toEqual([
        "TestHelper",
        "TestHelper/case_one",
        "TestHelper/case_two",
      ]);
      expect(entry?.names_source).toBe("runner");
      expect(entry?.unresolved_titles).toBe(0);
      expect(
        warnings.filter((message) =>
          message.includes("Go subtest names come from the static scan"),
        ),
      ).toEqual([]);
    },
    180_000,
  );
});

describe("createLock with a run that panics", () => {
  goIt(
    "a table test whose second case panics falls back to scan with the call count",
    async () => {
      const cwd = repoWith("panic_test.go", PANIC_SECOND);
      const warnings: string[] = [];
      const entry = (await lockOf(cwd, goConfig(), warnings)).files[
        "panic_test.go"
      ];
      expect(entry?.names_source).toBe("scan");
      expect(entry?.unresolved_titles).toBe(1);
      expect(
        warnings.some((message) =>
          message.startsWith(`panic_test.go: ${WARNING}: `),
        ),
      ).toBe(true);
    },
    180_000,
  );

  goIt(
    "a table test whose stub panics in the first case falls back to scan with the call count",
    async () => {
      const cwd = repoWith("parse_test.go", STUB_PANIC);
      const warnings: string[] = [];
      const entry = (await lockOf(cwd, goConfig(), warnings)).files[
        "parse_test.go"
      ];
      expect(entry?.names_source).toBe("scan");
      expect(entry?.unresolved_titles).toBe(1);
      expect(
        warnings.some((message) =>
          message.startsWith(`parse_test.go: ${WARNING}: `),
        ),
      ).toBe(true);
    },
    180_000,
  );
});
