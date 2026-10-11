// EN: Round 1 repro tests of the lock names for a test file inside a Go utility package (story
// EN: go-subtest-owner-ranges).
// RU: Тесты-воспроизведения раунда 1 для имен в блокировке тестового файла внутри пакета утилит Go (история
// RU: go-subtest-owner-ranges).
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
const NO_BINARY = ["aidlc-no-such-binary-xyz", "{regex}", "{packages}"];
const FILES = ["selfpkg/testutil/testutil.go", "selfpkg/testutil/self_test.go"];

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

function goConfig(selected: readonly string[]): EffectiveConfig {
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

function goRepo(): string {
  const files: Record<string, string> = {
    "go.mod": readFileSync(join(FIXTURES, "go.mod"), "utf8"),
  };
  for (const name of FILES) {
    files[name] = readFileSync(join(FIXTURES, name), "utf8");
  }
  return makeRepo(files);
}

async function lockOf(cwd: string, config: EffectiveConfig): Promise<TestLock> {
  return createLock({
    cwd,
    bolt: "b1",
    config,
    redReport: RED,
    now: () => new Date("2026-10-11T10:00:00.000Z"),
    timeoutMs: 120_000,
    onWarning: () => undefined,
  });
}

describe("createLock for a test file inside a utility package", () => {
  goIt(
    "a test of the utility package itself is locked with the names of the run",
    async () => {
      const lock = await lockOf(
        goRepo(),
        goConfig(["go", "test", "-json", "-run", "{regex}", "{packages}"]),
      );
      const entry = lock.files["selfpkg/testutil/self_test.go"];
      expect(entry?.names_source).toBe("runner");
      expect(entry?.tests).toEqual(["TestSelf", "TestSelf/x", "TestSelf/y"]);
    },
    180_000,
  );

  it("a utility package test that cannot be run falls back to scan with the test counted", async () => {
    const lock = await lockOf(goRepo(), goConfig(NO_BINARY));
    const entry = lock.files["selfpkg/testutil/self_test.go"];
    expect(entry?.names_source).toBe("scan");
    expect(entry?.unresolved_titles).toBeGreaterThanOrEqual(1);
  });
});
