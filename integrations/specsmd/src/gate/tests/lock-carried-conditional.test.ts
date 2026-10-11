// EN: Repro tests of findings f-4be7d4ca751d, f-acb392c9069d (conditionally skipped names) and f-894b09797380
// EN: (a name moved into dead code) in the additive check of the lock.
// RU: Тесты воспроизведения замечаний f-4be7d4ca751d, f-acb392c9069d (условно пропущенные имена) и f-894b09797380
// RU: (имя перенесено в мертвый код) в аддитивной проверке блокировки.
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
import { createLock, LockRefusedError } from "./lock.js";
import { makeEffective, makeProfile } from "./test-helpers.js";
import type {
  EffectiveConfig,
  GateReport,
  LockedFile,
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
const EARLIER = 'it("one", () => { expect(1).toBe(1); expect(2).toBe(2); });\n';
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

function config(list: readonly string[]): EffectiveConfig {
  const base = makeProfile();
  return makeEffective({
    profile_config: makeProfile({
      test_globs: TEST_GLOBS,
      commands: { ...base.commands, list },
    }),
  });
}

// EN: A list command that reports the given names of a.test.ts.
// RU: Команда перечня, сообщающая заданные имена из a.test.ts.
function listCommand(cwd: string, names: readonly string[]): readonly string[] {
  const aux = makeTempDir("aidlc-conditional-");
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

function previousWith(tests: readonly string[]): TestLock {
  const file: LockedFile = {
    sha256: sha256Hex(Buffer.from(EARLIER)),
    tests,
    assertions: 2,
    skip_markers: 0,
    names_source: "runner",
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

// EN: Violations of the extension lock of a.test.ts when the new runner list holds only `listed`.
// RU: Нарушения расширяющей блокировки a.test.ts, когда новый список средства запуска содержит только `listed`.
async function violationsOf(
  content: string,
  previousTests: readonly string[],
  listed: readonly string[],
): Promise<readonly string[]> {
  const cwd = makeRepo({ "a.test.ts": content });
  try {
    await createLock({
      cwd,
      bolt: "b1",
      config: config(listCommand(cwd, listed)),
      redReport: RED,
      previous: previousWith(previousTests),
      now: NOW,
      timeoutMs: 15_000,
    });
    return [];
  } catch (error) {
    if (error instanceof LockRefusedError) {
      return error.violations;
    }
    throw error;
  }
}

const ONE = 'it("one", () => { expect(1).toBe(1); });\n';

describe("additive check of conditionally skipped runner names", () => {
  it("a runner-omitted it.skipIf name is not removed", async () => {
    const content = `${ONE}it.skipIf(true)("skipped one", () => { expect(2).toBe(2); });\n`;
    expect(
      await violationsOf(content, ["one", "skipped one"], ["one"]),
    ).toEqual([]);
  });

  it("a runner-omitted test.runIf name is not removed", async () => {
    const content = `${ONE}test.runIf(false)("run one", () => { expect(2).toBe(2); });\n`;
    expect(await violationsOf(content, ["one", "run one"], ["one"])).toEqual(
      [],
    );
  });

  it("a runner-omitted name inside describe.skipIf is not removed", async () => {
    const content = `${ONE}describe.skipIf(true)("group", () => {\n  it("inner", () => { expect(2).toBe(2); });\n});\n`;
    expect(
      await violationsOf(content, ["one", "group > inner"], ["one"]),
    ).toEqual([]);
  });
});

describe("additive check of runner names moved into dead code", () => {
  it("a runner-omitted name whose plain call stays in an uncalled function is removed", async () => {
    const content = `${ONE}function unused() {\n  it("two", () => { expect(2).toBe(2); });\n}\n`;
    expect(await violationsOf(content, ["one", "two"], ["one"])).toEqual([
      'a.test.ts: test removed "two"',
    ]);
  });
});
