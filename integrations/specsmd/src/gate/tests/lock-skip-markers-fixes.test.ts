// EN: Repro tests of findings f-9e40de56ce73, f-b5fef4ae318d, f-89dbcccab566 and f-30af7c3ef78d in the lock skip-marker check.
// EN: Skip patterns come from the default resolution of the config module.
// RU: Тесты-воспроизведения замечаний f-9e40de56ce73, f-b5fef4ae318d, f-89dbcccab566 и f-30af7c3ef78d в проверке маркеров пропуска блокировки.
// RU: Шаблоны пропуска берутся из разрешения значений по умолчанию модуля конфигурации.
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
import { scanTestFile } from "./test-scan.js";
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
const BODY = '("x", () => { expect(1).toBe(1); });\n';

describe("lock skip markers hidden by formatting", () => {
  it("a locked plain it rewritten as it.skipIf with a space before the argument list is a skip-marker violation", async () => {
    const outcome = await extend(`it.skipIf (true)${BODY}`, PLAIN, ["x"]);
    expect(outcome.violations).toEqual([
      "a.test.ts: skip markers increased from 0 to 1",
    ]);
  });

  it("a locked plain it rewritten as it.skipIf with a comment before the argument list is a skip-marker violation", async () => {
    const outcome = await extend(`it.skipIf/**/(true)${BODY}`, PLAIN, ["x"]);
    expect(outcome.violations).toEqual([
      "a.test.ts: skip markers increased from 0 to 1",
    ]);
  });

  it("a locked plain it rewritten as it . skipIf with spaces around the dot is a skip-marker violation", async () => {
    const outcome = await extend(`it . skipIf(true)${BODY}`, PLAIN, ["x"]);
    expect(outcome.violations).toEqual([
      "a.test.ts: skip markers increased from 0 to 1",
    ]);
  });

  it("scanTestFile with the default skip patterns counts test.runIf with a space before the argument list", () => {
    const scan = scanTestFile(
      "a.test.ts",
      'test.runIf (cond)("y", () => { expect(1).toBe(1); });\n',
      {
        assertion_patterns: ["expect("],
        skip_patterns: [...defaultSkipPatterns()],
      },
    );
    expect(scan.skip_markers).toBe(1);
  });
});

describe("lock names of a scan-locked file with only conditional tests", () => {
  it("a scan-locked file replaced by one it.skipIf test absent from the runner list is refused with the removed names", async () => {
    const outcome = await extend(
      'it.skipIf(true)("z", () => { expect(1).toBe(1); });\n',
      { tests: ["a", "b", "c"], skip_markers: 0, names_source: "scan" },
      [],
    );
    expect(outcome.lock).toBeNull();
    expect(outcome.violations).toContain('a.test.ts: test removed "a"');
  });

  it("a file absent from the runner list with a plain and an it.skipIf test is recorded as scan with both names", async () => {
    const outcome = await extend(
      'it("one", () => { expect(1).toBe(1); });\nit.skipIf(true)("two", () => { expect(2).toBe(2); });\n',
      { tests: ["one"], skip_markers: 1, names_source: "scan" },
      [],
    );
    expect(outcome.violations).toEqual([]);
    const entry = outcome.lock?.files["a.test.ts"];
    expect(entry?.names_source).toBe("scan");
    expect(entry?.tests).toEqual(["one", "two"]);
  });
});
