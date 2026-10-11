// EN: Tests of the runner-listed lock names, the scan fallback and the name-source aware additive check
// EN: (stories runner-listed-lock-names, lock-names-source-fallback, additive-check-name-source).
// RU: Тесты имен в блокировке из списка средства запуска, возврата к разбору и аддитивной проверки с учетом источника имен
// RU: (истории runner-listed-lock-names, lock-names-source-fallback, additive-check-name-source).
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { sha256Hex } from "../../shared/hash.js";
import {
  cleanupTempDirs,
  makeRepo,
  makeTempDir,
  PACKAGE_ROOT,
  REPOSITORY_ROOT,
} from "../../shared/test-helpers.js";
import { canonicalJson } from "./canonical-json.js";
import {
  createLock,
  LockRefusedError,
  namesSourceOf,
  snapshotTestFiles,
  unresolvedTitlesOf,
  validateTestLock,
} from "./lock.js";
import { parseVitestJson } from "./parse-vitest-json.js";
import { makeEffective, makeProfile } from "./test-helpers.js";
import type {
  EffectiveConfig,
  GateReport,
  LockedFile,
  NamesSource,
  TestLock,
} from "./types.js";

afterEach(cleanupTempDirs);

const NOW = (): Date => new Date("2026-10-09T10:00:00.000Z");
const FIXTURES = join(PACKAGE_ROOT, "testdata", "lock-test-names");
const FAKE_LIST = join(FIXTURES, "fake-list.mjs");
const VITEST_BIN = join(
  REPOSITORY_ROOT,
  "node_modules",
  "vitest",
  "vitest.mjs",
);
const TEST_GLOBS = ["**/*.test.ts", "testdata/**", "**/test-helpers.ts"];
const A_TEST =
  'it("one", () => { expect(1).toBe(1); });\nit("two", () => { expect(2).toBe(2); });\n';

function red(overrides: Partial<GateReport> = {}): GateReport {
  return {
    schema: "aidlc-gate-report/v1",
    gate: "red",
    bolt: "b1",
    round: 0,
    attempt: 1,
    created: "2026-10-09T09:00:00Z",
    ok: true,
    exit_code: 0,
    profile: "ts",
    steps: [],
    reviewed_tree: null,
    ...overrides,
  };
}

function configWith(
  list: readonly string[] | null,
  profile: Parameters<typeof makeProfile>[0] = {},
): EffectiveConfig {
  const base = makeProfile();
  return makeEffective({
    profile_config: makeProfile({
      test_globs: TEST_GLOBS,
      commands: { ...base.commands, list },
      ...profile,
    }),
  });
}

interface Listing {
  readonly command: readonly string[];
  readonly calls: string;
  write(entries: readonly [string, string][], cwd: string): void;
}

// EN: A list command backed by the fixture script; `write` replaces what the command reports.
// RU: Команда перечня на основе сценария фикстуры; `write` заменяет то, что она сообщает.
function listing(mode = "ok"): Listing {
  const aux = makeTempDir("aidlc-lock-aux-");
  const calls = join(aux, "calls.log");
  const source = join(aux, "list.json");
  writeFileSync(source, "[]");
  return {
    command: [process.execPath, FAKE_LIST, "{out}", mode, calls, source],
    calls,
    write(entries, cwd) {
      writeFileSync(
        source,
        JSON.stringify(
          entries.map(([file, name]) => ({
            name,
            file: file.startsWith("/") ? file : join(cwd, file),
          })),
        ),
      );
    },
  };
}

async function lockOf(
  cwd: string,
  config: EffectiveConfig,
  extra: Partial<Parameters<typeof createLock>[0]> = {},
): Promise<TestLock> {
  return createLock({
    cwd,
    bolt: "b1",
    config,
    redReport: red(),
    now: NOW,
    timeoutMs: 15_000,
    ...extra,
  });
}

// EN: Lock result or the message of the refusal, so that a refusal shows up as a failed assertion.
// RU: Результат блокировки или сообщение об отказе, чтобы отказ проявлялся как не выполненное утверждение.
async function settled(
  cwd: string,
  config: EffectiveConfig,
  extra: Partial<Parameters<typeof createLock>[0]> = {},
): Promise<{ lock: TestLock | undefined; refusal: string | undefined }> {
  try {
    return { lock: await lockOf(cwd, config, extra), refusal: undefined };
  } catch (error) {
    return {
      lock: undefined,
      refusal: error instanceof Error ? error.message : String(error),
    };
  }
}

function previousLock(files: Record<string, LockedFile>): TestLock {
  return {
    schema: "aidlc-test-lock/v1",
    bolt: "b1",
    epoch: 1,
    created: "2026-10-09T09:00:00.000Z",
    test_globs: TEST_GLOBS,
    files,
    amendments: [],
  };
}

function lockedFile(
  content: string,
  tests: readonly string[],
  source: NamesSource,
  extra: Partial<LockedFile> = {},
): LockedFile {
  return {
    sha256: sha256Hex(Buffer.from(content)),
    tests,
    assertions: 2,
    skip_markers: 0,
    names_source: source,
    unresolved_titles: 0,
    ...extra,
  };
}

function callCount(path: string): number {
  return existsSync(path)
    ? readFileSync(path, "utf8")
        .split("\n")
        .filter((line) => line !== "").length
    : 0;
}

function fixtureRepo(): string {
  const cwd = makeRepo({});
  copyFileSync(
    join(FIXTURES, "parametrised.test.ts"),
    join(cwd, "parametrised.test.ts"),
  );
  copyFileSync(
    join(FIXTURES, "vitest.config.mjs"),
    join(cwd, "vitest.config.mjs"),
  );
  return cwd;
}

const VITEST_LIST = [process.execPath, VITEST_BIN, "list", "--json={out}"];

describe("createLock names", () => {
  it("runner names of a parametrised fixture equal the names of a vitest json run", async () => {
    const cwd = fixtureRepo();
    const lock = await lockOf(cwd, configWith(VITEST_LIST), {
      timeoutMs: 60_000,
    });
    const entry = lock.files["parametrised.test.ts"];
    expect(entry?.names_source).toBe("runner");

    const runDir = fixtureRepo();
    const output = join(makeTempDir("aidlc-run-"), "report.json");
    spawnSync(
      process.execPath,
      [VITEST_BIN, "run", "--reporter=json", `--outputFile=${output}`],
      { cwd: runDir, encoding: "utf8" },
    );
    const reported = parseVitestJson(readFileSync(output, "utf8"), runDir);
    const expected = new Set(reported.tests.map((test) => test.name));
    expect(expected.has("adds 1")).toBe(true);
    expect(expected.has("title q")).toBe(true);
    expect(new Set(entry?.tests)).toEqual(expected);
  }, 120_000);

  it("listing does not execute test bodies", async () => {
    const cwd = fixtureRepo();
    const lock = await lockOf(cwd, configWith(VITEST_LIST), {
      timeoutMs: 60_000,
    });
    expect(lock.files["parametrised.test.ts"]?.names_source).toBe("runner");
    expect(lock.files["parametrised.test.ts"]?.tests).toContain(
      "writes a marker when executed",
    );
    expect(existsSync(join(cwd, "executed.marker"))).toBe(false);
  }, 120_000);

  it("list command runs once as an argument array and marks every listed file as runner", async () => {
    const cwd = makeRepo({ "a.test.ts": A_TEST, "b.test.ts": A_TEST });
    const fake = listing();
    fake.write(
      [
        ["a.test.ts", "one"],
        ["a.test.ts", "adds 1"],
        ["b.test.ts", "two"],
      ],
      cwd,
    );
    const lock = await lockOf(cwd, configWith(fake.command));
    expect(callCount(fake.calls)).toBe(1);
    const argv = JSON.parse(
      readFileSync(fake.calls, "utf8").trim(),
    ) as string[];
    expect(argv[0]).not.toBe("{out}");
    expect(lock.files["a.test.ts"]).toMatchObject({
      tests: ["adds 1", "one"],
      names_source: "runner",
      unresolved_titles: 0,
    });
    expect(lock.files["b.test.ts"]).toMatchObject({
      tests: ["two"],
      names_source: "runner",
    });
  });

  it("stops a hanging list command after the timeout and keeps the lock", async () => {
    const cwd = makeRepo({ "a.test.ts": A_TEST });
    const fake = listing("slow");
    const warnings: string[] = [];
    const started = Date.now();
    const lock = await lockOf(cwd, configWith(fake.command), {
      timeoutMs: 300,
      onWarning: (message) => warnings.push(message),
    });
    expect(Date.now() - started).toBeLessThan(3500);
    expect(lock.files["a.test.ts"]?.names_source).toBe("scan");
    expect(warnings.some((message) => /time/i.test(message))).toBe(true);
  });

  it("every accepted planned id of the red report is in the lock", async () => {
    const source =
      'it.each([1, 2])("adds %i", (x) => { expect(x).toBe(x); });\nit("plain", () => { expect(1).toBe(1); });\n';
    const cwd = makeRepo({ "a.test.ts": source });
    const fake = listing();
    fake.write(
      [
        ["a.test.ts", "adds 1"],
        ["a.test.ts", "adds 2"],
        ["a.test.ts", "plain"],
      ],
      cwd,
    );
    const ids = ["adds 1", "adds 2", "plain"].map((n) => `a.test.ts::${n}`);
    const report = red({
      classifications: ids.map((test) => ({
        test,
        class: "assertion" as const,
        accepted: true,
        message: "AssertionError",
        criteria: ["s#AC-1"],
        finding: null,
      })),
    });
    const lock = await lockOf(cwd, configWith(fake.command), {
      redReport: report,
    });
    for (const id of ids) {
      const name = id.slice("a.test.ts::".length);
      expect(lock.files["a.test.ts"]?.tests, id).toContain(name);
    }
    expect(lock.files["a.test.ts"]?.names_source).toBe("runner");
  });

  it("two locks of an unchanged tree have byte-identical files sections", async () => {
    const cwd = makeRepo({ "a.test.ts": A_TEST, "b.test.ts": A_TEST });
    const fake = listing();
    const config = configWith(fake.command);
    fake.write(
      [
        ["a.test.ts", "zeta"],
        ["b.test.ts", "beta"],
        ["a.test.ts", "alpha"],
        ["b.test.ts", "adds 2"],
        ["a.test.ts", "mid"],
      ],
      cwd,
    );
    const first = await lockOf(cwd, config);
    fake.write(
      [
        ["a.test.ts", "mid"],
        ["b.test.ts", "adds 2"],
        ["a.test.ts", "alpha"],
        ["b.test.ts", "beta"],
        ["a.test.ts", "zeta"],
      ],
      cwd,
    );
    const second = await lockOf(cwd, config);
    expect(first.files["a.test.ts"]?.names_source).toBe("runner");
    expect(first.files["a.test.ts"]?.tests).toEqual(["alpha", "mid", "zeta"]);
    expect(canonicalJson(second.files)).toBe(canonicalJson(first.files));
  });

  it("ignores listed files outside test_globs", async () => {
    const cwd = makeRepo({
      "a.test.ts": A_TEST,
      "src/a.ts": "export const a = 1;\n",
    });
    const fake = listing();
    fake.write(
      [
        ["a.test.ts", "one"],
        ["src/a.ts", "not a test"],
        ["/elsewhere/outside.test.ts", "outside"],
      ],
      cwd,
    );
    const lock = await lockOf(cwd, configWith(fake.command));
    expect(Object.keys(lock.files)).toEqual(["a.test.ts"]);
    expect(lock.files["a.test.ts"]?.names_source).toBe("runner");
  });

  it("records two tests with the same full name once", async () => {
    const cwd = makeRepo({ "a.test.ts": A_TEST });
    const fake = listing();
    fake.write(
      [
        ["a.test.ts", "repeated"],
        ["a.test.ts", "repeated"],
        ["a.test.ts", "one"],
      ],
      cwd,
    );
    const lock = await lockOf(cwd, configWith(fake.command));
    expect(lock.files["a.test.ts"]?.tests).toEqual(["one", "repeated"]);
    expect(lock.files["a.test.ts"]?.names_source).toBe("runner");
  });

  it("an unlisted file falls back to scan", async () => {
    const cwd = makeRepo({
      "a.test.ts": A_TEST,
      "b.test.ts":
        'it("static", () => { expect(1).toBe(1); });\nit.each([1])("adds %i", () => {});\n',
    });
    const fake = listing();
    fake.write([["a.test.ts", "one"]], cwd);
    const lock = await lockOf(cwd, configWith(fake.command));
    expect(lock.files["a.test.ts"]?.names_source).toBe("runner");
    expect(lock.files["b.test.ts"]).toMatchObject({
      tests: ["static"],
      names_source: "scan",
      unresolved_titles: 1,
    });
  });

  it("a helper file has no tests and source scan", async () => {
    const cwd = makeRepo({
      "a.test.ts": A_TEST,
      "src/test-helpers.ts": "export const helper = 1;\n",
      "testdata/data.json": '{"it": "data"}\n',
    });
    const fake = listing();
    fake.write([["a.test.ts", "one"]], cwd);
    const lock = await lockOf(cwd, configWith(fake.command));
    expect(lock.files["a.test.ts"]?.names_source).toBe("runner");
    for (const path of ["src/test-helpers.ts", "testdata/data.json"]) {
      expect(lock.files[path], path).toMatchObject({
        tests: [],
        names_source: "scan",
        unresolved_titles: 0,
      });
    }
  });
});

describe("snapshotTestFiles properties", () => {
  const NAME = fc.stringMatching(/^[a-z0-9]{1,6}$/);

  it("sorts the listed names regardless of the listing order", async () => {
    const cwd = makeRepo({ "a.test.ts": A_TEST, "b.test.ts": A_TEST });
    const config = configWith(null);
    const example = await snapshotTestFiles(
      cwd,
      config,
      new Map([["a.test.ts", ["b", "a"]]]),
    );
    expect(example["a.test.ts"]?.tests).toEqual(["a", "b"]);
    expect(example["a.test.ts"]?.names_source).toBe("runner");
    expect(example["b.test.ts"]?.names_source).toBe("scan");

    await fc.assert(
      fc.asyncProperty(
        fc.uniqueArray(NAME, { minLength: 1, maxLength: 8 }),
        fc.uniqueArray(NAME, { minLength: 1, maxLength: 8 }),
        fc.nat(),
        async (a, b, seed) => {
          const rotate = <T>(items: readonly T[]): T[] => [
            ...items.slice(seed % items.length),
            ...items.slice(0, seed % items.length),
          ];
          const straight = await snapshotTestFiles(
            cwd,
            config,
            new Map([
              ["a.test.ts", a],
              ["b.test.ts", b],
            ]),
          );
          const permuted = await snapshotTestFiles(
            cwd,
            config,
            new Map([
              ["b.test.ts", rotate([...b].reverse())],
              ["a.test.ts", rotate([...a].reverse())],
            ]),
          );
          expect(straight["a.test.ts"]?.names_source).toBe("runner");
          expect(canonicalJson(permuted)).toBe(canonicalJson(straight));
        },
      ),
      { numRuns: 20 },
    );
  });

  it("records the sorted set of the listed names of a file", async () => {
    const cwd = makeRepo({ "a.test.ts": A_TEST });
    const config = configWith(null);
    const example = await snapshotTestFiles(
      cwd,
      config,
      new Map([["a.test.ts", ["b", "a", "b"]]]),
    );
    expect(example["a.test.ts"]?.tests).toEqual(["a", "b"]);
    expect(example["a.test.ts"]?.names_source).toBe("runner");

    await fc.assert(
      fc.asyncProperty(fc.array(NAME, { maxLength: 12 }), async (names) => {
        const files = await snapshotTestFiles(
          cwd,
          config,
          new Map([["a.test.ts", names]]),
        );
        expect(files["a.test.ts"]?.tests).toEqual([...new Set(names)].sort());
        expect(files["a.test.ts"]?.names_source).toBe("runner");
      }),
      { numRuns: 20 },
    );
  });
});

describe("lock reader defaults", () => {
  it("reads a lock without names_source as scan", () => {
    const old: LockedFile = {
      sha256: "a".repeat(64),
      tests: ["one"],
      assertions: 1,
      skip_markers: 0,
    };
    expect(namesSourceOf(old)).toBe("scan");
    expect(unresolvedTitlesOf(old)).toBe(0);
    expect(namesSourceOf({ ...old, names_source: "runner" })).toBe("runner");
    expect(namesSourceOf({ ...old, names_source: "scan" })).toBe("scan");
    expect(unresolvedTitlesOf({ ...old, unresolved_titles: 3 })).toBe(3);
  });

  it("validates the new optional keys and still accepts a lock without them", () => {
    const entry = {
      sha256: "a".repeat(64),
      tests: ["one"],
      assertions: 1,
      skip_markers: 0,
    };
    const withFiles = (file: Record<string, unknown>, amendments: unknown[]) =>
      ({
        ...previousLock({}),
        files: { "a.test.ts": file },
        amendments,
      }) as unknown;
    expect(
      validateTestLock(
        withFiles({ ...entry, names_source: "runner", unresolved_titles: 2 }, [
          {
            epoch: 2,
            kind: "extension",
            findings: [],
            files: ["a.test.ts"],
            source_transitions: [
              { file: "a.test.ts", from: "scan", to: "runner" },
            ],
          },
        ]),
      ),
    ).toEqual([]);
    expect(validateTestLock(withFiles(entry, []))).toEqual([]);
    expect(
      validateTestLock(withFiles({ ...entry, names_source: "guess" }, [])),
    ).not.toEqual([]);
    expect(
      validateTestLock(withFiles({ ...entry, unresolved_titles: -1 }, [])),
    ).not.toEqual([]);
    expect(
      validateTestLock(withFiles({ ...entry, unresolved_titles: 1.5 }, [])),
    ).not.toEqual([]);
  });
});

describe("additive check by name source", () => {
  it("scan to runner on an unchanged file is not a removal and is recorded", async () => {
    const cwd = makeRepo({ "a.test.ts": A_TEST });
    const fake = listing();
    fake.write(
      [
        ["a.test.ts", "one"],
        ["a.test.ts", "adds 1"],
      ],
      cwd,
    );
    const previous = previousLock({
      "a.test.ts": lockedFile(A_TEST, ["one", "scan only name"], "scan"),
    });
    const { lock, refusal } = await settled(cwd, configWith(fake.command), {
      previous,
    });
    expect(refusal).toBeUndefined();
    expect(lock?.epoch).toBe(2);
    expect(lock?.files["a.test.ts"]?.names_source).toBe("runner");
    expect(lock?.amendments.at(-1)).toMatchObject({
      epoch: 2,
      kind: "extension",
      source_transitions: [{ file: "a.test.ts", from: "scan", to: "runner" }],
    });
  });

  it("removing a runner-listed test is a violation", async () => {
    const cwd = makeRepo({ "a.test.ts": A_TEST });
    const fake = listing();
    const config = configWith(fake.command);
    const previous = previousLock({
      "a.test.ts": lockedFile(A_TEST, ["one", "two"], "runner"),
    });
    fake.write(
      [
        ["a.test.ts", "one"],
        ["a.test.ts", "two"],
        ["a.test.ts", "adds 1"],
      ],
      cwd,
    );
    const kept = await lockOf(cwd, config, { previous });
    expect(kept.files["a.test.ts"]?.names_source).toBe("runner");
    expect(kept.amendments.at(-1)?.source_transitions).toBeUndefined();

    // EN: The file is rewritten without "two"; the previous entry holds the earlier content.
    // RU: Файл переписан без "two"; прежняя запись хранит более раннее содержимое.
    writeFileSync(
      join(cwd, "a.test.ts"),
      'it("one", () => { expect(1).toBe(1); expect(2).toBe(2); });\n',
    );
    fake.write([["a.test.ts", "one"]], cwd);
    const error = await lockOf(cwd, config, { previous }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(LockRefusedError);
    expect((error as LockRefusedError).violations).toEqual([
      'a.test.ts: test removed "two"',
    ]);
  });

  it("assertion and skip checks apply on a source transition of a changed file", async () => {
    const changed =
      'it("one", () => { expect(1).toBe(1); });\nit.skip("two", () => {});\n';
    const cwd = makeRepo({ "a.test.ts": changed });
    const fake = listing();
    fake.write(
      [
        ["a.test.ts", "one"],
        ["a.test.ts", "two"],
      ],
      cwd,
    );
    const previous = previousLock({
      "a.test.ts": lockedFile(A_TEST, ["gone by scan", "one"], "scan", {
        assertions: 5,
      }),
    });
    const error = await lockOf(cwd, configWith(fake.command), {
      previous,
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(LockRefusedError);
    const violations = (error as LockRefusedError).violations;
    expect(violations.some((v) => v.includes("assertions decreased"))).toBe(
      true,
    );
    expect(violations.some((v) => v.includes("skip markers increased"))).toBe(
      true,
    );
    expect(violations.some((v) => v.includes("test removed"))).toBe(false);
  });

  it("an unchanged file whose scanned names changed is not a removal", async () => {
    // EN: The file is byte-identical; only the scanner now reports the describe.each level.
    // RU: Файл побайтно совпадает; изменился только разбор, который теперь учитывает уровень describe.each.
    const content =
      'describe.each(NAMES)("schema %s", () => { it("x", () => { expect(1).toBe(1); expect(2).toBe(2); }); });\n';
    const cwd = makeRepo({ "a.test.ts": content });
    const previous = previousLock({
      "a.test.ts": lockedFile(content, ["x"], "scan"),
    });
    const warnings: string[] = [];
    const { lock, refusal } = await settled(cwd, configWith(null), {
      previous,
      onWarning: (message) => warnings.push(message),
    });
    expect(refusal).toBeUndefined();
    expect(lock?.epoch).toBe(2);
    expect(lock?.files["a.test.ts"]?.tests).toEqual(["schema %s > x"]);
    expect(lock?.amendments.at(-1)).toMatchObject({
      epoch: 2,
      unchanged_name_changes: ["a.test.ts"],
    });
    expect(warnings.some((m) => m.includes("a.test.ts"))).toBe(true);
  });

  it("runner to scan is not compared and warns", async () => {
    const cwd = makeRepo({ "a.test.ts": A_TEST });
    const previous = previousLock({
      "a.test.ts": lockedFile(A_TEST, ["one", "two", "adds 1"], "runner"),
    });
    const warnings: string[] = [];
    const { lock, refusal } = await settled(cwd, configWith(null), {
      previous,
      onWarning: (message) => warnings.push(message),
    });
    expect(refusal).toBeUndefined();
    expect(lock?.files["a.test.ts"]?.names_source).toBe("scan");
    expect(lock?.amendments.at(-1)).toMatchObject({
      source_transitions: [{ file: "a.test.ts", from: "runner", to: "scan" }],
    });
    expect(warnings.some((m) => m.includes("commands.list"))).toBe(true);
    expect(
      warnings.some(
        (m) => m.includes("a.test.ts") && /runner/.test(m) && /scan/.test(m),
      ),
    ).toBe(true);
  });
});
