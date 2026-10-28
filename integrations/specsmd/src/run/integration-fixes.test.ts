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

    // EN: Assert: one script run, from the coordinator root, none from the worktree.
    // RU: Проверка: один запуск скрипта, из корня координатора, ни одного из worktree.
    const scripts = scriptCalls(fake.calls);
    expect(scripts).not.toContain(join(worktree, SCRIPT));
    expect(scripts.filter((path) => path.startsWith(worktree + sep))).toEqual(
      [],
    );
    expect(scripts).toEqual([join(root, SCRIPT)]);
    expect(outcome).toBe("integrated");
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
});
