// EN: Repro tests of round 3 for the upstream lock epoch: removal of a file that the work tree took in from the base
// EN: branch before epoch 1 and the base branch deleted later (f-60f1db440d1f).
// RU: Репро-тесты раунда 3 для эпохи блокировки upstream: удаление файла, который рабочее дерево приняло из базовой
// RU: ветки до эпохи 1 и который базовая ветка удалила позже (f-60f1db440d1f).
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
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

const Y = "y.test.ts";

describe("createUpstreamLock file taken in before epoch 1", () => {
  it("accepts the removal of a file merged from the base branch before the first lock and deleted by the base branch later", async () => {
    const cwd = makeRepo(BASE);
    const base = gitSync(cwd, "rev-parse", "HEAD");
    gitSync(cwd, "checkout", "-q", "-b", REF, base);
    writeFiles(cwd, { [Y]: source(["from upstream"]) });
    gitSync(cwd, "add", "-A");
    gitSync(cwd, "commit", "-q", "-m", "upstream adds y");
    gitSync(cwd, "rm", "-q", Y);
    gitSync(cwd, "commit", "-q", "-m", "upstream deletes y");
    const deleted = gitSync(cwd, "rev-parse", "HEAD");
    gitSync(cwd, "checkout", "-q", "main");
    // EN: The work tree takes y in before epoch 1, so epoch 1 locks it and no upstream entry lists it.
    // RU: Рабочее дерево принимает y до эпохи 1, поэтому эпоха 1 блокирует его, а запись upstream его не содержит.
    writeFiles(cwd, { [Y]: source(["from upstream"]) });
    const epoch1 = await lockOf(cwd);
    expect(Object.keys(epoch1.files)).toContain(Y);
    rmSync(join(cwd, Y));
    // EN: A refusal is captured so that it fails the assertion below instead of escaping the test.
    // RU: Отказ перехватывается, чтобы провалить проверку ниже, а не выйти за пределы теста.
    const outcome = await createUpstreamLock(
      options(cwd, epoch1, deleted, base),
    ).catch((error: unknown) => error);
    expect(outcome).not.toBeInstanceOf(Error);
    const epoch2 = outcome as TestLock;
    expect(epoch2.epoch).toBe(2);
    expect(Object.keys(epoch2.files)).toEqual(["a.test.ts", "b.test.ts"]);
    expect(epoch2.amendments.at(-1)?.files).toEqual([Y]);
  });

  it("still refuses a removed bolt-authored file that never appears in the ref history", async () => {
    const cwd = makeRepo(BASE);
    const base = gitSync(cwd, "rev-parse", "HEAD");
    writeFiles(cwd, { "bolt.test.ts": source(["mine"]) });
    gitSync(cwd, "add", "-A");
    gitSync(cwd, "commit", "-q", "-m", "bolt tests");
    const epoch1 = await lockOf(cwd);
    const commit = branchUp(cwd, base);
    rmSync(join(cwd, "bolt.test.ts"));
    let violations: readonly string[] = [];
    try {
      await createUpstreamLock(options(cwd, epoch1, commit, base));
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
