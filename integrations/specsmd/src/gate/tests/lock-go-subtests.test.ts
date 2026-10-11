// EN: Tests of the lock names of Go table-driven tests (story go-dynamic-subtest-names): names reported by
// EN: `go test -json`, the fallback to the static scan and files with literal names only.
// RU: Тесты имен в блокировке для табличных тестов Go (история go-dynamic-subtest-names): имена из
// RU: `go test -json`, возврат к статическому разбору и файлы только с литеральными именами.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import { findDynamicRuns } from "./go-subtests.js";
import { createLock } from "./lock.js";
import { scanTestFile } from "./test-scan.js";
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

function fixture(name: string): string {
  return readFileSync(join(FIXTURES, name), "utf8");
}

function goConfig(
  selected: readonly string[] | null = [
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

function goRepo(names: readonly string[]): string {
  const files: Record<string, string> = { "go.mod": fixture("go.mod") };
  for (const name of names) {
    files[name] = fixture(name);
  }
  return makeRepo(files);
}

async function lockOf(
  cwd: string,
  config: EffectiveConfig,
  warnings: string[],
  timeoutMs = 120_000,
): Promise<TestLock> {
  return createLock({
    cwd,
    bolt: "b1",
    config,
    redReport: RED,
    now: () => new Date("2026-10-11T10:00:00.000Z"),
    timeoutMs,
    onWarning: (message) => warnings.push(message),
  });
}

// EN: Names of an independent `go test -json` run of the repository root package for the given functions.
// RU: Имена независимого запуска `go test -json` корневого пакета для заданных функций.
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
    if (event.Action === "run" && event.Test !== undefined) {
      if (functions.includes(event.Test.split("/")[0] ?? "")) {
        names.add(event.Test);
      }
    }
  }
  return [...names].sort();
}

describe("createLock with a go profile", () => {
  goIt(
    "table-driven subtests are locked with the names of a go test -json run",
    async () => {
      const cwd = goRepo(["table_test.go"]);
      const warnings: string[] = [];
      const lock = await lockOf(cwd, goConfig(), warnings);
      const entry = lock.files["table_test.go"];
      const expected = reportedNames(cwd, ["TestTable", "TestPlain"]);
      expect(expected).toContain("TestTable/case_one");
      expect(entry?.tests).toEqual(expected);
      expect(entry?.tests).toContain("TestTable/case_three_with_spaces");
      expect(entry?.tests).toContain("TestPlain/lit_only");
      expect(entry?.names_source).toBe("runner");
      expect(entry?.unresolved_titles).toBe(0);
      expect(warnings.some((message) => message.includes(WARNING))).toBe(false);
    },
    180_000,
  );

  goIt(
    "a dynamic t.Run inside a literal t.Run is locked with the full path",
    async () => {
      const cwd = goRepo(["nested_test.go"]);
      const lock = await lockOf(cwd, goConfig(), []);
      const entry = lock.files["nested_test.go"];
      expect(entry?.tests).toEqual(reportedNames(cwd, ["TestNested"]));
      expect(entry?.tests).toContain("TestNested/lit/case_one");
      expect(entry?.tests).toContain("TestNested/lit/case_two");
      expect(entry?.names_source).toBe("runner");
      expect(entry?.unresolved_titles).toBe(0);
    },
    180_000,
  );

  goIt(
    "a package that does not build falls back to scan with the dynamic call count",
    async () => {
      const cwd = makeRepo({
        "go.mod": fixture("go.mod"),
        "broken/broken_test.go": fixture("broken/broken_test.go"),
      });
      const warnings: string[] = [];
      const lock = await lockOf(cwd, goConfig(), warnings);
      const entry = lock.files["broken/broken_test.go"];
      expect(entry?.names_source).toBe("scan");
      expect(entry?.unresolved_titles).toBe(
        findDynamicRuns(fixture("broken/broken_test.go")).calls,
      );
      expect(entry?.unresolved_titles).toBe(2);
      expect(entry?.tests).toEqual(
        scanTestFile(
          "broken/broken_test.go",
          fixture("broken/broken_test.go"),
          goConfig().profile_config,
        ).tests,
      );
      expect(
        warnings.some((message) =>
          message.startsWith(`broken/broken_test.go: ${WARNING}: `),
        ),
      ).toBe(true);
    },
    180_000,
  );

  it("a run that cannot start falls back to scan with a warning", async () => {
    const cwd = goRepo(["table_test.go"]);
    const warnings: string[] = [];
    const lock = await lockOf(
      cwd,
      goConfig(["aidlc-no-such-binary-xyz", "{regex}", "{packages}"]),
      warnings,
    );
    const entry = lock.files["table_test.go"];
    expect(entry?.names_source).toBe("scan");
    expect(entry?.unresolved_titles).toBe(1);
    expect(
      warnings.some((message) =>
        message.startsWith(`table_test.go: ${WARNING}: `),
      ),
    ).toBe(true);
  });

  it("a run that times out falls back to scan with a warning", async () => {
    const cwd = goRepo(["table_test.go"]);
    const warnings: string[] = [];
    const started = Date.now();
    const lock = await lockOf(
      cwd,
      goConfig([process.execPath, "-e", "setTimeout(() => {}, 30000)"]),
      warnings,
      300,
    );
    const entry = lock.files["table_test.go"];
    expect(Date.now() - started).toBeLessThan(5000);
    expect(entry?.names_source).toBe("scan");
    expect(entry?.unresolved_titles).toBe(1);
    expect(
      warnings.some(
        (message) =>
          message.startsWith(`table_test.go: ${WARNING}: `) &&
          /time/i.test(message),
      ),
    ).toBe(true);
  });

  it("test_selected null falls back to scan and names the command", async () => {
    const cwd = goRepo(["table_test.go"]);
    const warnings: string[] = [];
    const lock = await lockOf(cwd, goConfig(null), warnings);
    expect(lock.files["table_test.go"]?.names_source).toBe("scan");
    expect(lock.files["table_test.go"]?.unresolved_titles).toBe(1);
    expect(
      warnings.some(
        (message) =>
          message.includes(WARNING) &&
          message.includes("commands.test_selected"),
      ),
    ).toBe(true);
  });

  it("a file with literal t.Run names only keeps the static scan names", async () => {
    const content = fixture("literal_test.go");
    const cwd = goRepo(["literal_test.go"]);
    const warnings: string[] = [];
    // EN: A command that cannot start would produce a warning if a run were attempted for the file.
    // RU: Команда, которую нельзя запустить, дала бы предупреждение, если бы для файла был сделан запуск.
    const config = goConfig(["aidlc-no-such-binary-xyz", "{packages}"]);
    const lock = await lockOf(cwd, config, warnings);
    const entry = lock.files["literal_test.go"];
    expect(findDynamicRuns(content).functions).toEqual([]);
    expect(entry?.tests).toEqual(
      scanTestFile("literal_test.go", content, config.profile_config).tests,
    );
    expect(entry?.tests).toEqual([
      "TestLiteral",
      "TestLiteral/first_case",
      "TestLiteral/second_case",
    ]);
    expect(entry?.names_source).toBe("scan");
    expect(entry?.unresolved_titles).toBe(0);
    expect(warnings.some((message) => message.includes(WARNING))).toBe(false);
  });
});
