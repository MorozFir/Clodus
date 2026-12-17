// EN: Tests of story test-lock-and-tamper-check (AC-1..AC-5, EC-1..EC-3).
// RU: Тесты истории test-lock-and-tamper-check (AC-1..AC-5, EC-1..EC-3).
import { createHash } from "node:crypto";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  checkTamper,
  createLock,
  findSpecialCasing,
  LockRefusedError,
  readLock,
  snapshotTestFiles,
  validateTestLock,
  writeLock,
} from "./lock.js";
import {
  checkSchema,
  makeEffective,
  makeProfile,
  readSchema,
} from "./test-helpers.js";
import type { GateReport, TestLock } from "./types.js";

afterEach(cleanupTempDirs);

const NOW = (): Date => new Date("2026-10-05T14:00:00.000Z");
const CONFIG = makeEffective({
  profile_config: makeProfile({
    test_globs: ["**/*.test.ts", "testdata/**"],
    assertion_patterns: ["expect("],
    skip_patterns: [".skip(", ".only(", ".todo("],
  }),
});
const A_TEST = `import { it, expect } from "vitest";
it("one", () => { expect(1).toBe(1); });
it("two", () => { expect(2).toBe(2); expect(3).toBe(3); });
`;

function red(overrides: Partial<GateReport> = {}): GateReport {
  return {
    schema: "aidlc-gate-report/v1",
    gate: "red",
    bolt: "b1",
    round: 0,
    attempt: 1,
    created: "2026-10-05T13:00:00Z",
    ok: true,
    exit_code: 0,
    profile: "ts",
    steps: [],
    reviewed_tree: null,
    ...overrides,
  };
}

function project(): string {
  return makeRepo({
    "src/a.ts": "export const a = 1;\n",
    "a.test.ts": A_TEST,
    "testdata/fixture.txt":
      "it('looks like a test but is data', () => { expect(1) })\n",
    ".gitignore": "ignored/\n",
  });
}

async function lockOf(cwd: string, config = CONFIG): Promise<TestLock> {
  return createLock({ cwd, bolt: "b1", config, redReport: red(), now: NOW });
}

describe("epoch 1 lock (AC-1)", () => {
  it("records sha256, test names, assertions and skip markers for every matching file", async () => {
    const cwd = project();
    const lock = await lockOf(cwd);
    expect(lock).toMatchObject({
      schema: "aidlc-test-lock/v1",
      bolt: "b1",
      epoch: 1,
      created: "2026-10-05T14:00:00.000Z",
      test_globs: ["**/*.test.ts", "testdata/**"],
      amendments: [],
    });
    expect(Object.keys(lock.files).sort()).toEqual([
      "a.test.ts",
      "testdata/fixture.txt",
    ]);
    expect(lock.files["a.test.ts"]).toEqual({
      sha256: createHash("sha256")
        .update(readFileSync(join(cwd, "a.test.ts")))
        .digest("hex"),
      tests: ["one", "two"],
      assertions: 3,
      skip_markers: 0,
      names_source: "scan",
      unresolved_titles: 0,
    });
  });

  it("does not scan fixtures for tests", async () => {
    const lock = await lockOf(project());
    expect(lock.files["testdata/fixture.txt"]).toMatchObject({
      tests: [],
      assertions: 0,
      skip_markers: 0,
    });
  });

  it("includes untracked files and skips ignored and deleted ones", async () => {
    const cwd = project();
    writeFiles(cwd, {
      "new.test.ts": 'it("n", () => {});\n',
      "ignored/x.test.ts": 'it("i", () => {});\n',
    });
    rmSync(join(cwd, "a.test.ts"));
    const files = await snapshotTestFiles(cwd, CONFIG);
    expect(Object.keys(files).sort()).toEqual([
      "new.test.ts",
      "testdata/fixture.txt",
    ]);
  });

  it("produces a lock that satisfies the validator and the schema", async () => {
    const lock = await lockOf(project());
    expect(validateTestLock(lock)).toEqual([]);
    expect(checkSchema(readSchema("test-lock"), lock)).toEqual([]);
  });

  it("refuses to lock without a passing red report", async () => {
    const cwd = project();
    for (const redReport of [
      red({ ok: false, exit_code: 3 }),
      red({ gate: "green" }),
    ]) {
      await expect(
        createLock({ cwd, bolt: "b1", config: CONFIG, redReport, now: NOW }),
      ).rejects.toBeInstanceOf(LockRefusedError);
    }
  });

  it("is deterministic for the same tree", async () => {
    const cwd = project();
    expect(JSON.stringify(await lockOf(cwd))).toBe(
      JSON.stringify(await lockOf(cwd)),
    );
  });
});

describe("tamper check (AC-2, EC-1, EC-2, EC-3)", () => {
  it("is clean right after locking", async () => {
    const cwd = project();
    expect(await checkTamper(cwd, await lockOf(cwd))).toEqual({
      ok: true,
      modified: [],
      added: [],
      removed: [],
    });
  });

  it("reports a modified test file (AC-2)", async () => {
    const cwd = project();
    const lock = await lockOf(cwd);
    writeFileSync(join(cwd, "a.test.ts"), A_TEST.replace("toBe(1)", "toBe(2)"));
    expect(await checkTamper(cwd, lock)).toEqual({
      ok: false,
      modified: ["a.test.ts"],
      added: [],
      removed: [],
    });
  });

  it("reports a test file created after the lock (EC-1)", async () => {
    const cwd = project();
    const lock = await lockOf(cwd);
    writeFiles(cwd, { "late.test.ts": 'it("late", () => {});\n' });
    expect((await checkTamper(cwd, lock)).added).toEqual(["late.test.ts"]);
  });

  it("reports a removed test file", async () => {
    const cwd = project();
    const lock = await lockOf(cwd);
    rmSync(join(cwd, "a.test.ts"));
    const result = await checkTamper(cwd, lock);
    expect(result.removed).toEqual(["a.test.ts"]);
    expect(result.ok).toBe(false);
  });

  it("treats a changed fixture under testdata as tamper (EC-2)", async () => {
    const cwd = project();
    const lock = await lockOf(cwd);
    writeFileSync(join(cwd, "testdata/fixture.txt"), "changed\n");
    expect((await checkTamper(cwd, lock)).modified).toEqual([
      "testdata/fixture.txt",
    ]);
  });

  it("treats a formatting-only change as tamper (EC-3)", async () => {
    const cwd = project();
    const lock = await lockOf(cwd);
    writeFileSync(join(cwd, "a.test.ts"), A_TEST.replace(/\n/g, "\n\n"));
    expect((await checkTamper(cwd, lock)).modified).toEqual(["a.test.ts"]);
  });

  it("ignores production files and sorts the lists", async () => {
    const cwd = project();
    const lock = await lockOf(cwd);
    writeFileSync(join(cwd, "src/a.ts"), "export const a = 2;\n");
    writeFiles(cwd, { "z.test.ts": "", "b.test.ts": "" });
    writeFileSync(join(cwd, "a.test.ts"), "x");
    const result = await checkTamper(cwd, lock);
    expect(result.added).toEqual(["b.test.ts", "z.test.ts"]);
    expect(result.modified).toEqual(["a.test.ts"]);
  });
});

describe("extension locks (AC-3, AC-4)", () => {
  async function lockedProject(): Promise<{ cwd: string; lock: TestLock }> {
    const cwd = project();
    return { cwd, lock: await lockOf(cwd) };
  }
  async function extend(
    cwd: string,
    previous: TestLock,
    extra: {
      findings?: string[];
      amendment?: { conflict: string; approved_by: string; files: string[] };
    } = {},
  ): Promise<TestLock> {
    return createLock({
      cwd,
      bolt: "b1",
      config: CONFIG,
      redReport: red(),
      previous,
      now: NOW,
      ...extra,
    });
  }

  it("increments the epoch and records an extension with linked findings for added tests (AC-4)", async () => {
    const { cwd, lock } = await lockedProject();
    writeFileSync(
      join(cwd, "a.test.ts"),
      `${A_TEST}it("three", () => { expect(4).toBe(4); });\n`,
    );
    writeFiles(cwd, {
      "b.test.ts": 'it("b", () => { expect(1).toBe(1); });\n',
    });
    const next = await extend(cwd, lock, { findings: ["f-3b9c0d1e2a4f"] });
    expect(next.epoch).toBe(2);
    expect(next.amendments).toEqual([
      {
        epoch: 2,
        kind: "extension",
        findings: ["f-3b9c0d1e2a4f"],
        files: ["a.test.ts", "b.test.ts"],
      },
    ]);
    expect(next.files["a.test.ts"]?.tests).toEqual(["one", "three", "two"]);
    expect(next.files["testdata/fixture.txt"]).toEqual(
      lock.files["testdata/fixture.txt"],
    );
    expect(validateTestLock(next)).toEqual([]);
    expect(checkSchema(readSchema("test-lock"), next)).toEqual([]);
  });

  it("takes linked finding ids from the red report when none are given", async () => {
    const { cwd, lock } = await lockedProject();
    const report = red({
      mode: "findings",
      classifications: [
        {
          test: "a::x",
          class: "assertion",
          accepted: true,
          message: "",
          criteria: [],
          finding: "f-bbbbbbbbbbbb",
        },
        {
          test: "a::y",
          class: "assertion",
          accepted: true,
          message: "",
          criteria: [],
          finding: "f-aaaaaaaaaaaa",
        },
        {
          test: "a::z",
          class: "assertion",
          accepted: true,
          message: "",
          criteria: [],
          finding: "f-aaaaaaaaaaaa",
        },
      ],
    });
    const next = await createLock({
      cwd,
      bolt: "b1",
      config: CONFIG,
      redReport: report,
      previous: lock,
      now: NOW,
    });
    expect(next.amendments[0]?.findings).toEqual([
      "f-aaaaaaaaaaaa",
      "f-bbbbbbbbbbbb",
    ]);
  });

  it("keeps earlier amendments", async () => {
    const { cwd, lock } = await lockedProject();
    const second = await extend(cwd, lock, { findings: ["f-1"] });
    const third = await extend(cwd, second, { findings: ["f-2"] });
    expect(third.epoch).toBe(3);
    expect(third.amendments.map((entry) => entry.epoch)).toEqual([2, 3]);
  });

  it("refuses when a test name was removed (AC-3)", async () => {
    const { cwd, lock } = await lockedProject();
    writeFileSync(join(cwd, "a.test.ts"), A_TEST.replace(/it\("two".*\n/, ""));
    const error = await extend(cwd, lock).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(LockRefusedError);
    expect((error as LockRefusedError).violations.join("\n")).toMatch(
      /a\.test\.ts.*two/,
    );
    expect((error as LockRefusedError).exitCode).toBe(3);
  });

  it("refuses when an assertion count decreased (AC-3)", async () => {
    const { cwd, lock } = await lockedProject();
    writeFileSync(
      join(cwd, "a.test.ts"),
      A_TEST.replace(" expect(3).toBe(3);", ""),
    );
    const error = (await extend(cwd, lock).catch(
      (caught: unknown) => caught,
    )) as LockRefusedError;
    expect(error.violations.join("\n")).toMatch(
      /assertions.*a\.test\.ts|a\.test\.ts.*assertions/,
    );
  });

  it("refuses when a skip marker was added (AC-3)", async () => {
    const { cwd, lock } = await lockedProject();
    writeFileSync(
      join(cwd, "a.test.ts"),
      A_TEST.replace('it("one"', 'it.skip("one"'),
    );
    const error = (await extend(cwd, lock).catch(
      (caught: unknown) => caught,
    )) as LockRefusedError;
    expect(error.violations.join("\n")).toMatch(/skip/);
  });

  it("refuses when a locked file was removed (AC-3)", async () => {
    const { cwd, lock } = await lockedProject();
    rmSync(join(cwd, "a.test.ts"));
    const error = (await extend(cwd, lock).catch(
      (caught: unknown) => caught,
    )) as LockRefusedError;
    expect(error.violations.join("\n")).toMatch(
      /removed.*a\.test\.ts|a\.test\.ts.*removed/,
    );
  });

  it("allows a non-additive change covered by an approved amendment and records it", async () => {
    const { cwd, lock } = await lockedProject();
    writeFileSync(
      join(cwd, "a.test.ts"),
      A_TEST.replace(
        /it\("two".*\n/,
        'it("two renamed", () => { expect(2).toBe(2); expect(3).toBe(3); });\n',
      ),
    );
    const next = await extend(cwd, lock, {
      amendment: {
        conflict: "c-1234",
        approved_by: "owner",
        files: ["a.test.ts"],
      },
    });
    expect(next.epoch).toBe(2);
    expect(next.amendments).toEqual([
      {
        epoch: 2,
        kind: "amendment",
        conflict: "c-1234",
        approved_by: "owner",
        files: ["a.test.ts"],
      },
    ]);
    expect(next.files["a.test.ts"]?.tests).toEqual(["one", "two renamed"]);
    expect(validateTestLock(next)).toEqual([]);
  });

  it("does not let an amendment for one file excuse another file", async () => {
    const { cwd, lock } = await lockedProject();
    writeFiles(cwd, {
      "c.test.ts": 'it("c", () => { expect(1).toBe(1); });\n',
    });
    const withC = await extend(cwd, lock, { findings: ["f-1"] });
    writeFileSync(join(cwd, "c.test.ts"), "");
    writeFileSync(join(cwd, "a.test.ts"), "");
    await expect(
      extend(cwd, withC, {
        amendment: { conflict: "c-1", approved_by: "o", files: ["a.test.ts"] },
      }),
    ).rejects.toThrow(/c\.test\.ts/);
  });

  it("refuses a previous lock of another bolt", async () => {
    const { cwd, lock } = await lockedProject();
    await expect(
      createLock({
        cwd,
        bolt: "other",
        config: CONFIG,
        redReport: red(),
        previous: lock,
        now: NOW,
      }),
    ).rejects.toBeInstanceOf(LockRefusedError);
  });
});

describe("special-casing signal (AC-5)", () => {
  const tests = new Map([
    [
      "a.test.ts",
      'expect(f()).toBe("secret-token-123"); expect(g()).toBe("abc"); const n = 9876543;',
    ],
    ["b.test.ts", 'expect(h()).toBe("unrelated value")'],
  ]);

  it("reports a long test literal that appears in added production lines", () => {
    const signals = findSpecialCasing({
      testFiles: tests,
      addedProductionLines: new Map([
        [
          "src/f.ts",
          ['if (x === "secret-token-123") return 1;', "const z = abc;"],
        ],
      ]),
    });
    expect(signals).toEqual([
      {
        kind: "special-casing",
        literal: "secret-token-123",
        test_file: "a.test.ts",
        production_file: "src/f.ts",
      },
    ]);
  });

  it("ignores short literals and literals absent from production", () => {
    expect(
      findSpecialCasing({
        testFiles: tests,
        addedProductionLines: new Map([
          ["src/f.ts", ['return "abc";', "return 1;"]],
        ]),
      }),
    ).toEqual([]);
  });

  it("reports long numbers and sorts the signals", () => {
    const signals = findSpecialCasing({
      testFiles: tests,
      addedProductionLines: new Map([
        ["src/z.ts", ["return 9876543;"]],
        ["src/a.ts", ['x = "unrelated value"', 'y = "secret-token-123"']],
      ]),
    });
    expect(
      signals.map((signal) => [signal.production_file, signal.literal]),
    ).toEqual([
      ["src/a.ts", "secret-token-123"],
      ["src/a.ts", "unrelated value"],
      ["src/z.ts", "9876543"],
    ]);
  });

  it("returns nothing without production lines", () => {
    expect(
      findSpecialCasing({ testFiles: tests, addedProductionLines: new Map() }),
    ).toEqual([]);
  });
});

describe("lock file", () => {
  it("round-trips through writeLock and readLock as canonical JSON", async () => {
    const cwd = project();
    const lock = await lockOf(cwd);
    const path = join(makeTempDir(), "verification", "test-lock.json");
    await writeLock(path, lock);
    const text = readFileSync(path, "utf8");
    const keys = Object.keys(JSON.parse(text) as object);
    expect(keys).toEqual([...keys].sort());
    expect(await readLock(path)).toEqual(lock);
  });

  it("rejects an invalid lock on write and on read with the tamper exit code", async () => {
    const dir = makeTempDir();
    const bad = { schema: "aidlc-test-lock/v1" } as unknown as TestLock;
    await expect(writeLock(join(dir, "x.json"), bad)).rejects.toThrow(
      /invalid test lock/,
    );
    writeFileSync(join(dir, "bad.json"), "{}");
    await expect(readLock(join(dir, "bad.json"))).rejects.toMatchObject({
      exitCode: 4,
    });
    writeFileSync(join(dir, "text.json"), "not json");
    await expect(readLock(join(dir, "text.json"))).rejects.toMatchObject({
      exitCode: 4,
    });
    await expect(readLock(join(dir, "missing.json"))).rejects.toMatchObject({
      exitCode: 4,
    });
  });

  it("gitSync helper sanity: the project fixture is a clean repository", () => {
    expect(gitSync(project(), "status", "--porcelain")).toBe("");
  });
});
