// EN: Tests of the upstream lock epoch (story upstream-lock-epoch, AC-1..AC-3, AC-6): createUpstreamLock, the lock
// EN: validators, the tamper check and a later extension, on a temporary git repository that simulates a merge.
// RU: Тесты эпохи блокировки upstream (история upstream-lock-epoch, AC-1..AC-3, AC-6): createUpstreamLock, проверки
// RU: блокировки, проверка подмены и последующее расширение, на временном git-репозитории, имитирующем слияние.
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { sha256Hex } from "../../shared/hash.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  checkTamper,
  createLock,
  createUpstreamLock,
  LockRefusedError,
  validateTestLock,
} from "./lock.js";
import {
  checkSchema,
  makeEffective,
  makeProfile,
  readSchema,
} from "./test-helpers.js";
import type { EffectiveConfig, GateReport, TestLock } from "./types.js";

afterEach(cleanupTempDirs);

const NOW = (): Date => new Date("2026-10-11T10:00:00.000Z");
const TEST_GLOBS = ["**/*.test.ts"];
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
const REF = "up";

function config(): EffectiveConfig {
  const base = makeProfile();
  return makeEffective({
    profile_config: makeProfile({
      test_globs: TEST_GLOBS,
      commands: { ...base.commands, list: null },
    }),
  });
}

// EN: A test file with the given tests, each with `asserts` assertions.
// RU: Файл тестов с заданными тестами, в каждом `asserts` утверждений.
function source(names: readonly string[], asserts = 1): string {
  const body = Array.from(
    { length: asserts },
    (_, i) => `expect(${String(i + 1)}).toBe(${String(i + 1)});`,
  ).join(" ");
  return names.map((name) => `it("${name}", () => { ${body} });\n`).join("");
}

const BASE = {
  "a.test.ts": source(["one"], 2),
  "b.test.ts": source(["beta"]),
  "c.test.ts": source(["gamma"]),
};

type Change = string | Buffer | null;

interface Fixture {
  readonly cwd: string;
  readonly previous: TestLock;
  readonly commit: string;
}

// EN: A repository with the base tests locked as epoch 1.
// RU: Репозиторий, в котором базовые тесты заблокированы как эпоха 1.
async function locked(): Promise<{ cwd: string; previous: TestLock }> {
  const cwd = makeRepo(BASE);
  const previous = await createLock({
    cwd,
    bolt: "b1",
    config: config(),
    redReport: RED,
    now: NOW,
    timeoutMs: 15_000,
  });
  return { cwd, previous };
}

function apply(cwd: string, changes: Record<string, Change>): void {
  for (const [path, content] of Object.entries(changes)) {
    if (content === null) {
      rmSync(join(cwd, path), { force: true });
    } else if (typeof content === "string") {
      writeFiles(cwd, { [path]: content });
    } else {
      writeFiles(cwd, { [path]: "" });
      writeFileSync(join(cwd, path), content);
    }
  }
}

// EN: Commits `upstream` changes on a branch `up`, returns to main and simulates the merge by writing `merged`.
// RU: Коммитит изменения `upstream` в ветке `up`, возвращается в main и имитирует слияние записью `merged`.
async function mergeFixture(
  upstream: Record<string, Change>,
  merged: Record<string, Change> = upstream,
): Promise<Fixture> {
  const { cwd, previous } = await locked();
  gitSync(cwd, "checkout", "-q", "-b", REF);
  apply(cwd, upstream);
  gitSync(cwd, "add", "-A");
  gitSync(cwd, "commit", "-q", "--allow-empty", "-m", "upstream");
  const commit = gitSync(cwd, "rev-parse", "HEAD");
  gitSync(cwd, "checkout", "-q", "main");
  apply(cwd, merged);
  return { cwd, previous, commit };
}

function run(fixture: Fixture): Promise<TestLock> {
  return createUpstreamLock({
    cwd: fixture.cwd,
    bolt: "b1",
    config: config(),
    previous: fixture.previous,
    ref: REF,
    commit: fixture.commit,
    approvedBy: "hana",
    now: NOW,
    timeoutMs: 15_000,
  });
}

async function violationsOf(fixture: Fixture): Promise<readonly string[]> {
  try {
    await run(fixture);
  } catch (error) {
    if (error instanceof LockRefusedError) {
      expect(error.exitCode).toBe(3);
      return error.violations;
    }
    throw error;
  }
  throw new Error("the command was expected to be refused");
}

describe("createUpstreamLock", () => {
  it("accepts added, modified and removed files equal to the ref and records the upstream entry", async () => {
    const change = {
      "0-new.test.ts": source(["fresh"]),
      "a.test.ts": source(["one", "two"], 2),
      "b.test.ts": null,
    };
    const fixture = await mergeFixture(change);
    const lock = await run(fixture);
    expect(lock.epoch).toBe(2);
    expect(lock.created).toBe("2026-10-11T10:00:00.000Z");
    expect(lock.test_globs).toEqual(TEST_GLOBS);
    expect(lock.amendments).toEqual([
      {
        epoch: 2,
        kind: "upstream",
        ref: REF,
        commit: fixture.commit,
        approved_by: "hana",
        files: ["0-new.test.ts", "a.test.ts", "b.test.ts"],
      },
    ]);
    expect(Object.keys(lock.files)).toEqual([
      "0-new.test.ts",
      "a.test.ts",
      "c.test.ts",
    ]);
    expect(lock.files["a.test.ts"]?.sha256).toBe(
      sha256Hex(Buffer.from(change["a.test.ts"])),
    );
    expect(lock.files["a.test.ts"]?.tests).toEqual(["one", "two"]);
    expect(lock.files["0-new.test.ts"]?.tests).toEqual(["fresh"]);
    expect(lock.files["c.test.ts"]).toEqual(
      fixture.previous.files["c.test.ts"],
    );
    expect(await checkTamper(fixture.cwd, lock)).toEqual({
      ok: true,
      modified: [],
      added: [],
      removed: [],
    });
  });

  it("numbers the epoch after the previous one and keeps the earlier amendments", async () => {
    const fixture = await mergeFixture({ "0-new.test.ts": source(["fresh"]) });
    const earlier = {
      epoch: 2,
      kind: "extension" as const,
      findings: ["f-0123456789ab"],
      files: ["a.test.ts"],
    };
    const previous: TestLock = {
      ...fixture.previous,
      epoch: 3,
      amendments: [earlier, { ...earlier, epoch: 3 }],
    };
    const lock = await run({ ...fixture, previous });
    expect(lock.epoch).toBe(4);
    expect(lock.amendments).toHaveLength(3);
    expect(lock.amendments.slice(0, 2)).toEqual(previous.amendments);
    expect(lock.amendments[2]?.kind).toBe("upstream");
    expect(lock.amendments[2]?.epoch).toBe(4);
  });

  it("compares bytes of the file with the blob, not decoded text", async () => {
    const bytes = (last: number): Buffer =>
      Buffer.concat([
        Buffer.from(source(["raw"]) + "// "),
        Buffer.from([0xff, last]),
        Buffer.from("\n"),
      ]);
    const same = await mergeFixture({ "raw.test.ts": bytes(0xfe) });
    const lock = await run(same);
    expect(lock.amendments.at(-1)?.files).toEqual(["raw.test.ts"]);
    const other = await mergeFixture(
      { "raw.test.ts": bytes(0xfe) },
      { "raw.test.ts": bytes(0xfd) },
    );
    const violations = await violationsOf(other);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain("raw.test.ts");
    expect(violations[0]).toMatch(/differs from/);
  });

  it("accepts a hand-merged modified file that keeps every test, assertion and adds no skip marker", async () => {
    const fixture = await mergeFixture(
      { "a.test.ts": source(["one", "two"], 2) },
      { "a.test.ts": source(["one", "two", "three"], 2) },
    );
    const lock = await run(fixture);
    expect(lock.amendments.at(-1)?.files).toEqual(["a.test.ts"]);
    expect([...(lock.files["a.test.ts"]?.tests ?? [])].sort()).toEqual([
      "one",
      "three",
      "two",
    ]);
    expect(await checkTamper(fixture.cwd, lock)).toMatchObject({ ok: true });
  });

  it("refuses a hand-merged modified file that lost a locked test", async () => {
    const fixture = await mergeFixture(
      { "a.test.ts": source(["one", "two"], 2) },
      { "a.test.ts": source(["two"], 2) },
    );
    expect(await violationsOf(fixture)).toEqual([
      'a.test.ts: test removed "one"',
    ]);
  });

  it("refuses a hand-merged modified file with fewer assertions", async () => {
    const fixture = await mergeFixture(
      { "a.test.ts": source(["one", "two"], 2) },
      { "a.test.ts": source(["one"], 1) },
    );
    expect(await violationsOf(fixture)).toEqual([
      "a.test.ts: assertions decreased from 2 to 1",
    ]);
  });

  it("refuses a hand-merged modified file that gains a skip marker", async () => {
    const fixture = await mergeFixture(
      { "a.test.ts": source(["one", "two"], 2) },
      {
        "a.test.ts":
          'it.skip("one", () => { expect(1).toBe(1); expect(2).toBe(2); });\nit("two", () => { expect(1).toBe(1); expect(2).toBe(2); });\n',
      },
    );
    expect(await violationsOf(fixture)).toContain(
      "a.test.ts: skip markers increased from 0 to 1",
    );
  });

  it("refuses an added file absent from the ref with one message naming the file", async () => {
    const fixture = await mergeFixture(
      { "a.test.ts": source(["one"], 2) },
      { "a.test.ts": source(["one"], 2), "e.test.ts": source(["extra"]) },
    );
    const violations = await violationsOf(fixture);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain("e.test.ts");
    expect(violations[0]).toMatch(/absent from/);
  });

  it("refuses an added file whose content differs from the ref", async () => {
    const fixture = await mergeFixture(
      { "e.test.ts": source(["extra"]) },
      { "e.test.ts": source(["extra", "more"]) },
    );
    const violations = await violationsOf(fixture);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain("e.test.ts");
    expect(violations[0]).toMatch(/differs from/);
  });

  it("refuses a removed file that is present in the ref", async () => {
    // EN: The ref keeps b.test.ts and changes c.test.ts; the merge deletes b.test.ts by hand.
    // RU: Ref сохраняет b.test.ts и меняет c.test.ts; слияние удаляет b.test.ts вручную.
    const changed = source(["gamma", "ref"]);
    const real = await mergeFixture(
      { "c.test.ts": changed },
      { "c.test.ts": changed, "b.test.ts": null },
    );
    const violations = await violationsOf(real);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain("b.test.ts");
    expect(violations[0]).toMatch(/present in/);
  });

  it("refuses with exactly one message per refused file when several files are refused", async () => {
    const fixture = await mergeFixture(
      { "d.test.ts": source(["same"]), "c.test.ts": source(["gamma", "ref"]) },
      {
        "d.test.ts": source(["other"]),
        "e.test.ts": source(["extra"]),
        "b.test.ts": null,
        "c.test.ts": source(["gamma", "ref"]),
      },
    );
    const violations = await violationsOf(fixture);
    expect(violations).toHaveLength(3);
    expect(violations.filter((v) => v.startsWith("d.test.ts: "))).toHaveLength(
      1,
    );
    expect(violations.filter((v) => v.startsWith("e.test.ts: "))).toHaveLength(
      1,
    );
    expect(violations.filter((v) => v.startsWith("b.test.ts: "))).toHaveLength(
      1,
    );
  });

  it("refuses an empty change set with a nothing to re-lock message", async () => {
    const fixture = await mergeFixture({ "docs.txt": "x\n" });
    const violations = await violationsOf(fixture);
    expect(violations.join(" ")).toMatch(/nothing to re-lock/);
  });

  it("refuses with one violation per file for any non-empty set of added files absent from the ref", async () => {
    const { cwd, previous } = await locked();
    const commit = gitSync(cwd, "rev-parse", "HEAD");
    const fixture: Fixture = { cwd, previous, commit };
    const attempt = async (names: readonly string[]): Promise<void> => {
      const paths = names.map((name) => `${name}-new.test.ts`);
      apply(cwd, Object.fromEntries(paths.map((p) => [p, source(["added"])])));
      try {
        const violations = await violationsOf(fixture);
        expect(violations).toHaveLength(paths.length);
        for (const path of paths) {
          expect(
            violations.filter((v) => v.startsWith(`${path}: `)),
          ).toHaveLength(1);
        }
      } finally {
        apply(cwd, Object.fromEntries(paths.map((p) => [p, null])));
      }
    };
    await attempt(["x"]);
    await fc.assert(
      fc.asyncProperty(
        fc.uniqueArray(fc.stringMatching(/^[a-z]{1,6}$/), {
          minLength: 1,
          maxLength: 4,
        }),
        attempt,
      ),
      { numRuns: 5 },
    );
  });
});

describe("upstream entry in the lock", () => {
  const entry = {
    epoch: 2,
    kind: "upstream",
    ref: "origin/dev",
    commit: "a".repeat(40),
    approved_by: "hana",
    files: ["a.test.ts"],
  };
  const lock = {
    schema: "aidlc-test-lock/v1",
    bolt: "b1",
    epoch: 2,
    created: "2026-10-11T10:00:00.000Z",
    test_globs: TEST_GLOBS,
    files: {
      "a.test.ts": {
        sha256: "b".repeat(64),
        tests: ["one"],
        assertions: 1,
        skip_markers: 0,
      },
    },
    amendments: [entry],
  };

  it("validateTestLock accepts an upstream entry and keeps accepting the earlier kinds", () => {
    expect(validateTestLock(lock)).toEqual([]);
    expect(
      validateTestLock({
        ...lock,
        amendments: [
          { epoch: 2, kind: "extension", findings: [], files: [] },
          { ...entry, epoch: 3 },
        ],
        epoch: 3,
      }),
    ).toEqual([]);
    expect(
      validateTestLock({
        ...lock,
        amendments: [
          {
            epoch: 2,
            kind: "amendment",
            conflict: "c-1",
            approved_by: "h",
            files: [],
          },
        ],
      }),
    ).toEqual([]);
  });

  it("validateTestLock rejects an upstream entry without ref, commit or approved_by", () => {
    for (const key of ["ref", "commit", "approved_by"]) {
      const copy = Object.fromEntries(
        Object.entries(entry).filter(([name]) => name !== key),
      );
      const issues = validateTestLock({ ...lock, amendments: [copy] });
      expect(issues.length, key).toBeGreaterThan(0);
      expect(issues.join(" "), key).toContain(key);
    }
    const issues = validateTestLock({
      ...lock,
      amendments: [{ ...entry, ref: 5 }],
    });
    expect(issues.join(" ")).toContain("ref");
  });

  it("the JSON schema accepts the upstream entry with ref, commit and approved_by", () => {
    const schema = readSchema("test-lock");
    expect(checkSchema(schema, lock)).toEqual([]);
    const amendments = (
      schema.properties as Record<
        string,
        {
          items: {
            properties: Record<string, { enum?: string[]; type?: string }>;
          };
        }
      >
    ).amendments;
    const properties = amendments?.items.properties ?? {};
    expect(properties["kind"]?.enum).toContain("upstream");
    expect(properties["ref"]?.type).toBe("string");
    expect(properties["commit"]?.type).toBe("string");
  });

  it("an extension after an upstream epoch compares against the upstream snapshot", async () => {
    const fixture = await mergeFixture({
      "a.test.ts": source(["one", "merged"], 2),
    });
    const upstream = await run(fixture);
    const attempt = (names: readonly string[]): Promise<TestLock> => {
      writeFiles(fixture.cwd, { "a.test.ts": source(names, 2) });
      return createLock({
        cwd: fixture.cwd,
        bolt: "b1",
        config: config(),
        redReport: RED,
        previous: upstream,
        findings: ["f-0123456789ab"],
        now: NOW,
        timeoutMs: 15_000,
      });
    };
    await expect(attempt(["one"])).rejects.toMatchObject({
      violations: [
        'a.test.ts: test removed "merged"',
        "a.test.ts: assertions decreased from 4 to 2",
      ],
    });
    const extended = await attempt(["one", "merged", "later"]);
    expect(extended.epoch).toBe(3);
    expect(extended.amendments.map((item) => item.kind)).toEqual([
      "upstream",
      "extension",
    ]);
    expect(extended.amendments[0]).toEqual(upstream.amendments[0]);
    expect(extended.amendments[1]?.files).toEqual(["a.test.ts"]);
  });
});
