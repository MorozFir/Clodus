// EN: Tests of stories suite-after-integrate (AC-1, AC-2) and suite-skip-human-only (AC-1..AC-3): `aidlc-git integrate`
// EN: runs the configured suite on the merge in the topic worktree, keeps the merge and records the result when it
// EN: passes, returns the topic branch to the pre-merge commit when it fails, and accepts `--skip-suite` only with a
// EN: reason and only outside a worker process. Temporary repositories with real git; the suite commands are node probes.
// RU: Тесты историй suite-after-integrate (AC-1, AC-2) и suite-skip-human-only (AC-1..AC-3): `aidlc-git integrate`
// RU: выполняет настроенный набор проверок на слиянии в worktree topic, при успехе сохраняет слияние и записывает
// RU: результат, при ошибке возвращает ветку topic к коммиту до слияния, а `--skip-suite` принимает только с причиной и
// RU: только вне процесса рабочего. Временные репозитории с настоящим git; команды набора - пробы node.
import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INTENT_ID,
  WORK_BRANCH,
  hasBranch,
  headOf,
  makeWorkEnv,
  parentsOf,
  parseSingleJson,
  porcelain,
  runGitCli,
  worktreeOf,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";
import {
  TERMINAL_ENV,
  makeSuiteProbe,
  resultFileOf,
  suiteConfigLines,
  type SuiteProbe,
} from "../suite/test-helpers.js";

afterEach(cleanupTempDirs);

const REASON = "bench/search fails on main as well; tracked separately";

function suiteEnv(commands: readonly (readonly string[])[]): WorkEnv {
  return makeWorkEnv({ configExtra: suiteConfigLines(commands) });
}

function runIntegrate(
  env: WorkEnv,
  extra: readonly string[] = [],
  vars: NodeJS.ProcessEnv = TERMINAL_ENV,
): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID, ...extra],
    vars,
    env.deps,
  );
}

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

function isWorkRemoved(env: WorkEnv): boolean {
  return (
    !existsSync(env.workDir) &&
    worktreeOf(env.repo, WORK_BRANCH) === undefined &&
    !hasBranch(env.repo, WORK_BRANCH)
  );
}

function isIntact(env: WorkEnv): boolean {
  return (
    existsSync(env.workDir) &&
    worktreeOf(env.repo, WORK_BRANCH) === env.workDir &&
    hasBranch(env.repo, WORK_BRANCH)
  );
}

// EN: Content of the result file of `commit`; `undefined` when the file does not exist.
// RU: Содержимое файла результата `commit`; `undefined`, если файла нет.
function recordedResult(
  env: WorkEnv,
  commit: string,
): Record<string, unknown> | undefined {
  const file = resultFileOf(env.repo, commit);
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>)
    : undefined;
}

// EN: Nothing merged and nothing removed: the topic tip, the bolt worktree and branch are as before, no suite call.
// RU: Ничего не слито и не удалено: вершина topic, worktree и ветка болта как прежде, вызовов набора нет.
function expectUntouched(env: WorkEnv, probe: SuiteProbe): void {
  expect(headOf(env.topicDir)).toBe(env.preMerge);
  expect(porcelain(env.topicDir)).toBe("");
  expect(isIntact(env)).toBe(true);
  expect(probe.calls()).toEqual([]);
}

describe("integrate runs the suite on the merge", () => {
  it("suite-after-integrate AC-1 passing suite keeps the merge, removes the bolt worktree and branch and records the result", async () => {
    const probe = makeSuiteProbe();
    const commands = [probe.command("first"), probe.command("second")];
    const env = suiteEnv(commands);
    const run = await runIntegrate(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
    const result = resultOf(run);
    const merge = String(result["merge_commit"]);
    expect(headOf(env.topicDir)).toBe(merge);
    expect(parentsOf(env.topicDir, merge)).toEqual([env.preMerge, env.workTip]);
    expect(isWorkRemoved(env)).toBe(true);
    const calls = probe.calls();
    expect(calls.map((call) => call.label)).toEqual(["first", "second"]);
    for (const call of calls) {
      expect(call.cwd).toBe(env.topicDir);
      expect(call.head).toBe(merge);
    }
    expect(result["suite"]).toMatchObject({ status: "passed", commit: merge });
    expect(
      typeof (result["suite"] as Record<string, unknown> | undefined)?.[
        "duration_ms"
      ],
    ).toBe("number");
    const recorded = recordedResult(env, merge);
    expect(recorded).toMatchObject({
      commit: merge,
      commands,
      status: "passed",
    });
    expect(typeof recorded?.["duration_ms"]).toBe("number");
    expect(Number.isNaN(Date.parse(String(recorded?.["finished_at"])))).toBe(
      false,
    );
  });

  it("suite-after-integrate AC-2 failing suite rolls back the topic branch to the pre-merge commit, keeps the bolt worktree and branch and exits 3 naming the failed command", async () => {
    const probe = makeSuiteProbe();
    const failing = probe.command("suite-step-fails", 1);
    const env = suiteEnv([
      probe.command("first"),
      failing,
      probe.command("never-runs"),
    ]);
    const run = await runIntegrate(env);
    expect(run.code, run.err).toBe(3);
    expect(headOf(env.topicDir)).toBe(env.preMerge);
    expect(porcelain(env.topicDir)).toBe("");
    expect(isIntact(env)).toBe(true);
    expect(headOf(env.workDir)).toBe(env.workTip);
    expect(`${run.err}\n${run.out}`).toContain("suite-step-fails");
    const calls = probe.calls();
    expect(calls.map((call) => call.label)).toEqual([
      "first",
      "suite-step-fails",
    ]);
    expect(calls[0]?.head).not.toBe(env.preMerge);
    expect(parentsOf(env.repo, calls[0]?.head ?? "")).toEqual([
      env.preMerge,
      env.workTip,
    ]);
  });
});

describe("integrate --skip-suite", () => {
  it("suite-skip-human-only AC-1 skip with a reason from the terminal merges without running the suite and records the reason", async () => {
    const probe = makeSuiteProbe();
    const env = suiteEnv([probe.command("suite-step-fails", 1)]);
    const run = await runIntegrate(env, [
      "--skip-suite",
      "--reason",
      REASON,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const result = resultOf(run);
    const merge = String(result["merge_commit"]);
    expect(headOf(env.topicDir)).toBe(merge);
    expect(parentsOf(env.topicDir, merge)).toEqual([env.preMerge, env.workTip]);
    expect(isWorkRemoved(env)).toBe(true);
    expect(probe.calls()).toEqual([]);
    expect(result["suite"]).toMatchObject({
      status: "skipped",
      commit: merge,
      reason: REASON,
    });
    expect(recordedResult(env, merge)).toMatchObject({
      commit: merge,
      status: "skipped",
      reason: REASON,
    });
  });

  it.each([
    { label: "without --reason", extra: ["--skip-suite"] },
    {
      label: "with an empty --reason",
      extra: ["--skip-suite", "--reason", ""],
    },
    {
      label: "with a blank --reason",
      extra: ["--skip-suite", "--reason", "   "],
    },
  ])(
    "suite-skip-human-only AC-2 skip without a reason refuses $label and nothing is merged",
    async ({ extra }) => {
      const probe = makeSuiteProbe();
      const env = suiteEnv([probe.command("first")]);
      const run = await runIntegrate(env, extra);
      expect(run.err).not.toMatch(/Unknown option/i);
      expect([2, 3]).toContain(run.code);
      expect(run.err).toContain("--reason");
      expectUntouched(env, probe);
    },
  );

  it("suite-skip-human-only AC-3 skip under a worker marker refuses by itself with exit 3 and nothing is merged", async () => {
    const probe = makeSuiteProbe();
    const env = suiteEnv([probe.command("first")]);
    const run = await runIntegrate(env, ["--skip-suite", "--reason", REASON], {
      ...TERMINAL_ENV,
      AIDLC_ROLE: "worker",
    });
    expect(run.err).not.toMatch(/Unknown option/i);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("--skip-suite");
    expectUntouched(env, probe);
  });
});
