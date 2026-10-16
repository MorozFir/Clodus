// EN: Tests of the rerun of `aidlc-git integrate` after a completed integration (orca-provider-live-smoke EC-2, EC-3): the
// EN: record is committed in the topic branch and the work branch and worktree are gone, so the command reports the
// EN: target as already integrated and exits 0; without a record a missing work branch is still refused. Temporary
// EN: repositories with real git; the Orca double removes worktrees asynchronously like the live runtime.
// RU: Тесты повторного запуска `aidlc-git integrate` после завершенной интеграции (orca-provider-live-smoke EC-2, EC-3):
// RU: запись закоммичена в ветке topic, рабочая ветка и worktree удалены, поэтому команда сообщает, что цель уже
// RU: интегрирована, и завершается с кодом 0; без записи отсутствующая рабочая ветка по-прежнему отклоняется.
// RU: Временные репозитории с настоящим git; двойник Orca удаляет worktree асинхронно, как настоящая среда.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  BOLT_PATH,
  INCEPTION_BRANCH,
  INTENT_ID,
  REQUIREMENTS_PATH,
  WORK_BRANCH,
  gitBlockOf,
  hasBranch,
  headOf,
  localBranches,
  makeRealTempDir,
  makeWorkEnv,
  parseSingleJson,
  porcelain,
  runGitCli,
  worktreeList,
  worktreeOf,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";
import { FakeOrca } from "../worktree/test-helpers.js";
import type { GitCliDeps } from "../cli.js";

afterEach(cleanupTempDirs);

type Target = "bolt" | "inception";

function runIntegrate(
  env: WorkEnv,
  target: Target,
  extra: readonly string[] = [],
  deps: GitCliDeps = env.deps,
): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    [
      "integrate",
      "--intent",
      INTENT_ID,
      ...(target === "bolt" ? ["--bolt", BOLT_ID] : ["--stage", "inception"]),
      ...extra,
    ],
    {},
    deps,
  );
}

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

function shapeOf(env: WorkEnv): {
  branches: string[];
  worktrees: string[];
  head: string;
} {
  return {
    branches: localBranches(env.repo),
    worktrees: worktreeList(env.repo).map((entry) => entry.path),
    head: headOf(env.topicDir),
  };
}

// EN: Integrates `target`, runs the command twice more and checks the rerun: exit 0, the already integrated result and
// EN: an unchanged repository.
// RU: Интегрирует `target`, запускает команду еще дважды и проверяет повтор: код 0, результат already integrated и
// RU: неизменный репозиторий.
async function expectRerun(target: Target, branch: string): Promise<void> {
  const env = makeWorkEnv();
  const first = await runIntegrate(env, target, ["--json"]);
  expect(first.code, first.err).toBe(0);
  const merge = resultOf(first)["merge_commit"];
  expect(hasBranch(env.repo, branch)).toBe(false);
  const before = shapeOf(env);

  const second = await runIntegrate(env, target, ["--json"]);

  expect(second.code, second.err).toBe(0);
  expect(parseSingleJson(second.out)).toMatchObject({ ok: true });
  expect(resultOf(second)).toMatchObject({
    integrated_commit: merge,
    record_commit: null,
    removed: true,
    paths: [],
  });
  expect(shapeOf(env)).toEqual(before);
  expect(porcelain(env.topicDir)).toBe("");

  const third = await runIntegrate(env, target);
  expect(third.code, third.err).toBe(0);
  expect(third.out + third.err).toMatch(/already (integrated|merged)/);
  expect(shapeOf(env)).toEqual(before);
}

describe("the rerun after a completed integration", () => {
  it("orca-provider-live-smoke#EC-2 rerun of a completed bolt integration exits 0 as already integrated", async () => {
    await expectRerun("bolt", WORK_BRANCH);
  });

  it("orca-provider-live-smoke#EC-2 rerun of a completed stage integration exits 0 as already integrated", async () => {
    await expectRerun("inception", INCEPTION_BRANCH);
  });

  it("orca-provider-live-smoke#EC-2 rerun of a completed bolt integration keeps the record of the first run", async () => {
    const env = makeWorkEnv();
    const first = await runIntegrate(env, "bolt", ["--json"]);
    expect(first.code, first.err).toBe(0);
    const record = gitBlockOf(join(env.topicDir, BOLT_PATH));
    const second = await runIntegrate(env, "bolt", ["--json"]);
    expect(second.code, second.err).toBe(0);
    expect(gitBlockOf(join(env.topicDir, BOLT_PATH))).toEqual(record);
    expect(record["integrated_commit"]).toBe(resultOf(first)["merge_commit"]);
  });

  it("orca-provider-live-smoke#EC-2 rerun of a completed stage integration keeps the stage record", async () => {
    const env = makeWorkEnv();
    const first = await runIntegrate(env, "inception", ["--json"]);
    expect(first.code, first.err).toBe(0);
    const second = await runIntegrate(env, "inception", ["--json"]);
    expect(second.code, second.err).toBe(0);
    expect(
      gitBlockOf(join(env.topicDir, REQUIREMENTS_PATH))[
        "inception_integrated_commit"
      ],
    ).toBe(resultOf(first)["merge_commit"]);
  });
});

describe("integrate with an asynchronous Orca removal", () => {
  async function expectAsyncRemoval(keepsBranch: boolean): Promise<void> {
    const env = makeWorkEnv({ provider: "orca" });
    const orca = new FakeOrca({
      repo: env.repo,
      root: makeRealTempDir("aidlc-orca-"),
      removal: { delayMs: 300, keepsBranch },
    });
    const result = await runIntegrate(env, "bolt", ["--json"], {
      ...env.deps,
      orca,
    });
    expect(result.code, result.err).toBe(0);
    expect(orca.removed).toEqual([env.workDir]);
    // EN: The command returns after the removal: the worktree and the branch are gone before the double settles.
    // RU: Команда возвращается после удаления: worktree и ветки нет еще до завершения двойника.
    expect(existsSync(env.workDir)).toBe(false);
    expect(worktreeOf(env.repo, WORK_BRANCH)).toBeUndefined();
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(false);
    await orca.settled();
    expect(resultOf(result)).toMatchObject({ removed: true });
    expect(gitBlockOf(join(env.topicDir, BOLT_PATH))["integrated_commit"]).toBe(
      resultOf(result)["merge_commit"],
    );
  }

  it("orca-provider-live-smoke#EC-2 integrate with an asynchronous Orca removal completes with exit 0", async () => {
    await expectAsyncRemoval(false);
  });

  it("orca-provider-live-smoke#EC-2 integrate with an asynchronous Orca removal that leaves the branch completes with exit 0", async () => {
    await expectAsyncRemoval(true);
  });
});

describe("a missing work branch without a recorded integration", () => {
  it("orca-provider-live-smoke#EC-3 missing work branch without a recorded integration still exits 3", async () => {
    const env = makeWorkEnv();
    gitSync(env.repo, "worktree", "remove", "--force", env.workDir);
    gitSync(env.repo, "branch", "-D", WORK_BRANCH);
    const before = shapeOf(env);
    const result = await runIntegrate(env, "bolt");
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("does not exist; nothing merged");
    expect(result.err).toContain(WORK_BRANCH);
    expect(shapeOf(env)).toEqual(before);
  });
});
