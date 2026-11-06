// EN: Tests of story suite-after-integrate (AC-1..AC-4) at the level of the runner `runSuite`: order and directory of the
// EN: commands, the stop at the first failure, the wait on the shared test-run lock and the command timeout of
// EN: `verification.yaml`. Temporary repositories; the commands are node probe scripts.
// RU: Тесты истории suite-after-integrate (AC-1..AC-4) на уровне запуска `runSuite`: порядок и каталог команд, остановка
// RU: на первой ошибке, ожидание общей блокировки тестовых запусков и таймаут команд из `verification.yaml`. Временные
// RU: репозитории; команды - пробные скрипты node.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeRepo } from "../../shared/test-helpers.js";
import { withTestRunLock } from "../../run/scheduler/test-lock.js";
import { makeRealTempDir } from "../test-helpers.js";
import { runSuite, type SuiteRun } from "./suite.js";
import {
  TERMINAL_ENV,
  commonDirOf,
  isAlive,
  makeSuiteProbe,
  sleep,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: A repository whose path is resolved, so it compares with `process.cwd()` of the probe.
// RU: Репозиторий с разрешенным путем, чтобы он сравнивался с `process.cwd()` пробы.
function makeWorkTree(files: Record<string, string> = {}): string {
  return realpathSync(makeRepo(files));
}

// EN: Environment of a run without an inherited command timeout.
// RU: Окружение запуска без унаследованного таймаута команд.
const NO_TIMEOUT_ENV = { ...TERMINAL_ENV, AIDLC_GATE_COMMAND_TIMEOUT_MS: "" };

describe("runSuite commands", () => {
  it("suite-after-integrate AC-1 runs every command in order in the directory, passes the arguments without a shell and reports passed", async () => {
    const repo = makeWorkTree();
    const probe = makeSuiteProbe();
    const literal = "a b;$HOME|`id`";
    const commands = [
      probe.command("first"),
      probe.command("second", 0, [literal]),
      probe.command("third"),
    ];
    const run = await runSuite({ cwd: repo, commands, env: NO_TIMEOUT_ENV });
    expect(run.status).toBe("passed");
    expect(run.failed_command).toBeUndefined();
    expect(run.commands).toEqual(commands);
    expect(run.duration_ms).toBeGreaterThanOrEqual(0);
    const calls = probe.calls();
    expect(calls.map((call) => call.label)).toEqual([
      "first",
      "second",
      "third",
    ]);
    for (const call of calls) {
      expect(call.cwd).toBe(repo);
    }
    expect(calls[1]?.argv).toEqual([literal]);
  });

  it("suite-after-integrate AC-2 stops at the first failing command, reports failed and names that command", async () => {
    const repo = makeWorkTree();
    const probe = makeSuiteProbe();
    const failing = probe.command("suite-step-fails", 3);
    const commands = [
      probe.command("first"),
      failing,
      probe.command("never-runs"),
    ];
    const run = await runSuite({ cwd: repo, commands, env: NO_TIMEOUT_ENV });
    expect(run.status).toBe("failed");
    expect(run.failed_command).toEqual(failing);
    expect(probe.calls().map((call) => call.label)).toEqual([
      "first",
      "suite-step-fails",
    ]);
  });

  it("suite-after-integrate AC-2 a command that cannot start is a failure naming it", async () => {
    const repo = makeWorkTree();
    const probe = makeSuiteProbe();
    const missing = [join(makeRealTempDir("aidlc-none-"), "no-such-program")];
    const run = await runSuite({
      cwd: repo,
      commands: [missing, probe.command("never-runs")],
      env: NO_TIMEOUT_ENV,
    });
    expect(run.status).toBe("failed");
    expect(run.failed_command).toEqual(missing);
    expect(probe.calls()).toEqual([]);
  });
});

describe("runSuite and the shared test-run lock", () => {
  it("suite-after-integrate AC-3 waits on the shared test-run lock and runs its commands only after the holder releases it", async () => {
    const repo = makeWorkTree();
    const probe = makeSuiteProbe();
    const commonDir = commonDirOf(repo);
    let release: () => void = () => undefined;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let entered: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const holder = withTestRunLock(
      commonDir,
      { maxParallelRuns: 1, pollMs: 10, timeoutMs: 20_000 },
      async () => {
        entered();
        await released;
      },
    );
    await held;
    const settled = runSuite({
      cwd: repo,
      commands: [probe.command("under-lock")],
      env: NO_TIMEOUT_ENV,
    }).then(
      (value: SuiteRun) => ({ value, error: undefined }),
      (error: unknown) => ({ value: undefined, error }),
    );
    await sleep(800);
    const callsWhileHeld = probe.calls().length;
    const releasedAt = Date.now();
    release();
    await holder;
    const outcome = await settled;
    if (outcome.error !== undefined) {
      throw outcome.error instanceof Error
        ? outcome.error
        : new Error(JSON.stringify(outcome.error));
    }
    expect(callsWhileHeld).toBe(0);
    expect(outcome.value?.status).toBe("passed");
    const calls = probe.calls();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.at).toBeGreaterThanOrEqual(releasedAt);
    expect(calls[0]?.lockHeld).toBe(true);
  });

  it("suite-after-integrate AC-3 holds the shared test-run lock while its commands run", async () => {
    const repo = makeWorkTree();
    const probe = makeSuiteProbe();
    const run = await runSuite({
      cwd: repo,
      commands: [probe.command("first"), probe.command("second")],
      env: NO_TIMEOUT_ENV,
    });
    expect(run.status).toBe("passed");
    expect(probe.calls().map((call) => call.lockHeld)).toEqual([true, true]);
  });
});

describe("runSuite command timeout", () => {
  it.each([
    {
      label: "verification.yaml",
      files: {
        "memory-bank/verification.yaml":
          "schema: aidlc-verification/v1\ntimeouts:\n  command_ms: 3000\n",
      },
      env: { AIDLC_GATE_COMMAND_TIMEOUT_MS: "" },
    },
    {
      label: "the environment variable",
      files: {
        "memory-bank/verification.yaml":
          "schema: aidlc-verification/v1\ntimeouts:\n  command_ms: 600000\n",
      },
      env: { AIDLC_GATE_COMMAND_TIMEOUT_MS: "3000" },
    },
  ])(
    "suite-after-integrate AC-4 stops a command over the timeout of $label and counts it as a failure",
    async ({ files, env }) => {
      const repo = makeWorkTree(files);
      const probe = makeSuiteProbe();
      const pidFile = join(makeRealTempDir("aidlc-suite-pid-"), "pid");
      const slow = probe.sleeper(pidFile);
      const started = Date.now();
      const run = await runSuite({
        cwd: repo,
        commands: [slow, probe.command("never-runs")],
        env: { ...TERMINAL_ENV, ...env },
      });
      const elapsed = Date.now() - started;
      expect(run.status).toBe("failed");
      expect(run.failed_command).toEqual(slow);
      expect(elapsed).toBeLessThan(15_000);
      expect(probe.calls()).toEqual([]);
      expect(existsSync(pidFile)).toBe(true);
      const pid = Number(readFileSync(pidFile, "utf8"));
      let alive = isAlive(pid);
      for (let wait = 0; alive && wait < 30; wait += 1) {
        await sleep(100);
        alive = isAlive(pid);
      }
      expect(alive).toBe(false);
    },
  );
});
