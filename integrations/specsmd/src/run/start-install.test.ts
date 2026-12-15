// EN: Tests of the dependency install of an isolated bolt worktree (story worker-worktree-dependencies AC-1..AC-3):
// EN: `npm ci` in the worktree after `aidlc-git bolt start`, a refused start when it fails, no new install on resume.
// EN: `npm` never runs for real: the process runner answers it and records the call.
// RU: Тесты установки зависимостей изолированного worktree болта (история worker-worktree-dependencies AC-1..AC-3):
// RU: `npm ci` в worktree после `aidlc-git bolt start`, отказ запуска при его сбое, без новой установки при продолжении.
// RU: `npm` никогда не запускается по-настоящему: запуск процессов отвечает за него и записывает вызов.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { commitAll } from "../git/test-helpers.js";
import { ExecError } from "../shared/errors.js";
import type { ExecResult } from "../shared/exec.js";
import { makeTempDir } from "../shared/test-helpers.js";
import { installDependencies } from "./start-install.js";
import {
  B,
  briefPath,
  cleanEnv,
  cleanupTempDirs,
  field,
  makeFakeExec,
  makeRunFixture,
  profilePath,
  resultOf,
  runRun,
  schedulerRuns,
  type RunFixture,
  type RunResult,
} from "./test-helpers.js";
import { RunRefusedError, type RunExec } from "./types.js";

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
const GIT_WORD = /^aidlc-git(?:\.js|\.ts)?$/;

// EN: How the recorded `npm` answers: success, a non-zero exit, or a failure to start the program.
// RU: Как отвечает записанный `npm`: успех, ненулевой код или сбой запуска программы.
type NpmOutcome = "ok" | "exit" | "spawn";

const NPM_FAILURES: readonly NpmOutcome[] = ["exit", "spawn"];

interface NpmCall {
  readonly argv: readonly string[];
  readonly cwd: string | undefined;
  // EN: Position of the call among all process calls.
  // RU: Позиция вызова среди всех вызовов процессов.
  readonly at: number;
}

interface RecordingExec {
  readonly exec: RunExec;
  // EN: Every process call, in order.
  // RU: Все вызовы процессов по порядку.
  readonly order: string[][];
  // EN: Calls of `npm`, in order.
  // RU: Вызовы `npm` по порядку.
  readonly npm: NpmCall[];
}

const isNpm = (argv: readonly string[]): boolean =>
  argv.some((word) => NPM_WORD.test(basename(word)));

const isNpmCi = (argv: readonly string[]): boolean =>
  argv.some(
    (word, at) => NPM_WORD.test(basename(word)) && argv[at + 1] === "ci",
  );

const isBoltStart = (argv: readonly string[]): boolean =>
  argv.some(
    (word, at) =>
      GIT_WORD.test(basename(word)) &&
      argv[at + 1] === "bolt" &&
      argv[at + 2] === "start",
  );

function execResult(
  argv: readonly string[],
  status: number,
  stderr: string,
): ExecResult {
  return {
    argv,
    status,
    signal: null,
    stdout: "",
    stderr,
    stdoutBytes: Buffer.from(""),
    durationMs: 1,
  };
}

// EN: Process runner that answers `npm` by `outcome` and passes every other call to `inner`.
// RU: Запуск процессов, который отвечает за `npm` по `outcome` и передает остальные вызовы в `inner`.
function recordingExec(inner: RunExec, outcome: NpmOutcome): RecordingExec {
  const order: string[][] = [];
  const npm: NpmCall[] = [];
  const exec: RunExec = (argv, options) => {
    order.push([...argv]);
    if (!isNpm(argv)) {
      return inner(argv, options);
    }
    npm.push({ argv: [...argv], cwd: options?.cwd, at: order.length - 1 });
    if (outcome === "spawn") {
      return Promise.reject(
        new ExecError(argv, "cannot start npm: spawn npm ENOENT", {
          spawnErrorCode: "ENOENT",
        }),
      );
    }
    return Promise.resolve(
      outcome === "ok"
        ? execResult(argv, 0, "")
        : execResult(
            argv,
            1,
            "npm ERR! code EUSAGE\nnpm ERR! `npm ci` can only install packages when your package.json and package-lock.json are in sync\n",
          ),
    );
  };
  return { exec, order, npm };
}

// EN: Inner runner of the unit tests: no other process is expected.
// RU: Внутренний запуск модульных тестов: других процессов не ожидается.
const noOtherProcess: RunExec = (argv) =>
  Promise.reject(new Error(`unexpected process ${argv.join(" ")}`));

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
  recording: RecordingExec,
  args: readonly string[],
): Promise<RunResult> {
  return runRun(fixture, ["start", B.short, ...args, "--json"], {
    exec: recording.exec,
    env: cleanEnv(),
  });
}

// EN: The error a promise rejects with, `null` when it resolves.
// RU: Ошибка, с которой отклоняется обещание, `null`, если оно выполняется.
const rejectionOf = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => null,
    (error: unknown) => error,
  );

describe("installDependencies", () => {
  it("worker-worktree-dependencies#AC-1 runs npm ci once in a worktree with a package-lock.json", async () => {
    // EN: Arrange.
    // RU: Подготовка.
    const worktree = makeTempDir("aidlc-install-");
    writeFileSync(join(worktree, "package-lock.json"), LOCKFILE);
    const recording = recordingExec(noOtherProcess, "ok");

    // EN: Act.
    // RU: Действие.
    await installDependencies(worktree, recording.exec);

    // EN: Assert: one `npm ci`, run in the worktree.
    // RU: Проверка: один `npm ci`, выполненный в worktree.
    const installs = recording.npm.filter((call) => isNpmCi(call.argv));
    expect(installs).toHaveLength(1);
    expect(installs[0]?.cwd).toBe(worktree);
  });

  it("worker-worktree-dependencies#AC-2 a failing npm ci is a refusal that names npm ci", async () => {
    for (const outcome of NPM_FAILURES) {
      // EN: Arrange.
      // RU: Подготовка.
      const worktree = makeTempDir("aidlc-install-");
      writeFileSync(join(worktree, "package-lock.json"), LOCKFILE);
      const recording = recordingExec(noOtherProcess, outcome);

      // EN: Act.
      // RU: Действие.
      const error = await rejectionOf(
        installDependencies(worktree, recording.exec),
      );

      // EN: Assert: a refusal (exit 3) whose message names the command.
      // RU: Проверка: отказ (код 3), сообщение которого называет команду.
      expect(error, outcome).toBeInstanceOf(RunRefusedError);
      expect((error as { exitCode?: number }).exitCode, outcome).toBe(3);
      expect((error as Error).message, outcome).toContain("npm ci");
    }
  });
});

describe("aidlc-run start dependency install", () => {
  it("worker-worktree-dependencies#AC-1 an isolated start runs npm ci in the bolt worktree after aidlc-git bolt start and before the launch result", async () => {
    for (const backend of ["orca", "subagent"]) {
      // EN: Arrange.
      // RU: Подготовка.
      const fixture = fixtureWithLockfile();
      const recording = recordingExec(makeFakeExec(fixture).exec, "ok");
      const worktree = worktreeOf(fixture, B.short);

      // EN: Act.
      // RU: Действие.
      const run = await startRun(fixture, recording, ["--backend", backend]);

      // EN: Assert: one `npm ci` in the worktree created by the git step, and the start returned its result.
      // RU: Проверка: один `npm ci` в worktree, созданном шагом git, и запуск вернул свой результат.
      expect(run.code, `${backend}: ${run.stderr}`).toBe(0);
      expect(resultOf(run)["worktree"], backend).toBe(worktree);
      expect(existsSync(join(worktree, "package-lock.json")), backend).toBe(
        true,
      );
      const installs = recording.npm.filter((call) => isNpmCi(call.argv));
      expect(installs, backend).toHaveLength(1);
      expect(installs[0]?.cwd, backend).toBe(worktree);
      const gitAt = recording.order.findIndex(isBoltStart);
      expect(gitAt, backend).toBeGreaterThanOrEqual(0);
      expect(installs[0]?.at ?? -1, backend).toBeGreaterThan(gitAt);
      if (backend === "orca") {
        expect(Array.isArray(field(resultOf(run), "launch")["argv"])).toBe(
          true,
        );
      }
    }
  });

  it("worker-worktree-dependencies#AC-2 a failing npm ci refuses the start naming npm ci and rolls back the brief, the profile and the run", async () => {
    for (const outcome of NPM_FAILURES) {
      // EN: Arrange.
      // RU: Подготовка.
      const fixture = fixtureWithLockfile();
      const recording = recordingExec(makeFakeExec(fixture).exec, outcome);

      // EN: Act.
      // RU: Действие.
      const run = await startRun(fixture, recording, ["--backend", "orca"]);

      // EN: Assert: exit 3 naming the command after one install attempt; nothing of the run is left.
      // RU: Проверка: код 3 с именем команды после одной попытки установки; от запуска ничего не осталось.
      expect(run.code, `${outcome}: ${run.stderr}`).toBe(3);
      expect(run.stderr, outcome).toContain("npm ci");
      expect(
        recording.npm.filter((call) => isNpmCi(call.argv)),
        outcome,
      ).toHaveLength(1);
      expect(existsSync(briefPath(fixture.root, B.short)), outcome).toBe(false);
      expect(existsSync(profilePath(fixture.root, B.short)), outcome).toBe(
        false,
      );
      const runs = await schedulerRuns(fixture.root);
      expect(
        runs.filter((entry) => entry.bolt === B.short),
        outcome,
      ).toEqual([]);
    }
  });

  it("worker-worktree-dependencies#AC-3 a resume with node_modules present starts no new install", async () => {
    // EN: Arrange: a start that installed the dependencies, then the installed tree in the worktree.
    // RU: Подготовка: запуск, установивший зависимости, затем установленное дерево в worktree.
    const fixture = fixtureWithLockfile();
    const recording = recordingExec(makeFakeExec(fixture).exec, "ok");
    const first = await startRun(fixture, recording, [
      "--backend",
      "subagent",
      "--handle",
      "agent-1",
    ]);
    expect(first.code, first.stderr).toBe(0);
    const worktree = worktreeOf(fixture, B.short);
    mkdirSync(join(worktree, "node_modules"), { recursive: true });
    writeFileSync(
      join(worktree, "node_modules", ".package-lock.json"),
      LOCKFILE,
    );
    const installsBefore = recording.npm.filter((call) =>
      isNpmCi(call.argv),
    ).length;

    // EN: Act.
    // RU: Действие.
    const run = await startRun(fixture, recording, [
      "--backend",
      "subagent",
      "--resume",
    ]);

    // EN: Assert: the resume continues the run in the same worktree; the only install is the one of the start.
    // RU: Проверка: продолжение идет в том же worktree; единственная установка - установка запуска.
    expect(run.code, run.stderr).toBe(0);
    expect(resultOf(run)["worktree"]).toBe(worktree);
    expect(installsBefore).toBe(1);
    expect(recording.npm.filter((call) => isNpmCi(call.argv))).toHaveLength(1);
  });
});
