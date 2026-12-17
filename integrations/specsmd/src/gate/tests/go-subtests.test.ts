// EN: Tests of the dynamic Go subtest names (story go-dynamic-subtest-names): the static detector of dynamic `t.Run`
// EN: calls and the names reported by `go test -json`.
// RU: Тесты имен динамических подтестов Go (история go-dynamic-subtest-names): статический поиск динамических
// RU: вызовов `t.Run` и имена из `go test -json`.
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
import { findDynamicRuns, goSubtestNames } from "./go-subtests.js";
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

function goProfile(
  selected: readonly string[] | null = [
    "go",
    "test",
    "-json",
    "-run",
    "{regex}",
    "{packages}",
  ],
): ProfileConfig {
  const base = makeProfile();
  return makeProfile({
    report_format: "go-test-json",
    test_globs: ["**/*_test.go"],
    commands: { ...base.commands, test_selected: selected },
  });
}

function goRepo(names: readonly string[]): string {
  const files: Record<string, string> = { "go.mod": fixture("go.mod") };
  for (const name of names) {
    files[name] = fixture(name);
  }
  return makeRepo(files);
}

// EN: Names of an independent `go test -json` run of the repository root package, restricted to given functions.
// RU: Имена независимого запуска `go test -json` корневого пакета, ограниченные заданными функциями.
function reportedNames(cwd: string, functions: readonly string[]): string[] {
  const run = spawnSync("go", ["test", "-json", "."], {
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
    const top = event.Test.split("/")[0] ?? "";
    if (functions.includes(top)) {
      names.add(event.Test);
    }
  }
  return [...names].sort();
}

describe("findDynamicRuns", () => {
  it("counts dynamic calls and lists their functions", () => {
    const content = [
      "package p",
      "func TestA(t *testing.T) {",
      "\tfor _, tc := range cases {",
      "\t\tt.Run(tc.name, func(t *testing.T) {})",
      '\t\tt.Run(fmt.Sprintf("n%d", tc.n), func(t *testing.T) {})',
      "\t}",
      "}",
      "func TestB(t *testing.T) {",
      '\tt.Run("lit", func(t *testing.T) {})',
      "}",
      "func TestC(t *testing.T) {",
      "\tt.Run(name, func(t *testing.T) {})",
      "}",
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({
      functions: ["TestA", "TestC"],
      calls: 3,
    });
  });

  it("ignores comments, strings and literal names in both quote styles", () => {
    const content = [
      "package p",
      "func TestA(t *testing.T) {",
      "\t// t.Run(commented, nil)",
      '\ts := "t.Run(inString, nil)"',
      "\traw := `t.Run(inRaw, nil)`",
      "\t/* t.Run(inBlock, nil) */",
      '\tt.Run("lit", func(t *testing.T) {})',
      "\tt.Run(`raw lit`, func(t *testing.T) {})",
      "\t_, _ = s, raw",
      "}",
    ].join("\n");
    expect(findDynamicRuns(content)).toEqual({ functions: [], calls: 0 });
  });

  it("counts a dynamic call nested in a literal call under its top-level function", () => {
    expect(findDynamicRuns(fixture("nested_test.go"))).toEqual({
      functions: ["TestNested"],
      calls: 1,
    });
  });

  it("reports the functions of the table fixture and none for the plain one", () => {
    expect(findDynamicRuns(fixture("table_test.go"))).toEqual({
      functions: ["TestTable"],
      calls: 1,
    });
  });

  it("literal-only content has no dynamic runs", () => {
    expect(findDynamicRuns(fixture("literal_test.go"))).toEqual({
      functions: [],
      calls: 0,
    });
  });

  it("counts the dynamic calls of the non-building fixture", () => {
    expect(findDynamicRuns(fixture("broken/broken_test.go"))).toEqual({
      functions: ["TestBroken"],
      calls: 2,
    });
  });

  it("sorts function names and counts them once", () => {
    const body = (name: string): string =>
      `func ${name}(t *testing.T) {\n\tt.Run(a, nil)\n\tt.Run(b, nil)\n}\n`;
    expect(
      findDynamicRuns(`package p\n${body("TestZ")}${body("TestM")}`),
    ).toEqual({ functions: ["TestM", "TestZ"], calls: 4 });
  });
});

describe("findDynamicRuns properties", () => {
  it("returns calls equal to the dynamic count and lists the function exactly when it is positive", () => {
    const example = findDynamicRuns(
      'package p\nfunc TestX(t *testing.T) {\n\tt.Run(a, nil)\n\tt.Run("b", nil)\n}\n',
    );
    expect(example).toEqual({ functions: ["TestX"], calls: 1 });

    fc.assert(
      fc.property(
        fc.nat({ max: 6 }),
        fc.nat({ max: 6 }),
        fc.stringMatching(/^[a-z]{1,6}$/),
        (dynamic, literal, ident) => {
          const lines = [
            ...Array.from(
              { length: dynamic },
              (_unused, i) =>
                `\tt.Run(${ident}${String(i)}, func(t *testing.T) {})`,
            ),
            ...Array.from(
              { length: literal },
              (_unused, i) =>
                `\tt.Run("lit${String(i)}", func(t *testing.T) {})`,
            ),
          ];
          const content = `package p\nfunc TestProp(t *testing.T) {\n${lines.join("\n")}\n}\n`;
          const found = findDynamicRuns(content);
          expect(found.calls).toBe(dynamic);
          expect(found.functions).toEqual(dynamic > 0 ? ["TestProp"] : []);
        },
      ),
      { numRuns: 30 },
    );
  });
});

describe("goSubtestNames", () => {
  goIt(
    "returns the reported names of the dynamic functions",
    async () => {
      const cwd = goRepo(["table_test.go", "nested_test.go"]);
      const files = new Map([
        ["table_test.go", fixture("table_test.go")],
        ["nested_test.go", fixture("nested_test.go")],
      ]);
      const outcomes = await goSubtestNames({
        cwd,
        profile: goProfile(),
        files,
        timeoutMs: 120_000,
      });
      const table = outcomes.get("table_test.go");
      const nested = outcomes.get("nested_test.go");
      expect(table).toEqual({
        ok: true,
        names: reportedNames(cwd, ["TestTable"]),
      });
      expect(nested).toEqual({
        ok: true,
        names: reportedNames(cwd, ["TestNested"]),
      });
      expect(table?.ok && table.names).toContain("TestTable/case_one");
      expect(table?.ok && table.names).toContain(
        "TestTable/case_three_with_spaces",
      );
      expect(nested?.ok && nested.names).toContain("TestNested/lit/case_two");
    },
    180_000,
  );

  goIt(
    "omits files without dynamic runs",
    async () => {
      const cwd = goRepo(["table_test.go", "literal_test.go"]);
      const outcomes = await goSubtestNames({
        cwd,
        profile: goProfile(),
        files: new Map([
          ["table_test.go", fixture("table_test.go")],
          ["literal_test.go", fixture("literal_test.go")],
        ]),
        timeoutMs: 120_000,
      });
      expect([...outcomes.keys()]).toEqual(["table_test.go"]);
    },
    180_000,
  );

  goIt(
    "reports a package that does not build as not obtained",
    async () => {
      const cwd = makeRepo({
        "go.mod": fixture("go.mod"),
        "broken/broken_test.go": fixture("broken/broken_test.go"),
      });
      const outcomes = await goSubtestNames({
        cwd,
        profile: goProfile(),
        files: new Map([
          ["broken/broken_test.go", fixture("broken/broken_test.go")],
        ]),
        timeoutMs: 120_000,
      });
      const outcome = outcomes.get("broken/broken_test.go");
      expect(outcome?.ok).toBe(false);
      expect(!outcome?.ok && outcome?.reason.length).toBeGreaterThan(0);
    },
    180_000,
  );

  it("names commands.test_selected when it is null", async () => {
    const cwd = makeRepo({ "table_test.go": fixture("table_test.go") });
    const outcomes = await goSubtestNames({
      cwd,
      profile: goProfile(null),
      files: new Map([["table_test.go", fixture("table_test.go")]]),
    });
    const outcome = outcomes.get("table_test.go");
    expect(outcome?.ok).toBe(false);
    expect(!outcome?.ok && outcome?.reason).toContain("commands.test_selected");
  });

  it("reports a command that cannot start without throwing", async () => {
    const cwd = makeRepo({ "table_test.go": fixture("table_test.go") });
    const outcomes = await goSubtestNames({
      cwd,
      profile: goProfile(["aidlc-no-such-binary-xyz", "{regex}", "{packages}"]),
      files: new Map([["table_test.go", fixture("table_test.go")]]),
    });
    expect(outcomes.get("table_test.go")?.ok).toBe(false);
  });

  it("stops a command that exceeds the timeout and reports it", async () => {
    const cwd = makeRepo({ "table_test.go": fixture("table_test.go") });
    const started = Date.now();
    const outcomes = await goSubtestNames({
      cwd,
      profile: goProfile([
        process.execPath,
        "-e",
        "setTimeout(() => {}, 30000)",
      ]),
      files: new Map([["table_test.go", fixture("table_test.go")]]),
      timeoutMs: 300,
    });
    const outcome = outcomes.get("table_test.go");
    expect(outcome?.ok).toBe(false);
    expect(!outcome?.ok && outcome?.reason).toMatch(/time/i);
    expect(Date.now() - started).toBeLessThan(5000);
  });
});
