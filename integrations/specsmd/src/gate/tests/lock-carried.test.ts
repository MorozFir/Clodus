// EN: Tests of the carried findings f-4a06f5de2467 (runner to scan on a changed file) and f-e4234643ed2a
// EN: (runner-omitted names that the static scan still records) in the additive check of the lock.
// RU: Тесты перенесенных замечаний f-4a06f5de2467 (переход runner -> scan в измененном файле) и f-e4234643ed2a
// RU: (имена, не попавшие в список средства запуска, но найденные статическим разбором) в аддитивной проверке блокировки.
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
const A_TEST =
  'it("one", () => { expect(1).toBe(1); });\nit("two", () => { expect(2).toBe(2); });\n';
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

function configWith(list: readonly string[] | null): EffectiveConfig {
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
  const aux = makeTempDir("aidlc-carried-");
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

function previousLock(files: Record<string, LockedFile>): TestLock {
  return {
    schema: "aidlc-test-lock/v1",
    bolt: "b1",
    epoch: 1,
    created: "2026-10-11T09:00:00.000Z",
    test_globs: TEST_GLOBS,
    files,
    amendments: [],
  };
}

function lockedFile(
  content: string,
  tests: readonly string[],
  source: NamesSource,
): LockedFile {
  return {
    sha256: sha256Hex(Buffer.from(content)),
    tests,
    assertions: 2,
    skip_markers: 0,
    names_source: source,
    unresolved_titles: 0,
  };
}

async function attempt(
  cwd: string,
  config: EffectiveConfig,
  previous: TestLock,
  extra: Partial<Parameters<typeof createLock>[0]> = {},
): Promise<{ lock: TestLock | undefined; violations: readonly string[] }> {
  try {
    const lock = await createLock({
      cwd,
      bolt: "b1",
      config,
      redReport: RED,
      previous,
      now: NOW,
      timeoutMs: 15_000,
      ...extra,
    });
    return { lock, violations: [] };
  } catch (error) {
    if (error instanceof LockRefusedError) {
      return { lock: undefined, violations: error.violations };
    }
    throw error;
  }
}

describe("additive check of a runner to scan transition", () => {
  it("runner to scan on a changed file is refused; covered by an amendment it is accepted; unchanged file only warns", async () => {
    const changedPrevious = previousLock({
      "a.test.ts": lockedFile(EARLIER, ["one", "two"], "runner"),
    });
    const cwd = makeRepo({ "a.test.ts": A_TEST });
    const refused = await attempt(cwd, configWith(null), changedPrevious);
    expect(refused.lock).toBeUndefined();
    expect(refused.violations).toEqual([
      "a.test.ts: names source changed from runner to scan on a changed file; test names cannot be compared",
    ]);

    const amended = await attempt(cwd, configWith(null), changedPrevious, {
      amendment: {
        conflict: "c-0123456789ab",
        approved_by: "Egor Morozov",
        files: ["a.test.ts"],
      },
    });
    expect(amended.violations).toEqual([]);
    expect(amended.lock?.epoch).toBe(2);
    expect(amended.lock?.files["a.test.ts"]?.names_source).toBe("scan");
    expect(amended.lock?.amendments.at(-1)).toMatchObject({
      kind: "amendment",
      source_transitions: [{ file: "a.test.ts", from: "runner", to: "scan" }],
    });

    const unchangedPrevious = previousLock({
      "a.test.ts": lockedFile(A_TEST, ["one", "two"], "runner"),
    });
    const warnings: string[] = [];
    const warned = await attempt(cwd, configWith(null), unchangedPrevious, {
      onWarning: (message) => warnings.push(message),
    });
    expect(warned.violations).toEqual([]);
    expect(warned.lock?.epoch).toBe(2);
    expect(
      warnings.some(
        (message) =>
          message.includes("a.test.ts") &&
          /runner/.test(message) &&
          /scan/.test(message),
      ),
    ).toBe(true);
  });
});

describe("additive check of runner names on a changed file", () => {
  it("a runner-omitted name still present in the scan is not removed", async () => {
    // EN: The new runner list omits "skipped one" (conditionally skipped in this epoch) but the file still declares it.
    // RU: Новый список средства запуска не содержит "skipped one" (тест условно пропущен в этой эпохе), но файл его объявляет.
    const content =
      'it("one", () => { expect(1).toBe(1); });\nit.skipIf(true)("skipped one", () => { expect(2).toBe(2); });\n';
    const cwd = makeRepo({ "a.test.ts": content });
    const previous = previousLock({
      "a.test.ts": lockedFile(EARLIER, ["one", "skipped one"], "runner"),
    });
    const result = await attempt(
      cwd,
      configWith(listCommand(cwd, ["one"])),
      previous,
    );
    expect(result.violations).toEqual([]);
    expect(result.lock?.epoch).toBe(2);
    expect(result.lock?.files["a.test.ts"]?.names_source).toBe("runner");
    expect(result.lock?.files["a.test.ts"]?.tests).toEqual(["one"]);
  });

  it("a deleted runner-listed test is still a violation", async () => {
    // EN: "gone" is deleted from the file (absent from the list and the scan); "skipped one" is conditionally skipped and only omitted by the list.
    // RU: "gone" удален из файла (нет ни в списке, ни в разборе); "skipped one" условно пропущен и лишь отсутствует в списке.
    const content =
      'it("one", () => { expect(1).toBe(1); });\nit.skipIf(true)("skipped one", () => { expect(2).toBe(2); });\n';
    const cwd = makeRepo({ "a.test.ts": content });
    const previous = previousLock({
      "a.test.ts": lockedFile(
        EARLIER,
        ["gone", "one", "skipped one"],
        "runner",
      ),
    });
    const result = await attempt(
      cwd,
      configWith(listCommand(cwd, ["one"])),
      previous,
    );
    expect(result.lock).toBeUndefined();
    expect(result.violations).toEqual(['a.test.ts: test removed "gone"']);
  });
});
