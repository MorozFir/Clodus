// EN: Repro tests of round 2 for the upstream lock epoch: a file brought by an earlier upstream epoch and later deleted by
// EN: the base branch (f-ad8b5b29f9e2, f-9652a394f548) and the error class of a git read failure (f-64ebc224d3b4).
// RU: Репро-тесты раунда 2 для эпохи блокировки upstream: файл, принесенный более ранней эпохой upstream и позже удаленный
// RU: базовой веткой (f-ad8b5b29f9e2, f-9652a394f548), и класс ошибки сбоя чтения git (f-64ebc224d3b4).
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GitError } from "../../shared/errors.js";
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
import { makeEffective, makeProfile } from "./test-helpers.js";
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

const X = "x.test.ts";

// EN: Builds branch `up` from `base`: one commit adds x.test.ts, the next one deletes it; returns both commits.
// RU: Строит ветку `up` от `base`: один коммит добавляет x.test.ts, следующий его удаляет; возвращает оба коммита.
function branchAddThenDelete(
  cwd: string,
  base: string,
): { added: string; deleted: string } {
  gitSync(cwd, "checkout", "-q", "-b", REF, base);
  writeFiles(cwd, { [X]: source(["from upstream"]) });
  gitSync(cwd, "add", "-A");
  gitSync(cwd, "commit", "-q", "-m", "upstream adds x");
  const added = gitSync(cwd, "rev-parse", "HEAD");
  gitSync(cwd, "rm", "-q", X);
  gitSync(cwd, "commit", "-q", "-m", "upstream deletes x");
  const deleted = gitSync(cwd, "rev-parse", "HEAD");
  gitSync(cwd, "checkout", "-q", "main");
  return { added, deleted };
}

describe("createUpstreamLock file brought by an earlier upstream epoch", () => {
  it("accepts the removal of a file that an earlier upstream entry listed and the base branch deleted later", async () => {
    const cwd = makeRepo(BASE);
    const base = gitSync(cwd, "rev-parse", "HEAD");
    const epoch1 = await lockOf(cwd);
    const { added, deleted } = branchAddThenDelete(cwd, base);
    writeFiles(cwd, { [X]: source(["from upstream"]) });
    const epoch2 = await createUpstreamLock(options(cwd, epoch1, added, base));
    expect(epoch2.epoch).toBe(2);
    expect(epoch2.amendments.at(-1)?.files).toEqual([X]);
    rmSync(join(cwd, X));
    // EN: A refusal is captured so that it fails the assertion below instead of escaping the test.
    // RU: Отказ перехватывается, чтобы провалить проверку ниже, а не выйти за пределы теста.
    const outcome = await createUpstreamLock(
      options(cwd, epoch2, deleted, base),
    ).catch((error: unknown) => error);
    expect(outcome).not.toBeInstanceOf(Error);
    const epoch3 = outcome as TestLock;
    expect(epoch3.epoch).toBe(3);
    expect(Object.keys(epoch3.files)).toEqual(["a.test.ts", "b.test.ts"]);
    expect(epoch3.amendments.at(-1)?.files).toEqual([X]);
  });

  it("still refuses a removed bolt-authored file that no upstream entry listed", async () => {
    const cwd = makeRepo(BASE);
    const base = gitSync(cwd, "rev-parse", "HEAD");
    writeFiles(cwd, { "bolt.test.ts": source(["mine"]) });
    gitSync(cwd, "add", "-A");
    gitSync(cwd, "commit", "-q", "-m", "bolt tests");
    const epoch1 = await lockOf(cwd);
    const { added } = branchAddThenDelete(cwd, base);
    writeFiles(cwd, { [X]: source(["from upstream"]) });
    const epoch2 = await createUpstreamLock(options(cwd, epoch1, added, base));
    rmSync(join(cwd, "bolt.test.ts"));
    let violations: readonly string[] = [];
    try {
      await createUpstreamLock(options(cwd, epoch2, added, base));
    } catch (error) {
      if (!(error instanceof LockRefusedError)) {
        throw error;
      }
      violations = error.violations;
    }
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatch(/^bolt\.test\.ts: /);
    expect(violations[0]).toContain("base commit");
  });
});

describe("createUpstreamLock git read failure", () => {
  it("rejects with a GitError when the ref blob cannot be read", async () => {
    const cwd = makeRepo(BASE);
    const previous = await lockOf(cwd);
    const commit = branchUp(cwd, "main");
    const oid = gitSync(cwd, "rev-parse", `${commit}:b.test.ts`);
    rmSync(join(cwd, ".git", "objects", oid.slice(0, 2), oid.slice(2)), {
      force: true,
    });
    rmSync(join(cwd, "b.test.ts"));
    let caught: unknown = null;
    try {
      await createUpstreamLock(options(cwd, previous, commit));
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(GitError);
  });
});
