// EN: Repro tests of round 1 for the upstream lock epoch: the base commit rule for removed files (f-9b4874ce9c46),
// EN: unreadable ref blobs (f-f91503f6b390), ref-equal non-additive files (f-23e42f4d7bea), the JSON schema (f-cabf45b66395).
// RU: Репро-тесты раунда 1 для эпохи блокировки upstream: правило базового коммита для удаленных файлов (f-9b4874ce9c46),
// RU: нечитаемые blob ссылки (f-f91503f6b390), не добавляющие файлы, равные ссылке (f-23e42f4d7bea), JSON-схема (f-cabf45b66395).
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sha256Hex } from "../../shared/hash.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  createLock,
  createUpstreamLock,
  LockRefusedError,
  type CreateUpstreamLockOptions,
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
      test_globs: ["**/*.test.ts"],
      commands: { ...base.commands, list: null },
    }),
  });
}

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
};

function lockOf(cwd: string): Promise<TestLock> {
  return createLock({
    cwd,
    bolt: "b1",
    config: config(),
    redReport: RED,
    now: NOW,
    timeoutMs: 15_000,
  });
}

function options(
  cwd: string,
  previous: TestLock,
  commit: string,
  baseCommit?: string,
): CreateUpstreamLockOptions {
  const result = {
    cwd,
    bolt: "b1",
    config: config(),
    previous,
    ref: REF,
    commit,
    approvedBy: "hana",
    now: NOW,
    timeoutMs: 15_000,
    ...(baseCommit === undefined ? {} : { baseCommit }),
  };
  return result;
}

// EN: Commits an empty change on a branch `up` that starts at `from`, returns to main, returns the commit.
// RU: Коммитит пустое изменение в ветке `up`, начатой от `from`, возвращается в main, возвращает коммит.
function branchUp(cwd: string, from: string): string {
  gitSync(cwd, "checkout", "-q", "-b", REF, from);
  gitSync(cwd, "commit", "-q", "--allow-empty", "-m", "upstream");
  const commit = gitSync(cwd, "rev-parse", "HEAD");
  gitSync(cwd, "checkout", "-q", "main");
  return commit;
}

describe("createUpstreamLock base commit rule", () => {
  it("refuses a removed file that the bolt authored after the base commit and the ref never had", async () => {
    const cwd = makeRepo(BASE);
    const base = gitSync(cwd, "rev-parse", "HEAD");
    writeFiles(cwd, { "bolt.test.ts": source(["mine"]) });
    gitSync(cwd, "add", "-A");
    gitSync(cwd, "commit", "-q", "-m", "bolt tests");
    const previous = await lockOf(cwd);
    expect(Object.keys(previous.files)).toContain("bolt.test.ts");
    const commit = branchUp(cwd, base);
    rmSync(join(cwd, "bolt.test.ts"));
    let violations: readonly string[] = [];
    try {
      await createUpstreamLock(options(cwd, previous, commit, base));
    } catch (error) {
      if (!(error instanceof LockRefusedError)) {
        throw error;
      }
      expect(error.exitCode).toBe(3);
      violations = error.violations;
    }
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatch(/^bolt\.test\.ts: /);
    expect(violations[0]).toContain("base commit");
  });

  it("still accepts a removed file that exists at the base commit and is absent from the ref", async () => {
    const cwd = makeRepo(BASE);
    const base = gitSync(cwd, "rev-parse", "HEAD");
    const previous = await lockOf(cwd);
    gitSync(cwd, "checkout", "-q", "-b", REF, base);
    gitSync(cwd, "rm", "-q", "b.test.ts");
    gitSync(cwd, "commit", "-q", "-m", "upstream removes b");
    const commit = gitSync(cwd, "rev-parse", "HEAD");
    gitSync(cwd, "checkout", "-q", "main");
    rmSync(join(cwd, "b.test.ts"));
    const lock = await createUpstreamLock(options(cwd, previous, commit, base));
    expect(lock.epoch).toBe(2);
    expect(Object.keys(lock.files)).toEqual(["a.test.ts"]);
    expect(lock.amendments.at(-1)?.files).toEqual(["b.test.ts"]);
  });
});

describe("createUpstreamLock unreadable ref blob", () => {
  it("rejects instead of accepting a removal when the ref blob cannot be read", async () => {
    const cwd = makeRepo(BASE);
    const previous = await lockOf(cwd);
    const commit = branchUp(cwd, "main");
    const oid = gitSync(cwd, "rev-parse", `${commit}:b.test.ts`);
    rmSync(join(cwd, ".git", "objects", oid.slice(0, 2), oid.slice(2)), {
      force: true,
    });
    rmSync(join(cwd, "b.test.ts"));
    let outcome: "resolved" | "rejected" = "resolved";
    let violations: readonly string[] = [];
    try {
      await createUpstreamLock(options(cwd, previous, commit));
    } catch (error) {
      outcome = "rejected";
      if (error instanceof LockRefusedError) {
        violations = error.violations;
      }
    }
    expect(outcome).toBe("rejected");
    expect(violations.filter((item) => item.includes("absent from"))).toEqual(
      [],
    );
  });
});

describe("createUpstreamLock modified file equal to the ref", () => {
  it("accepts a non-additive modified file equal to the ref and snapshots the ref names", async () => {
    const cwd = makeRepo(BASE);
    const previous = await lockOf(cwd);
    const content = source(["other"], 1);
    gitSync(cwd, "checkout", "-q", "-b", REF);
    writeFiles(cwd, { "a.test.ts": content });
    gitSync(cwd, "add", "-A");
    gitSync(cwd, "commit", "-q", "-m", "upstream rewrites a");
    const commit = gitSync(cwd, "rev-parse", "HEAD");
    gitSync(cwd, "checkout", "-q", "main");
    writeFiles(cwd, { "a.test.ts": content });
    const lock = await createUpstreamLock(options(cwd, previous, commit));
    expect(lock.files["a.test.ts"]?.tests).toEqual(["other"]);
    expect(lock.files["a.test.ts"]?.assertions).toBe(1);
    expect(lock.files["a.test.ts"]?.sha256).toBe(
      sha256Hex(Buffer.from(content)),
    );
    expect(lock.amendments.at(-1)?.files).toEqual(["a.test.ts"]);
  });
});

describe("test-lock JSON schema for the upstream entry", () => {
  it("requires ref, commit and approved_by for an upstream entry", () => {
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
      test_globs: ["**/*.test.ts"],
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
    const schema = readSchema("test-lock");
    expect(checkSchema(schema, lock)).toEqual([]);
    // EN: The structural checker has no if/then, so the rule is read from the schema itself.
    // RU: Структурная проверка не знает if/then, поэтому правило читается из самой схемы.
    const items = (
      schema.properties as Record<
        string,
        {
          items: {
            if?: {
              properties?: Record<string, { const?: string }>;
              required?: string[];
            };
            then?: { required?: string[] };
          };
        }
      >
    ).amendments?.items;
    expect(items?.if?.properties?.["kind"]?.const).toBe("upstream");
    expect(items?.if?.required).toContain("kind");
    for (const key of ["ref", "commit", "approved_by"]) {
      expect(items?.then?.required, key).toContain(key);
    }
  });
});
