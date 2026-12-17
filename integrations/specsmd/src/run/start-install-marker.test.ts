// EN: Tests of the install state of a bolt worktree on resume (story resume-detects-partial-install AC-1, AC-2): a
// EN: worktree counts as installed only after `npm ci` finished with exit 0, not because `node_modules` exists, so an
// EN: interrupted install is repeated on `--resume` and a finished one is not. `npm` never runs for real: the process
// EN: runner answers it and records the call.
// RU: Тесты состояния установки worktree болта при продолжении (история resume-detects-partial-install AC-1, AC-2):
// RU: worktree считается установленным только после завершения `npm ci` с кодом 0, а не из-за наличия `node_modules`,
// RU: поэтому прерванная установка повторяется при `--resume`, а завершенная - нет. `npm` никогда не запускается
// RU: по-настоящему: запуск процессов отвечает за него и записывает вызов.
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { commitAll } from "../git/test-helpers.js";
import type { ExecResult } from "../shared/exec.js";
import { gitSync, makeTempDir } from "../shared/test-helpers.js";
import { dependenciesInstalled, installDependencies } from "./start-install.js";
import {
  B,
  cleanEnv,
  cleanupTempDirs,
  makeFakeExec,
  makeRunFixture,
  resultOf,
  runRun,
  schedulerRun,
  writeSchedulerRuns,
  type RunFixture,
  type RunResult,
} from "./test-helpers.js";
import type { RunExec } from "./types.js";

afterEach(cleanupTempDirs);

// EN: A minimal lockfile of npm 7 and later.
// RU: Минимальный lockfile npm 7 и новее.
const LOCKFILE = `${JSON.stringify({
  name: "fixture",
  lockfileVersion: 3,
  requires: true,
  packages: { "": { name: "fixture" } },
})}\n`;

const NPM_WORD = /^npm(?:\.cmd|-cli\.js)?$/;

// EN: How the recorded `npm` answers: exit 0 or exit 1.
// RU: Как отвечает записанный `npm`: код 0 или код 1.
type NpmOutcome = "ok" | "exit";

interface RecordingExec {
  readonly exec: RunExec;
  // EN: Working directories of the `npm ci` calls, in order.
  // RU: Рабочие каталоги вызовов `npm ci` по порядку.
  readonly installs: (string | undefined)[];
}

const isNpmCi = (argv: readonly string[]): boolean =>
  argv.some(
    (word, at) =>
      NPM_WORD.exec(basename(word)) !== null && argv[at + 1] === "ci",
  );

function execResult(argv: readonly string[], status: number): ExecResult {
  return {
    argv,
    status,
    signal: null,
    stdout: "",
    stderr: status === 0 ? "" : "npm ERR! code ECONNRESET\n",
    stdoutBytes: Buffer.from(""),
    durationMs: 1,
  };
}

// EN: Process runner that answers `npm ci` by `outcome` without touching the worktree and passes every other call to
// EN: `inner`.
// RU: Запуск процессов, который отвечает за `npm ci` по `outcome`, не трогая worktree, и передает остальные вызовы в
// RU: `inner`.
function recordingExec(inner: RunExec, outcome: NpmOutcome): RecordingExec {
  const installs: (string | undefined)[] = [];
  const exec: RunExec = (argv, options) => {
    if (!isNpmCi(argv)) {
      return inner(argv, options);
    }
    installs.push(options?.cwd);
    return Promise.resolve(execResult(argv, outcome === "ok" ? 0 : 1));
  };
  return { exec, installs };
}

// EN: Inner runner of the unit tests: no other process is expected.
// RU: Внутренний запуск модульных тестов: других процессов не ожидается.
const noOtherProcess: RunExec = (argv) =>
  Promise.reject(new Error(`unexpected process ${argv.join(" ")}`));

// EN: What an interrupted `npm ci` leaves behind: a `node_modules` with part of the packages.
// RU: Что оставляет прерванный `npm ci`: `node_modules` с частью пакетов.
function leavePartialInstall(worktree: string): void {
  const pkg = join(worktree, "node_modules", "left-pad");
  mkdirSync(pkg, { recursive: true });
  writeFileSync(
    join(pkg, "package.json"),
    `${JSON.stringify({ name: "left-pad", version: "1.3.0" })}\n`,
  );
}

// EN: A worktree with a lockfile.
// RU: Worktree с lockfile.
function lockedWorktree(): string {
  const worktree = makeTempDir("aidlc-install-marker-");
  writeFileSync(join(worktree, "package-lock.json"), LOCKFILE);
  return worktree;
}

// EN: The error a promise rejects with, `null` when it resolves.
// RU: Ошибка, с которой отклоняется обещание, `null`, если оно выполняется.
const rejectionOf = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => null,
    (error: unknown) => error,
  );

// EN: Run fixture whose topic branch tip holds a `package-lock.json`, so an isolated worktree starts with it.
// RU: Фикстура запуска, вершина ветки topic которой содержит `package-lock.json`, поэтому изолированный worktree
// RU: начинается с него.
function fixtureWithLockfile(): RunFixture {
  const fixture = makeRunFixture();
  writeFileSync(join(fixture.root, "package-lock.json"), LOCKFILE);
  commitAll(fixture.root, "add the lockfile");
  return fixture;
}

function worktreeOf(fixture: RunFixture, bolt: string): string {
  return join(fixture.env.root, `bolt-${bolt}`);
}

function startRun(
  fixture: RunFixture,
  exec: RunExec,
  args: readonly string[],
): Promise<RunResult> {
  return runRun(fixture, ["start", B.short, ...args, "--json"], {
    exec,
    env: cleanEnv(),
  });
}

describe("install state of a bolt worktree", () => {
  it("resume-detects-partial-install#AC-1 node_modules left by an interrupted install does not count as installed", () => {
    // EN: Arrange.
    // RU: Подготовка.
    const worktree = lockedWorktree();
    leavePartialInstall(worktree);

    // EN: Act and assert.
    // RU: Действие и проверка.
    expect(dependenciesInstalled(worktree)).toBe(false);
  });

  it("resume-detects-partial-install#AC-1 a failed npm ci leaves the worktree not installed", async () => {
    // EN: Arrange: a partial tree, then an install that exits 1.
    // RU: Подготовка: частичное дерево, затем установка с кодом 1.
    const worktree = lockedWorktree();
    leavePartialInstall(worktree);
    const recording = recordingExec(noOtherProcess, "exit");

    // EN: Act.
    // RU: Действие.
    const error = await rejectionOf(
      installDependencies(worktree, recording.exec),
    );

    // EN: Assert.
    // RU: Проверка.
    expect(error).not.toBeNull();
    expect(recording.installs).toEqual([worktree]);
    expect(dependenciesInstalled(worktree)).toBe(false);
  });

  it("resume-detects-partial-install#AC-2 a worktree is installed once npm ci finished with exit 0", async () => {
    // EN: Arrange: a worktree that is not installed yet.
    // RU: Подготовка: worktree, еще не установленный.
    const worktree = lockedWorktree();
    const recording = recordingExec(noOtherProcess, "ok");
    expect(dependenciesInstalled(worktree)).toBe(false);

    // EN: Act.
    // RU: Действие.
    await installDependencies(worktree, recording.exec);

    // EN: Assert.
    // RU: Проверка.
    expect(recording.installs).toEqual([worktree]);
    expect(dependenciesInstalled(worktree)).toBe(true);
  });
});

describe("aidlc-run start --resume dependency install", () => {
  it("resume-detects-partial-install#AC-1 interrupted install is detected and reinstalled on resume", async () => {
    // EN: Arrange: the state a start leaves when it dies during `npm ci`: the run recorded as starting, the bolt
    // EN: worktree registered with git and holding the lockfile and part of `node_modules`, no brief and no profile.
    // RU: Подготовка: состояние, которое оставляет запуск, прерванный во время `npm ci`: запуск записан как starting,
    // RU: worktree болта зарегистрирован в git и содержит lockfile и часть `node_modules`, задания и профиля нет.
    const fixture = fixtureWithLockfile();
    const worktree = worktreeOf(fixture, B.short);
    const branch = `bolt/${B.short}`;
    gitSync(fixture.root, "worktree", "add", "-q", "-b", branch, worktree);
    leavePartialInstall(worktree);
    writeSchedulerRuns(fixture.root, [
      schedulerRun(B.short, {
        backend: "subagent",
        status: "starting",
        worktree,
        branch,
      }),
    ]);
    const recording = recordingExec(makeFakeExec(fixture).exec, "ok");

    // EN: Act.
    // RU: Действие.
    const run = await startRun(fixture, recording.exec, [
      "--backend",
      "subagent",
      "--resume",
    ]);

    // EN: Assert: the resume runs `npm ci` once in the recorded worktree and continues the run there.
    // RU: Проверка: продолжение выполняет `npm ci` один раз в записанном worktree и продолжает запуск там.
    expect(run.code, run.stderr).toBe(0);
    expect(resultOf(run)["worktree"]).toBe(worktree);
    expect(recording.installs).toEqual([worktree]);
  });

  it("resume-detects-partial-install#AC-2 finished install does not reinstall on resume", async () => {
    // EN: Arrange: a start whose `npm ci` finished with exit 0 (the recorded `npm` writes no `node_modules`).
    // RU: Подготовка: запуск, `npm ci` которого завершился с кодом 0 (записанный `npm` не пишет `node_modules`).
    const fixture = fixtureWithLockfile();
    const recording = recordingExec(makeFakeExec(fixture).exec, "ok");
    const first = await startRun(fixture, recording.exec, [
      "--backend",
      "subagent",
      "--handle",
      "agent-1",
    ]);
    expect(first.code, first.stderr).toBe(0);
    const worktree = worktreeOf(fixture, B.short);
    expect(recording.installs).toEqual([worktree]);

    // EN: Act.
    // RU: Действие.
    const run = await startRun(fixture, recording.exec, [
      "--backend",
      "subagent",
      "--resume",
    ]);

    // EN: Assert: the resume continues in the same worktree; the only install is the one of the start.
    // RU: Проверка: продолжение идет в том же worktree; единственная установка - установка запуска.
    expect(run.code, run.stderr).toBe(0);
    expect(resultOf(run)["worktree"]).toBe(worktree);
    expect(recording.installs).toEqual([worktree]);
  });
});
