// EN: Tests of story suite-before-finish (AC-1..AC-3): `aidlc-git intent finish` reuses a passing suite result of the
// EN: topic tip, runs the suite when the tip has no passing result and refuses the finish when it fails; a result of an
// EN: older commit is never taken for the tip. Temporary repositories with real git; the suite commands are node probes.
// RU: Тесты истории suite-before-finish (AC-1..AC-3): `aidlc-git intent finish` использует успешный результат набора
// RU: проверок для вершины topic, запускает набор, если у вершины нет успешного результата, и отказывает в завершении
// RU: при ошибке; результат более старого коммита никогда не принимается за результат вершины. Временные репозитории с
// RU: настоящим git; команды набора - пробы node.
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  MERGE_REQUEST_PATH,
  assertProperty,
  completeTopic,
  headOf,
  makeDeliveryEnv,
  makeRealTempDir,
  runGitCli,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
} from "../test-helpers.js";
import {
  readSuiteResult,
  writeSuiteResult,
  type SuiteResult,
  type SuiteStatus,
} from "../suite/results.js";
import {
  TERMINAL_ENV,
  makeSuiteProbe,
  resultFileOf,
  suiteConfigLines,
} from "../suite/test-helpers.js";

afterEach(cleanupTempDirs);

const FINISHED_AT = "2026-11-06T12:00:00.000Z";

// EN: A complete intent on the topic branch whose `git.yaml` configures `commands` as the suite.
// RU: Завершенный интент в ветке topic, чей `git.yaml` задает `commands` как набор проверок.
function completeSuiteEnv(
  commands: readonly (readonly string[])[],
): DeliveryEnv {
  const env = makeDeliveryEnv({ configExtra: suiteConfigLines(commands) });
  completeTopic(env);
  return env;
}

function runFinish(env: DeliveryEnv): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["intent", "finish", INTENT_ID],
    TERMINAL_ENV,
    env.deps,
  );
}

const mergeRequestFile = (env: DeliveryEnv): string =>
  join(env.topicDir, MERGE_REQUEST_PATH);

// EN: Writes a result file of `commit` in the layout of the plan, as an earlier run of the suite left it.
// RU: Записывает файл результата `commit` в раскладке плана, как его оставил прежний запуск набора.
function recordResult(
  env: DeliveryEnv,
  commit: string,
  commands: readonly (readonly string[])[],
  status: SuiteStatus,
  extra: Partial<SuiteResult> = {},
): void {
  const file = resultFileOf(env.topicDir, commit);
  mkdirSync(dirname(file), { recursive: true });
  const result: SuiteResult = {
    commit,
    commands,
    status,
    finished_at: FINISHED_AT,
    duration_ms: 1200,
    ...extra,
  };
  writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
}

describe("intent finish and the suite result of the tip", () => {
  it("suite-before-finish AC-1 passing result of the tip skips the run", async () => {
    const probe = makeSuiteProbe();
    const commands = [probe.command("suite-step-fails", 1)];
    const env = completeSuiteEnv(commands);
    const tip = headOf(env.topicDir);
    recordResult(env, tip, commands, "passed");
    const run = await runFinish(env);
    expect(run.code, run.err).toBe(0);
    expect(probe.calls()).toEqual([]);
    expect(existsSync(mergeRequestFile(env))).toBe(true);
    expect(headOf(env.topicDir)).toBe(tip);
  });

  it("suite-before-finish AC-1 a second finish of the same tip reuses the passing result of the first and starts no run", async () => {
    const probe = makeSuiteProbe();
    const env = completeSuiteEnv([probe.command("first")]);
    const tip = headOf(env.topicDir);
    const first = await runFinish(env);
    expect(first.code, first.err).toBe(0);
    expect(probe.calls()).toHaveLength(1);
    rmSync(mergeRequestFile(env), { force: true });
    const second = await runFinish(env);
    expect(second.code, second.err).toBe(0);
    expect(probe.calls()).toHaveLength(1);
    expect(existsSync(mergeRequestFile(env))).toBe(true);
    expect(headOf(env.topicDir)).toBe(tip);
  });

  it("suite-before-finish AC-2 no result runs the suite on the tip and a passing run lets the finish complete", async () => {
    const probe = makeSuiteProbe();
    const env = completeSuiteEnv([
      probe.command("first"),
      probe.command("second"),
    ]);
    const tip = headOf(env.topicDir);
    const run = await runFinish(env);
    expect(run.code, run.err).toBe(0);
    const calls = probe.calls();
    expect(calls.map((call) => call.label)).toEqual(["first", "second"]);
    for (const call of calls) {
      expect(call.cwd).toBe(env.topicDir);
      expect(call.head).toBe(tip);
    }
    expect(existsSync(mergeRequestFile(env))).toBe(true);
  });

  it("suite-before-finish AC-2 no result runs the suite and a failure refuses", async () => {
    const probe = makeSuiteProbe();
    const env = completeSuiteEnv([
      probe.command("first"),
      probe.command("suite-step-fails", 1),
      probe.command("never-runs"),
    ]);
    const tip = headOf(env.topicDir);
    const run = await runFinish(env);
    expect(run.code, run.err).toBe(3);
    expect(`${run.err}\n${run.out}`).toContain("suite-step-fails");
    expect(probe.calls().map((call) => call.label)).toEqual([
      "first",
      "suite-step-fails",
    ]);
    expect(existsSync(mergeRequestFile(env))).toBe(false);
    expect(headOf(env.topicDir)).toBe(tip);
  });

  it.each([
    { status: "skipped" as const, extra: { reason: "skipped at integrate" } },
    {
      status: "failed" as const,
      extra: { failed_command: ["make", "check"] },
    },
  ])(
    "suite-before-finish AC-2 a $status result of the tip is not a passing result: the suite runs and its failure refuses",
    async ({ status, extra }) => {
      const probe = makeSuiteProbe();
      const commands = [probe.command("suite-step-fails", 1)];
      const env = completeSuiteEnv(commands);
      const tip = headOf(env.topicDir);
      recordResult(env, tip, commands, status, extra);
      const run = await runFinish(env);
      expect(run.code, run.err).toBe(3);
      expect(probe.calls().map((call) => call.head)).toEqual([tip]);
      expect(existsSync(mergeRequestFile(env))).toBe(false);
    },
  );

  it("suite-before-finish AC-3 result of an older commit is ignored", async () => {
    const probe = makeSuiteProbe();
    const commands = [probe.command("suite-step-fails", 1)];
    const env = completeSuiteEnv(commands);
    const older = headOf(env.topicDir);
    recordResult(env, older, commands, "passed");
    const tip = writeAndCommit(env.topicDir, {
      "src/after.ts": "export const after = 1;\n",
    });
    expect(tip).not.toBe(older);
    const run = await runFinish(env);
    expect(run.code, run.err).toBe(3);
    expect(probe.calls().map((call) => call.head)).toEqual([tip]);
    expect(existsSync(mergeRequestFile(env))).toBe(false);
  });
});

describe("suite results of a commit", () => {
  const hex40 = fc
    .array(fc.constantFrom(..."0123456789abcdef".split("")), {
      minLength: 40,
      maxLength: 40,
    })
    .map((chars) => chars.join(""));

  function resultFor(commit: string, status: SuiteStatus): SuiteResult {
    return {
      commit,
      commands: [["make", "check"]],
      status,
      finished_at: FINISHED_AT,
      duration_ms: 10,
    };
  }

  it("suite-before-finish AC-3 a written result is read back for exactly its commit", async () => {
    const commonDir = makeRealTempDir("aidlc-suite-common-");
    const commit = "0123456789abcdef0123456789abcdef01234567";
    const written = resultFor(commit, "passed");
    const path = await writeSuiteResult(commonDir, written);
    expect(path).toBe(
      join(commonDir, "aidlc", "suite-results", `${commit}.json`),
    );
    expect(await readSuiteResult(commonDir, commit)).toEqual(written);
  });

  it("suite-before-finish AC-3 property: the result of a recorded commit is never returned for a tip that differs from it", async () => {
    const commonDir = makeRealTempDir("aidlc-suite-common-");
    await assertProperty(
      fc.asyncProperty(
        hex40,
        hex40,
        fc.constantFrom<SuiteStatus>("passed", "failed", "skipped"),
        async (recorded, tip, status) => {
          fc.pre(recorded !== tip);
          const written = resultFor(recorded, status);
          await writeSuiteResult(commonDir, written);
          expect(await readSuiteResult(commonDir, recorded)).toEqual(written);
          const read = await readSuiteResult(commonDir, tip);
          expect(read?.commit === recorded).toBe(false);
          expect(read === undefined || read.commit === tip).toBe(true);
        },
      ),
      { numRuns: 60 },
    );
  });

  it.each([
    {
      label: "an abbreviated id",
      tip: (commit: string) => commit.slice(0, 12),
    },
    { label: "a path through the id", tip: (commit: string) => `${commit}/..` },
  ])(
    "suite-before-finish AC-3 $label of a recorded commit does not return its result",
    async ({ tip }) => {
      const commonDir = makeRealTempDir("aidlc-suite-common-");
      const commit = "89abcdef0123456789abcdef0123456789abcdef";
      await writeSuiteResult(commonDir, resultFor(commit, "passed"));
      const read = await readSuiteResult(commonDir, tip(commit)).catch(
        (error: unknown) => {
          expect((error as Error).name).not.toBe("NotImplementedError");
          return undefined;
        },
      );
      expect(read).toBeUndefined();
    },
  );
});
