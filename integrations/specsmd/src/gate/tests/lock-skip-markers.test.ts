// EN: Tests of conditional skip markers in the additive check of the lock (findings f-5126f70f5e5e, f-68d382be2b5a).
// EN: The skip patterns come from the default resolution of the config module, not from a fixed test profile.
// RU: Тесты условных маркеров пропуска в аддитивной проверке блокировки (замечания f-5126f70f5e5e, f-68d382be2b5a).
// RU: Шаблоны пропуска берутся из разрешения значений по умолчанию модуля конфигурации, а не из фиксированного профиля.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sha256Hex } from "../../shared/hash.js";
import {
  cleanupTempDirs,
  makeRepo,
  makeTempDir,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import { parseVerificationConfig, resolveEffectiveConfig } from "./config.js";
import { createLock, LockRefusedError } from "./lock.js";
import { makeEffective, makeProfile } from "./test-helpers.js";
import type {
  EffectiveConfig,
  GateReport,
  LockedFile,
  NamesSource,
  TestLock,
} from "./types.js";

afterEach(cleanupTempDirs);

const NOW = (): Date => new Date("2026-10-11T10:00:00.000Z");
const FAKE_LIST = join(
  PACKAGE_ROOT,
  "testdata",
  "lock-test-names",
  "fake-list.mjs",
);
const TEST_GLOBS = ["**/*.test.ts", "testdata/**", "**/test-helpers.ts"];
const EARLIER = "// earlier epoch\n";
const RED: GateReport = {
  schema: "aidlc-gate-report/v1",
  gate: "red",
  bolt: "b1",
  round: 0,
  attempt: 1,
  created: "2026-10-11T09:00:00Z",
  ok: true,
  exit_code: 0,
  profile: "ts",
  steps: [],
  reviewed_tree: null,
};

function profileYaml(extra: string): string {
  return `schema: aidlc-verification/v1
default_profile: p
profiles:
  p:
    detect: [package.json]
    production_globs: ["src/**/*.ts"]
    test_globs: ["**/*.test.ts"]
    commands:
      test: [node, "--test"]
    report_format: vitest-json
    coverage_format: lcov
    sentinel: NotImplementedError
${extra}`;
}

// EN: Skip patterns of a profile without `skip_patterns`, resolved by the config module.
// RU: Шаблоны пропуска профиля без `skip_patterns`, разрешенные модулем конфигурации.
function defaultSkipPatterns(): readonly string[] {
  const effective = resolveEffectiveConfig(
    parseVerificationConfig(profileYaml("")),
    { cwd: makeTempDir("aidlc-skip-cwd-"), requireSelection: false },
  );
  return effective.profile_config.skip_patterns;
}

function config(list: readonly string[]): EffectiveConfig {
  const base = makeProfile();
  return makeEffective({
    profile_config: makeProfile({
      test_globs: TEST_GLOBS,
      commands: { ...base.commands, list },
      skip_patterns: [...defaultSkipPatterns()],
    }),
  });
}

function listCommand(cwd: string, names: readonly string[]): readonly string[] {
  const aux = makeTempDir("aidlc-skip-markers-");
  const source = join(aux, "list.json");
  writeFileSync(
    source,
    JSON.stringify(
      names.map((name) => ({ name, file: join(cwd, "a.test.ts") })),
    ),
  );
  return [
    process.execPath,
    FAKE_LIST,
    "{out}",
    "ok",
    join(aux, "calls.log"),
    source,
  ];
}

interface Before {
  readonly tests: readonly string[];
  readonly skip_markers: number;
  readonly names_source?: NamesSource;
}

function previousWith(before: Before): TestLock {
  const file: LockedFile = {
    sha256: sha256Hex(Buffer.from(EARLIER)),
    tests: before.tests,
    assertions: 0,
    skip_markers: before.skip_markers,
    names_source: before.names_source ?? "runner",
    unresolved_titles: 0,
  };
  return {
    schema: "aidlc-test-lock/v1",
    bolt: "b1",
    epoch: 1,
    created: "2026-10-11T09:00:00.000Z",
    test_globs: TEST_GLOBS,
    files: { "a.test.ts": file },
    amendments: [],
  };
}

interface Outcome {
  readonly violations: readonly string[];
  readonly lock: TestLock | null;
}

// EN: Extends the lock of a.test.ts when the runner lists `listed`; returns the violations or the new lock.
// RU: Расширяет блокировку a.test.ts, когда средство запуска перечисляет `listed`; возвращает нарушения или новую блокировку.
async function extend(
  content: string,
  before: Before,
  listed: readonly string[],
): Promise<Outcome> {
  const cwd = makeRepo({ "a.test.ts": content });
  try {
    const lock = await createLock({
      cwd,
      bolt: "b1",
      config: config(listCommand(cwd, listed)),
      redReport: RED,
      previous: previousWith(before),
      now: NOW,
      timeoutMs: 15_000,
    });
    return { violations: [], lock };
  } catch (error) {
    if (error instanceof LockRefusedError) {
      return { violations: error.violations, lock: null };
    }
    throw error;
  }
}

const PLAIN = { tests: ["x"], skip_markers: 0 } as const;

describe("lock skip markers", () => {
  it("the default skip patterns include skipIf and runIf and an explicit skip_patterns list replaces them", () => {
    const defaults = defaultSkipPatterns();
    expect(defaults).toEqual([
      "t.Skip",
      ".skip(",
      ".only(",
      ".todo(",
      "xit(",
      ".skipIf(",
      ".runIf(",
    ]);
    const replaced = resolveEffectiveConfig(
      parseVerificationConfig(
        profileYaml('    skip_patterns: [".skip(", "custom("]\n'),
      ),
      { cwd: makeTempDir("aidlc-skip-cwd-"), requireSelection: false },
    );
    expect(replaced.profile_config.skip_patterns).toEqual([
      ".skip(",
      "custom(",
    ]);
  });

  it("a locked plain it rewritten as it.skipIf is a skip-marker violation", async () => {
    const outcome = await extend(
      'it.skipIf(true)("x", () => { expect(1).toBe(1); });\n',
      PLAIN,
      ["x"],
    );
    expect(outcome.violations).toEqual([
      "a.test.ts: skip markers increased from 0 to 1",
    ]);
  });

  it("a locked plain test rewritten as test.runIf is a skip-marker violation", async () => {
    const outcome = await extend(
      'test.runIf(false)("x", () => { expect(1).toBe(1); });\n',
      PLAIN,
      ["x"],
    );
    expect(outcome.violations).toEqual([
      "a.test.ts: skip markers increased from 0 to 1",
    ]);
  });

  it("a locked test wrapped into describe.skipIf is a skip-marker violation", async () => {
    const outcome = await extend(
      'describe.skipIf(true)("g", () => {\n  it("x", () => { expect(1).toBe(1); });\n});\n',
      { tests: ["g > x"], skip_markers: 0 },
      [],
    );
    expect(outcome.violations).toEqual([
      "a.test.ts: skip markers increased from 0 to 1",
    ]);
  });

  it("skipIf and runIf in both epochs are accepted and the new epoch records the skip marker", async () => {
    const content =
      'it("one", () => { expect(1).toBe(1); });\nit.skipIf(true)("two", () => { expect(2).toBe(2); });\n';
    const outcome = await extend(content, { tests: ["one"], skip_markers: 1 }, [
      "one",
    ]);
    expect(outcome.violations).toEqual([]);
    expect(outcome.lock?.files["a.test.ts"]?.skip_markers).toBe(1);
  });

  it("a file absent from the runner list with only conditionally skipped tests keeps names_source runner", async () => {
    const content =
      'it.skipIf(true)("a", () => { expect(1).toBe(1); });\ntest.runIf(false)("b", () => { expect(2).toBe(2); });\n';
    const outcome = await extend(
      content,
      { tests: ["a", "b"], skip_markers: 2 },
      [],
    );
    expect(outcome.violations).toEqual([]);
    const entry = outcome.lock?.files["a.test.ts"];
    expect(entry?.names_source).toBe("runner");
    expect(entry?.tests).toEqual([]);
    expect(entry?.unresolved_titles).toBe(0);
    expect(entry?.skip_markers).toBe(2);
  });

  it("it.skip rewritten as it.skipIf adds no violation and keeps one skip marker", async () => {
    const outcome = await extend(
      'it.skipIf(cond)("x", () => { expect(1).toBe(1); });\n',
      { tests: ["x"], skip_markers: 1 },
      ["x"],
    );
    expect(outcome.violations).toEqual([]);
    expect(outcome.lock?.files["a.test.ts"]?.skip_markers).toBe(1);
  });
});
