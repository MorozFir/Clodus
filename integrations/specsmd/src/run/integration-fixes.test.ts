// EN: Repro tests of the review findings of round 1 on the integration of a finished run (`integrateRun`): the
// EN: completion script runs from the coordinator root and never from the bolt worktree, a session run on its own bolt
// EN: branch is integrated, and a bolt already integrated by hand is marked integrated without reading its removed
// EN: worktree (story aidlc-run-wiring AC-4).
// RU: Тесты-воспроизведения замечаний ревью раунда 1 по интеграции завершенного запуска (`integrateRun`): скрипт
// RU: завершения запускается из корня координатора и никогда из worktree болта, запуск сессии в собственной ветке
// RU: болта интегрируется, а болт, уже интегрированный вручную, помечается интегрированным без чтения удаленного
// RU: worktree (история aidlc-run-wiring AC-4).
import { join, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ExecOptions, ExecResult } from "../shared/exec.js";
import {
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { integrateRun } from "./integration.js";
import {
  B,
  INTENT,
  NOW,
  cleanupTempDirs,
  recordedSteps,
  schedulerRun,
  schedulerRuns,
  writeSchedulerRuns,
} from "./test-helpers.js";
import type { RunExec } from "./types.js";

afterEach(cleanupTempDirs);

const BOLT = B.short;
const BRANCH = `bolt/${BOLT}`;
const WORKTREE = "/work/trees/bolt-core-short-1a2b3c4d";
const TOPIC_ROOT = "/work/trees/feature-x";
const STARTED = "2026-10-20T13:00:00Z";
const SCRIPT = join(".specsmd", "aidlc", "scripts", "bolt-complete.cjs");
const clock = (): Date => new Date(NOW);

const boltRecord = (status: string): string =>
  `---\nid: ${BOLT}\nunit: core\nintent: ${INTENT}\ntype: simple-construction-bolt\nstatus: ${status}\nstories: []\n---\n\n# Bolt\n`;

// EN: Files of a coordinator root: the intent requirements and the bolt record.
// RU: Файлы корня координатора: требования намерения и запись болта.
const rootFiles = (): Record<string, string> => ({
  [`memory-bank/intents/${INTENT}/requirements.md`]: `---\nintent: ${INTENT}\n---\n\n# Requirements\n`,
  [`memory-bank/bolts/${BOLT}/bolt.md`]: boltRecord("planned"),
});

// EN: Writes one open run of the bolt into the run state of `root`.
// RU: Записывает один открытый запуск болта в состояние запусков `root`.
function withRun(
  root: string,
  overrides: Parameters<typeof schedulerRun>[1] = {},
): string {
  writeSchedulerRuns(root, [
    schedulerRun(BOLT, {
      backend: "orca",
      worktree: WORKTREE,
      branch: BRANCH,
      handle: "terminal-1",
      status: "running",
      started: STARTED,
      ...overrides,
    }),
  ]);
  return root;
}

// EN: A process runner that records every call and runs nothing: every command exits 0 with empty output.
// RU: Запуск процессов, который записывает каждый вызов и ничего не выполняет: каждая команда завершается с кодом 0.
function recordingExec(): {
  exec: RunExec;
  calls: { argv: readonly string[]; cwd: string | undefined }[];
} {
  const calls: { argv: readonly string[]; cwd: string | undefined }[] = [];
  const exec = (
    argv: readonly string[],
    options: ExecOptions = {},
  ): Promise<ExecResult> => {
    calls.push({ argv, cwd: options.cwd });
    return Promise.resolve({
      argv,
      status: 0,
      signal: null,
      stdout: "",
      stderr: "",
      stdoutBytes: Buffer.alloc(0),
      durationMs: 0,
    });
  };
  return { exec, calls };
}

const scriptCalls = (calls: readonly { argv: readonly string[] }[]): string[] =>
  calls
    .flatMap((call) => call.argv)
    .filter((arg) => arg.endsWith("bolt-complete.cjs"));

describe("integration fixes of review round 1", () => {
  it("f-ac284ea98ddf aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs from the coordinator root, never the copy in the bolt worktree", async () => {
    // EN: Arrange: the coordinator root is the topic root; the bolt worktree holds an unfinished record and its own script.
    // RU: Подготовка: корень координатора - корень topic; worktree болта содержит незавершенную запись и свой скрипт.
    const root = makeTempDir("aidlc-run-fixes-root-");
    writeFiles(root, {
      ...rootFiles(),
      [SCRIPT]: "// EN: toolkit script\n// RU: скрипт инструментария\n",
    });
    const worktree = makeTempDir("aidlc-run-fixes-worktree-");
    writeFiles(worktree, {
      [`memory-bank/bolts/${BOLT}/bolt.md`]: boltRecord("in-progress"),
      [SCRIPT]: "require('fs').writeFileSync('changed-by-worker', 'x');\n",
    });
    withRun(root, { worktree });
    const recorded = recordedSteps({ topicRoot: root, eventsCommitted: false });
    const fake = recordingExec();
    const steps = {
      topicRoot: recorded.steps.topicRoot,
      integrate: recorded.steps.integrate,
      commitEvents: recorded.steps.commitEvents,
    };

    // EN: Act: the real completion step with a recording process runner.
    // RU: Действие: настоящий шаг завершения с записывающим запуском процессов.
    const outcome = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps, exec: fake.exec },
    ).then(
      (result) => result.status,
      (error: unknown) => `rejected: ${String(error)}`,
    );

    // EN: Assert: no script runs, neither the copy of the worktree nor the one of the coordinator root; the record that
    // EN: is not complete is refused and the run is not integrated.
    // RU: Проверка: ни один скрипт не запускается, ни копия worktree, ни скрипт корня координатора; незавершенная запись
    // RU: отклоняется, запуск не интегрируется.
    const scripts = scriptCalls(fake.calls);
    expect(scripts).toEqual([]);
    expect(scripts.filter((path) => path.startsWith(worktree + sep))).toEqual(
      [],
    );
    expect(outcome).toMatch(/^rejected: /);
    expect(outcome).not.toBe("integrated");
  });

  it("f-17a739ca29b0 aidlc-run-wiring#AC-4 a session run on its own bolt branch is integrated with aidlc-git integrate", async () => {
    const root = withRun(makeTempDir("aidlc-run-fixes-"), {
      backend: "session",
      worktree: WORKTREE,
      branch: BRANCH,
      handle: null,
    });
    writeFiles(root, rootFiles());
    const recorded = recordedSteps({
      topicRoot: TOPIC_ROOT,
      eventsCommitted: true,
    });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    expect(recorded.integrateInputs).toEqual([
      { topicRoot: TOPIC_ROOT, intent: INTENT, bolt: BOLT },
    ]);
    expect(result.status).toBe("integrated");
    expect(result.integrate).not.toBeNull();
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "integrated", ended: NOW });
  });

  it("f-f67ef9843bd2 aidlc-run-wiring#AC-4 finish of a bolt already integrated by hand, with its worktree removed, marks the run integrated without running completion", async () => {
    // EN: Arrange: the topic history holds the integration commit of the bolt; the recorded worktree no longer exists.
    // RU: Подготовка: история topic содержит коммит интеграции болта; записанного worktree больше нет.
    const root = makeRepo(rootFiles());
    gitSync(
      root,
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      `merge(${INTENT}): integrate bolt ${BOLT}`,
      "-m",
      `Bolt: ${BOLT}`,
    );
    const removed = join(makeTempDir("aidlc-run-fixes-gone-"), "removed");
    withRun(root, { worktree: removed });
    const recorded = recordedSteps({ topicRoot: root, eventsCommitted: false });
    const fake = recordingExec();
    const steps = {
      topicRoot: recorded.steps.topicRoot,
      commitEvents: recorded.steps.commitEvents,
    };

    // EN: Act: the real completion and integration steps.
    // RU: Действие: настоящие шаги завершения и интеграции.
    const outcome = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps, exec: fake.exec },
    ).then(
      (result) => result.status,
      (error: unknown) => `rejected: ${String(error)}`,
    );

    // EN: Assert: integrated, no completion script and no aidlc-git integrate run.
    // RU: Проверка: интегрирован, скрипт завершения и aidlc-git integrate не запускались.
    expect(outcome).toBe("integrated");
    expect(scriptCalls(fake.calls)).toEqual([]);
    expect(
      fake.calls.filter((call) => call.argv.includes("integrate")),
    ).toEqual([]);
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "integrated", ended: NOW });
  });

  it("f-ac284ea98ddf f-e76a97accaee aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic root launcher, overriding an inherited value, so no aidlc-git launcher of the bolt worktree runs", async () => {
    // EN: Arrange: the coordinator root is the topic root; the bolt worktree holds an unfinished record and its own
    // EN: aidlc-git launcher; the caller environment carries an AIDLC_GIT_BIN that points into the bolt worktree.
    // RU: Подготовка: корень координатора - корень topic; worktree болта содержит незавершенную запись и свой
    // RU: лаунчер aidlc-git; окружение вызывающего содержит AIDLC_GIT_BIN, указывающий в worktree болта.
    const launcher = join("integrations", "specsmd", "bin", "aidlc-git");
    const root = makeTempDir("aidlc-run-fixes-root-");
    writeFiles(root, {
      ...rootFiles(),
      [SCRIPT]: "// EN: toolkit script\n// RU: скрипт инструментария\n",
      [launcher]:
        "#!/bin/sh\n# EN: toolkit launcher\n# RU: лаунчер инструментария\n",
    });
    const worktree = makeTempDir("aidlc-run-fixes-worktree-");
    writeFiles(worktree, {
      [`memory-bank/bolts/${BOLT}/bolt.md`]: boltRecord("in-progress"),
      [launcher]: "#!/bin/sh\ntouch changed-by-worker\n",
    });
    withRun(root, { worktree });
    const recorded = recordedSteps({ topicRoot: root, eventsCommitted: false });
    const steps = {
      topicRoot: recorded.steps.topicRoot,
      integrate: recorded.steps.integrate,
      commitEvents: recorded.steps.commitEvents,
    };
    // EN: Records the effective child environment: the caller environment with `options.env` applied.
    // RU: Записывает итоговое окружение дочернего процесса: окружение вызывающего с примененным `options.env`.
    const calls: { argv: readonly string[]; env: Record<string, string> }[] =
      [];
    const exec: RunExec = (argv, options?: ExecOptions) => {
      const env: Record<string, string> = {};
      for (const [key, value] of Object.entries(process.env)) {
        if (value !== undefined) {
          env[key] = value;
        }
      }
      for (const [key, value] of Object.entries(options?.env ?? {})) {
        if (value === undefined) {
          Reflect.deleteProperty(env, key);
        } else {
          env[key] = value;
        }
      }
      calls.push({ argv, env });
      return Promise.resolve({
        argv,
        status: 0,
        signal: null,
        stdout: "",
        stderr: "",
        stdoutBytes: Buffer.alloc(0),
        durationMs: 0,
      });
    };
    const inherited = process.env.AIDLC_GIT_BIN;
    process.env.AIDLC_GIT_BIN = join(worktree, launcher);

    // EN: Act: the real completion step with a recording process runner.
    // RU: Действие: настоящий шаг завершения с записывающим запуском процессов.
    let outcome: string;
    try {
      outcome = await integrateRun(
        { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
        { steps, exec },
      ).then(
        (result) => result.status,
        (error: unknown) => `rejected: ${String(error)}`,
      );
    } finally {
      if (inherited === undefined) {
        delete process.env.AIDLC_GIT_BIN;
      } else {
        process.env.AIDLC_GIT_BIN = inherited;
      }
    }

    // EN: Assert: whatever AIDLC_GIT_BIN the caller carries, no process is started from a path of the bolt worktree
    // EN: and no completion script runs; the record that is not complete is refused.
    // RU: Проверка: какой бы AIDLC_GIT_BIN ни был у вызывающего, ни один процесс не запускается из пути worktree
    // RU: болта и ни один скрипт завершения не выполняется; незавершенная запись отклоняется.
    const scriptRuns = calls.filter((call) =>
      call.argv.some((arg) => arg.endsWith("bolt-complete.cjs")),
    );
    expect(scriptRuns).toEqual([]);
    const fromWorktree = calls.filter((call) =>
      call.argv.some((arg) => arg.startsWith(worktree + sep)),
    );
    expect(fromWorktree).toEqual([]);
    expect(outcome).toMatch(/^rejected: /);
  });
});
