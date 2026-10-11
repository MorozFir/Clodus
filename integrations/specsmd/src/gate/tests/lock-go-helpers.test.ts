// EN: Tests of the lock names of Go table-driven tests whose dynamic `t.Run` lives in a helper, in a test utility
// EN: package or in a benchmark (story go-subtest-owner-ranges).
// RU: Тесты имен в блокировке для табличных тестов Go, у которых динамический `t.Run` находится во вспомогательной
// RU: функции, в пакете тестовых утилит или в бенчмарке (история go-subtest-owner-ranges).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import { createLock, LockRefusedError } from "./lock.js";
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
const NO_BINARY = ["aidlc-no-such-binary-xyz", "{regex}", "{packages}"];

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
      test_globs: ["**/*_test.go", "**/testutil/**"],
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
  extra: {
    previous?: TestLock;
    amendment?: {
      conflict: string;
      approved_by: string;
      files: readonly string[];
    };
    timeoutMs?: number;
  } = {},
): Promise<TestLock> {
  return createLock({
    cwd,
    bolt: "b1",
    config,
    redReport: RED,
    now: () => new Date("2026-10-11T10:00:00.000Z"),
    timeoutMs: extra.timeoutMs ?? 120_000,
    onWarning: (message) => warnings.push(message),
    ...(extra.previous === undefined ? {} : { previous: extra.previous }),
    ...(extra.amendment === undefined ? {} : { amendment: extra.amendment }),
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
    if (event.Action === "run" && event.Test !== undefined) {
      if (functions.includes(event.Test.split("/")[0] ?? "")) {
        names.add(event.Test);
      }
    }
  }
  return [...names].sort();
}

const HELPER_FILES = [
  "helpers/shared_test.go",
  "helpers/cases_test.go",
  "helpers/plain_test.go",
];

describe("createLock with a dynamic t.Run in a helper of another file", () => {
  goIt(
    "a table helper in another test file gives the names of the run",
    async () => {
      const cwd = goRepo(HELPER_FILES);
      const warnings: string[] = [];
      const lock = await lockOf(cwd, goConfig(), warnings);
      const entry = lock.files["helpers/cases_test.go"];
      const expected = reportedNames(cwd, "helpers", ["TestAlpha", "TestBeta"]);
      expect(expected).toContain("TestAlpha/one");
      expect(entry?.names_source).toBe("runner");
      expect(entry?.tests).toEqual(expected);
      expect(entry?.unresolved_titles).toBe(0);
      expect(warnings.some((message) => message.includes(WARNING))).toBe(false);
    },
    180_000,
  );

  goIt(
    "a helper called from two test functions locks the names of both",
    async () => {
      const cwd = goRepo(HELPER_FILES);
      const lock = await lockOf(cwd, goConfig(), []);
      const entry = lock.files["helpers/cases_test.go"];
      expect(entry?.tests).toContain("TestAlpha/one");
      expect(entry?.tests).toContain("TestAlpha/two");
      expect(entry?.tests).toContain("TestBeta/three");
      expect(entry?.names_source).toBe("runner");
    },
    180_000,
  );

  goIt(
    "a literal test file of the package of a helper is locked with the names of the run",
    async () => {
      const cwd = goRepo(HELPER_FILES);
      const lock = await lockOf(cwd, goConfig(), []);
      const entry = lock.files["helpers/plain_test.go"];
      expect(entry?.names_source).toBe("runner");
      expect(entry?.tests).toEqual(["TestPlainLit", "TestPlainLit/lit"]);
      expect(entry?.unresolved_titles).toBe(0);
    },
    180_000,
  );

  it("a package of helpers that cannot be run falls back to scan with the widened tests counted", async () => {
    const cwd = goRepo(HELPER_FILES);
    const warnings: string[] = [];
    const lock = await lockOf(cwd, goConfig(NO_BINARY), warnings);
    const cases = lock.files["helpers/cases_test.go"];
    expect(cases?.names_source).toBe("scan");
    expect(cases?.unresolved_titles).toBe(2);
    expect(cases?.tests).toEqual(
      scanTestFile(
        "helpers/cases_test.go",
        fixture("helpers/cases_test.go"),
        goConfig().profile_config,
      ).tests,
    );
    expect(lock.files["helpers/plain_test.go"]?.names_source).toBe("scan");
    expect(lock.files["helpers/plain_test.go"]?.unresolved_titles).toBe(1);
    expect(
      warnings.some((message) =>
        message.startsWith(`helpers/cases_test.go: ${WARNING}: `),
      ),
    ).toBe(true);
  });
});

describe("createLock with a dynamic t.Run in a test utility package", () => {
  goIt(
    "a helper in a testutil package gives the names of the run",
    async () => {
      const cwd = goRepo([
        "utilpkg/testutil/testutil.go",
        "utilpkg/table_test.go",
      ]);
      const warnings: string[] = [];
      const lock = await lockOf(cwd, goConfig(), warnings);
      const entry = lock.files["utilpkg/table_test.go"];
      const expected = reportedNames(cwd, "utilpkg", ["TestUtil"]);
      expect(expected).toEqual(["TestUtil", "TestUtil/x", "TestUtil/y"]);
      expect(entry?.names_source).toBe("runner");
      expect(entry?.tests).toEqual(expected);
      expect(entry?.unresolved_titles).toBe(0);
      expect(warnings.some((message) => message.includes(WARNING))).toBe(false);
    },
    180_000,
  );

  it("a testutil package that cannot be run falls back to scan with the importing test counted", async () => {
    const cwd = goRepo([
      "utilpkg/testutil/testutil.go",
      "utilpkg/table_test.go",
    ]);
    const warnings: string[] = [];
    const lock = await lockOf(cwd, goConfig(NO_BINARY), warnings);
    const entry = lock.files["utilpkg/table_test.go"];
    expect(entry?.names_source).toBe("scan");
    expect(entry?.unresolved_titles).toBeGreaterThanOrEqual(1);
    expect(
      warnings.some((message) =>
        message.startsWith(`utilpkg/table_test.go: ${WARNING}: `),
      ),
    ).toBe(true);
  });
});

describe("createLock with a dynamic run in a benchmark", () => {
  it("literal tests next to a dynamic benchmark run keep the scan names and make no run", async () => {
    const cwd = goRepo(["bench/bench_test.go"]);
    const marker = join(cwd, "run-marker.txt");
    const warnings: string[] = [];
    // EN: A command that records its start shows whether a run was attempted for the file.
    // RU: Команда, записывающая свой запуск, показывает, делался ли запуск для файла.
    const config = goConfig([
      process.execPath,
      "-e",
      `require("node:fs").appendFileSync(${JSON.stringify(marker)}, "x")`,
    ]);
    const lock = await lockOf(cwd, config, warnings);
    const entry = lock.files["bench/bench_test.go"];
    expect(existsSync(marker)).toBe(false);
    expect(warnings.some((message) => message.includes(WARNING))).toBe(false);
    expect(entry?.names_source).toBe("scan");
    expect(entry?.unresolved_titles).toBe(0);
    expect(entry?.tests).toEqual(["TestLit", "TestLit/one", "TestLit/two"]);
  });
});

describe("createLock with a dynamic test that fails before its loop", () => {
  goIt(
    "falls back to scan with unresolved titles and a warning",
    async () => {
      const cwd = goRepo(["early/early_test.go"]);
      const warnings: string[] = [];
      const lock = await lockOf(cwd, goConfig(), warnings);
      const entry = lock.files["early/early_test.go"];
      expect(entry?.names_source).toBe("scan");
      expect(entry?.unresolved_titles).toBe(1);
      expect(entry?.tests).toEqual(["TestEarly"]);
      expect(
        warnings.some(
          (message) =>
            message.startsWith(`early/early_test.go: ${WARNING}: `) &&
            message.includes("TestEarly"),
        ),
      ).toBe(true);
    },
    180_000,
  );
});

describe("createLock additive check for Go files", () => {
  const CHANGE =
    '\nfunc TestGamma(t *testing.T) {\n\tt.Run("g", func(t *testing.T) {})\n}\n';

  goIt(
    "a changed Go file that moves from runner to scan is refused",
    async () => {
      const cwd = goRepo(HELPER_FILES);
      const first = await lockOf(cwd, goConfig(), []);
      expect(first.files["helpers/cases_test.go"]?.names_source).toBe("runner");
      writeFileSync(
        join(cwd, "helpers/cases_test.go"),
        fixture("helpers/cases_test.go") + CHANGE,
      );
      const error = await lockOf(cwd, goConfig(NO_BINARY), [], {
        previous: first,
      }).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(LockRefusedError);
      expect((error as LockRefusedError).violations).toContainEqual(
        expect.stringMatching(/^helpers\/cases_test\.go: .*runner to scan/),
      );
    },
    180_000,
  );

  goIt(
    "the same transition is accepted with an amendment covering the file",
    async () => {
      const cwd = goRepo(HELPER_FILES);
      const first = await lockOf(cwd, goConfig(), []);
      expect(first.files["helpers/cases_test.go"]?.names_source).toBe("runner");
      writeFileSync(
        join(cwd, "helpers/cases_test.go"),
        fixture("helpers/cases_test.go") + CHANGE,
      );
      const second = await lockOf(cwd, goConfig(NO_BINARY), [], {
        previous: first,
        amendment: {
          conflict: "c-0123456789ab",
          approved_by: "Egor Morozov",
          files: ["helpers/cases_test.go"],
        },
      });
      expect(second.epoch).toBe(2);
      expect(second.files["helpers/cases_test.go"]?.names_source).toBe("scan");
      expect(second.amendments.at(-1)?.source_transitions).toContainEqual({
        file: "helpers/cases_test.go",
        from: "runner",
        to: "scan",
      });
    },
    180_000,
  );

  goIt(
    "an unchanged Go file moving from runner to scan is not refused",
    async () => {
      const cwd = goRepo(HELPER_FILES);
      const first = await lockOf(cwd, goConfig(), []);
      expect(first.files["helpers/cases_test.go"]?.names_source).toBe("runner");
      const warnings: string[] = [];
      const second = await lockOf(cwd, goConfig(NO_BINARY), warnings, {
        previous: first,
      });
      expect(second.epoch).toBe(2);
      expect(second.files["helpers/cases_test.go"]?.names_source).toBe("scan");
      expect(second.files["helpers/cases_test.go"]?.sha256).toBe(
        first.files["helpers/cases_test.go"]?.sha256,
      );
      expect(
        warnings.some(
          (message) =>
            message.includes("helpers/cases_test.go") &&
            /runner/.test(message) &&
            /scan/.test(message),
        ),
      ).toBe(true);
    },
    180_000,
  );
});
