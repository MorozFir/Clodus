// EN: Tests of the integration of a finished run (`integrateRun`) with injected steps: completion of the bolt record,
// EN: `aidlc-git integrate` from the topic worktree, the statuses finished, integrated and failed in `run-state.json`, the
// EN: commit of the coordinator events, the conflict procedure and session bolts (story aidlc-run-wiring AC-4, EC-3,
// EN: EC-4, EC-5).
// RU: Тесты интеграции завершенного запуска (`integrateRun`) с подставленными шагами: завершение записи болта,
// RU: `aidlc-git integrate` из worktree topic, статусы finished, integrated и failed в `run-state.json`, коммит событий
// RU: координатора, процедура конфликта и болты сессии (история aidlc-run-wiring AC-4, EC-3, EC-4, EC-5).
// EN: The real completion step reads the bolt record of a real bolt worktree as data: a record that is not complete and
// EN: committed is refused, no completion script runs and no commit is made in the bolt worktree; `bolt-complete.cjs` with
// EN: `AIDLC_GIT_BIN` pinned to a launcher runs the dist beside that launcher (stories finish-no-worktree-code AC-2, AC-3,
// EN: worker-completes-record-order AC-1).
// RU: Настоящий шаг завершения читает запись болта настоящего worktree болта как данные: запись, не завершенная и не
// RU: закоммиченная, отклоняется, скрипт завершения не запускается и коммит в worktree болта не создается;
// RU: `bolt-complete.cjs` при `AIDLC_GIT_BIN`, указывающем на лаунчер, запускает dist рядом с этим лаунчером (истории
// RU: finish-no-worktree-code AC-2, AC-3, worker-completes-record-order AC-1).
// EN: The integration outcome is recorded exactly: `bolt_integration: pr` and a non-zero exit of `aidlc-git integrate`
// EN: leave the run active with the reason, a merged run is marked integrated after the events commit, a refused events
// EN: commit is reported, finishes in one topic worktree are serialized and git failures are named (stories
// EN: run-finish-integration-state AC-1..AC-4, run-named-causes AC-1).
// RU: Итог интеграции записывается точно: `bolt_integration: pr` и ненулевой код `aidlc-git integrate` оставляют запуск
// RU: активным с причиной, слитый запуск помечается integrated после коммита событий, отказ коммита событий сообщается,
// RU: завершения в одном worktree topic выполняются последовательно, сбои git называются (истории
// RU: run-finish-integration-state AC-1..AC-4, run-named-causes AC-1).
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RefusalError } from "../git/errors.js";
import {
  exec as realExec,
  type ExecOptions,
  type ExecResult,
} from "../shared/exec.js";
import {
  PACKAGE_ROOT,
  REPOSITORY_ROOT,
  gitSync,
  gitTestEnv,
  makeExecutable,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { integrateRun, type IntegrationSteps } from "./integration.js";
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
import { RunRefusedError, type RunExec } from "./types.js";

afterEach(cleanupTempDirs);

const BOLT = B.short;
const BRANCH = `bolt/${BOLT}`;
const WORKTREE = "/work/trees/bolt-core-short-1a2b3c4d";
const TOPIC_ROOT = "/work/trees/feature-x";
const STARTED = "2026-10-20T13:00:00Z";
const clock = (): Date => new Date(NOW);

// EN: Text `aidlc-git integrate` prints for a conflicting merge (the procedure of the topic branch).
// RU: Текст, который `aidlc-git integrate` печатает при конфликтующем слиянии (процедура в ветке topic).
const CONFLICT_TEXT = [
  `error: merge of ${BRANCH} into feature/x conflicts in: src/short/a.ts; the merge was aborted and ${TOPIC_ROOT} is on 0123abc`,
  `resolve the conflicts on the topic branch feature/x, in the topic worktree ${TOPIC_ROOT}:`,
  `  1. git merge --no-ff --no-commit ${BRANCH}`,
  "  2. resolve the conflicting files and stage them with git add",
  `  3. aidlc-git integrate --intent ${INTENT} --bolt ${BOLT} --continue`,
  "",
].join("\n");

// EN: A coordinator root with the bolt record and one open run of the bolt.
// RU: Корень координатора с записью болта и одним открытым запуском болта.
function rootWithRun(
  overrides: Parameters<typeof schedulerRun>[1] = {},
): string {
  const root = makeTempDir("aidlc-run-integration-");
  writeFiles(root, {
    [`memory-bank/intents/${INTENT}/requirements.md`]: `---\nintent: ${INTENT}\n---\n\n# Requirements\n`,
    [`memory-bank/bolts/${BOLT}/bolt.md`]: `---\nid: ${BOLT}\nunit: core\nintent: ${INTENT}\ntype: simple-construction-bolt\nstatus: planned\nstories: []\n---\n\n# Bolt\n`,
  });
  writeSchedulerRuns(root, [
    schedulerRun(BOLT, {
      backend: "subagent",
      worktree: WORKTREE,
      branch: BRANCH,
      handle: "agent-1",
      status: "running",
      started: STARTED,
      ...overrides,
    }),
  ]);
  return root;
}

describe("integration of a finished run", () => {
  it("aidlc-run-wiring#AC-4 a completed run is completed in its worktree, integrated from the topic worktree, marked integrated and its events are committed", async () => {
    const root = rootWithRun();
    const recorded = recordedSteps({
      topicRoot: TOPIC_ROOT,
      eventsCommitted: true,
    });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    expect(recorded.order.filter((step) => step !== "topicRoot")).toEqual([
      "complete",
      "integrate",
      "commitEvents",
    ]);
    expect(recorded.completeInputs).toEqual([
      expect.objectContaining({
        bolt: BOLT,
        intent: INTENT,
        worktree: WORKTREE,
        branch: BRANCH,
      }),
    ]);
    expect(recorded.integrateInputs).toEqual([
      { topicRoot: TOPIC_ROOT, intent: INTENT, bolt: BOLT },
    ]);
    expect(recorded.eventsInputs).toEqual([[TOPIC_ROOT, INTENT]]);
    expect(result).toMatchObject({
      status: "integrated",
      exitCode: 0,
      topicRoot: TOPIC_ROOT,
      procedure: null,
      events: { committed: true },
    });
    const runs = await schedulerRuns(root);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      bolt: BOLT,
      status: "integrated",
      ended: NOW,
      started: STARTED,
      worktree: WORKTREE,
      branch: BRANCH,
    });
    expect(result.run).toEqual(runs[0]);
  });

  it("run-finish-integration-state#AC-2 an integration conflict leaves the run active and not integrated, commits no events and returns the integrate code with the --continue procedure", async () => {
    // EN: Arrange: `aidlc-git integrate` exits 6 with the conflict procedure.
    // RU: Подготовка: `aidlc-git integrate` завершается с кодом 6 и процедурой конфликта.
    const root = rootWithRun();
    const recorded = recordedSteps({
      topicRoot: TOPIC_ROOT,
      integrateExit: 6,
      integrateStderr: CONFLICT_TEXT,
      eventsCommitted: true,
    });

    // EN: Act.
    // RU: Действие.
    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    // EN: Assert: the run keeps `ended: null` and its status, the reason is the --continue procedure.
    // RU: Проверка: запуск сохраняет `ended: null` и свой статус, причина - процедура --continue.
    expect(recorded.order).toContain("integrate");
    expect(recorded.eventsInputs).toEqual([]);
    expect(result.status).not.toBe("integrated");
    expect(result.exitCode).toBe(6);
    expect(result.events).toBeNull();
    expect(result.procedure).toContain(
      `aidlc-git integrate --intent ${INTENT} --bolt ${BOLT} --continue`,
    );
    expect(result.run.ended).toBeNull();
    const runs = await schedulerRuns(root);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      bolt: BOLT,
      status: "running",
      ended: null,
    });
  });

  it("aidlc-run-wiring#EC-3 a failed run is marked failed without completion, integration or events commit", async () => {
    const root = rootWithRun();
    const recorded = recordedSteps({ topicRoot: TOPIC_ROOT });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "failed", now: clock },
      { steps: recorded.steps },
    );

    expect(recorded.order.filter((step) => step !== "topicRoot")).toEqual([]);
    expect(result).toMatchObject({
      status: "failed",
      exitCode: 0,
      integrate: null,
      events: null,
    });
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "failed", ended: NOW });
  });

  it("aidlc-run-wiring#EC-4 a session bolt without a bolt branch is marked integrated without aidlc-git integrate", async () => {
    const root = rootWithRun({
      backend: "session",
      worktree: TOPIC_ROOT,
      branch: "feature/x",
      handle: null,
    });
    const recorded = recordedSteps({
      topicRoot: TOPIC_ROOT,
      eventsCommitted: true,
    });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    expect(recorded.integrateInputs).toEqual([]);
    expect(recorded.eventsInputs).toEqual([[TOPIC_ROOT, INTENT]]);
    expect(result).toMatchObject({
      status: "integrated",
      exitCode: 0,
      integrate: null,
    });
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "integrated", ended: NOW });
  });

  it("aidlc-run-wiring#EC-5 without uncommitted event lines the run is integrated and no events commit is reported", async () => {
    const root = rootWithRun();
    const recorded = recordedSteps({
      topicRoot: TOPIC_ROOT,
      eventsCommitted: false,
    });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    expect(result.status).toBe("integrated");
    expect(result.exitCode).toBe(0);
    expect(result.events).toEqual({ committed: false, sha: null });
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "integrated", ended: NOW });
  });
});

const COMPLETE_SCRIPT = ".specsmd/aidlc/scripts/bolt-complete.cjs";
const LAUNCHER = "integrations/specsmd/bin/aidlc-git";
const DIST_ENTRY = "integrations/specsmd/dist/bin/aidlc-git.js";
const MARKER_DIR = join(
  PACKAGE_ROOT,
  "testdata",
  "bolt-execution-finish-isolation-93c27685",
);

// EN: State of the bolt record the worker leaves: completed and committed, still in progress, or completed in the
// EN: working tree only.
// RU: Состояние записи болта, которое оставляет рабочий: завершена и закоммичена, еще в работе или завершена только в
// RU: рабочем дереве.
type RecordState = "complete" | "in-progress" | "complete-uncommitted";

const recordWith = (status: string): string =>
  `---\nid: ${BOLT}\nunit: core\nintent: ${INTENT}\ntype: simple-construction-bolt\nstatus: ${status}\nstories: []\n---\n\n# Bolt\n`;

const RECORD = `memory-bank/bolts/${BOLT}/bolt.md`;

// EN: A real bolt worktree on the bolt branch with a git identity, whose record the worker left in `state`.
// RU: Настоящий worktree болта в ветке болта с git-идентичностью, запись которого рабочий оставил в состоянии `state`.
function boltWorktree(state: RecordState): string {
  const tree = makeRepo({ [RECORD]: recordWith("in-progress") });
  gitSync(tree, "config", "user.name", "Worker");
  gitSync(tree, "config", "user.email", "worker@example.invalid");
  gitSync(tree, "checkout", "-q", "-b", BRANCH);
  if (state !== "in-progress") {
    writeFileSync(join(tree, RECORD), recordWith("complete"));
  }
  if (state === "complete") {
    gitSync(tree, "add", "-A");
    gitSync(
      tree,
      "commit",
      "-q",
      "-m",
      `chore(${INTENT}): complete bolt ${BOLT}`,
    );
  }
  return tree;
}

interface ProcessCall {
  readonly argv: readonly string[];
  readonly cwd: string | undefined;
}

// EN: Process runner of the completion tests: records every call; a call of `bolt-complete.cjs` does what the script
// EN: does to the record in its working directory (`status: complete`) without running it; git runs for real.
// RU: Запуск процессов тестов завершения: записывает каждый вызов; вызов `bolt-complete.cjs` делает с записью в рабочем
// RU: каталоге то же, что скрипт (`status: complete`), не запуская его; git выполняется по-настоящему.
function completionExec(): { exec: RunExec; calls: ProcessCall[] } {
  const calls: ProcessCall[] = [];
  const exec: RunExec = (argv, options?: ExecOptions) => {
    calls.push({ argv: [...argv], cwd: options?.cwd });
    if (argv.some((word) => basename(word) === "bolt-complete.cjs")) {
      writeFileSync(join(options?.cwd ?? "", RECORD), recordWith("complete"));
      return Promise.resolve({
        argv,
        status: 0,
        signal: null,
        stdout: "",
        stderr: "",
        stdoutBytes: Buffer.alloc(0),
        durationMs: 0,
      });
    }
    return realExec(argv, options);
  };
  return { exec, calls };
}

const scriptCalls = (calls: readonly ProcessCall[]): string[] =>
  calls
    .filter((call) =>
      call.argv.some((word) => basename(word) === "bolt-complete.cjs"),
    )
    .map((call) => call.argv.join(" "));

// EN: Runs the integration of a completed run with the real completion step; the topic worktree is a real repository
// EN: and the other steps are recorded. Returns the result or the rejection.
// RU: Выполняет интеграцию завершенного запуска с настоящим шагом завершения; worktree topic - настоящий репозиторий,
// RU: остальные шаги записываются. Возвращает результат или отказ.
async function integrateWithRealCompletion(tree: string): Promise<{
  readonly root: string;
  readonly outcome: unknown;
  readonly order: readonly string[];
  readonly calls: readonly ProcessCall[];
}> {
  const root = rootWithRun({ worktree: tree });
  const recorded = recordedSteps({
    topicRoot: makeRepo(),
    eventsCommitted: false,
  });
  const { exec, calls } = completionExec();
  const outcome = await integrateRun(
    { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
    {
      steps: {
        topicRoot: recorded.steps.topicRoot,
        integrate: recorded.steps.integrate,
        commitEvents: recorded.steps.commitEvents,
      },
      exec,
    },
  ).then(
    (result): unknown => result,
    (error: unknown) => error,
  );
  return {
    root,
    outcome,
    order: recorded.order.filter((step) => step !== "topicRoot"),
    calls,
  };
}

const messageOf = (value: unknown): string =>
  value instanceof Error ? value.message : JSON.stringify(value);

describe("completion step of a finished run on a real bolt worktree", () => {
  it("finish-no-worktree-code#AC-2 the complete step refuses a bolt record that is not complete and committed in the bolt worktree, names the missing completion and leaves the run active", async () => {
    const cases: readonly RecordState[] = [
      "in-progress",
      "complete-uncommitted",
    ];
    for (const state of cases) {
      // EN: Arrange: the worker reported done without a committed completion of its record.
      // RU: Подготовка: рабочий сообщил о завершении без закоммиченного завершения записи.
      const tree = boltWorktree(state);

      // EN: Act.
      // RU: Действие.
      const { root, outcome, order } = await integrateWithRealCompletion(tree);

      // EN: Assert: a refusal naming the bolt and the missing completion; no integration; the run stays active.
      // RU: Проверка: отказ с именем болта и отсутствующим завершением; интеграции нет; запуск остается активным.
      expect(outcome, `${state}: ${messageOf(outcome)}`).toBeInstanceOf(
        RunRefusedError,
      );
      expect(messageOf(outcome), state).toContain(BOLT);
      expect(messageOf(outcome), state).toMatch(/complet/i);
      expect(order, state).toEqual([]);
      const runs = await schedulerRuns(root);
      expect(runs[0], state).toMatchObject({
        bolt: BOLT,
        status: "running",
        ended: null,
      });
    }
  });

  it("worker-completes-record-order#AC-1 the completion commit is the one the worker made in the bolt worktree: finish runs no completion script and makes no commit or staged change there", async () => {
    const cases: readonly { state: RecordState; integrated: boolean }[] = [
      { state: "complete", integrated: true },
      { state: "in-progress", integrated: false },
    ];
    for (const { state, integrated } of cases) {
      // EN: Arrange: the bolt worktree and its head and status before the finish.
      // RU: Подготовка: worktree болта, его head и статус до finish.
      const tree = boltWorktree(state);
      const head = gitSync(tree, "rev-parse", "HEAD");
      const status = gitSync(tree, "status", "--porcelain");

      // EN: Act.
      // RU: Действие.
      const { outcome, calls } = await integrateWithRealCompletion(tree);

      // EN: Assert: no completion script; head, index and working tree of the bolt worktree unchanged.
      // RU: Проверка: скрипта завершения нет; head, индекс и рабочее дерево worktree болта не изменены.
      expect(scriptCalls(calls), state).toEqual([]);
      expect(gitSync(tree, "rev-parse", "HEAD"), state).toBe(head);
      expect(gitSync(tree, "status", "--porcelain"), state).toBe(status);
      if (integrated) {
        expect(outcome, `${state}: ${messageOf(outcome)}`).toMatchObject({
          status: "integrated",
        });
      } else {
        expect(outcome, `${state}: ${messageOf(outcome)}`).toBeInstanceOf(
          RunRefusedError,
        );
      }
    }
  });
});

// EN: Writes the marker template at `path` of `tree`, leaving its evidence in `evidence` when it runs.
// RU: Записывает шаблон маркера по пути `path` дерева `tree`; при запуске маркер оставляет свидетельство в `evidence`.
function plantMarker(tree: string, path: string, evidence: string): void {
  const node = /\.[cm]?js$/.test(path);
  const template = readFileSync(
    join(MARKER_DIR, node ? "marker-node.txt" : "marker-sh.txt"),
    "utf8",
  );
  const full = join(tree, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(
    full,
    template.replace(
      "__EVIDENCE__",
      node ? JSON.stringify(evidence) : `'${evidence}'`,
    ),
  );
  makeExecutable(full);
}

describe("bolt-complete.cjs and AIDLC_GIT_BIN", () => {
  it("finish-no-worktree-code#AC-3 worker-completes-record-order#AC-1 bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic launcher runs the dist beside that launcher with node and never the launcher or the dist of the bolt worktree", () => {
    // EN: Arrange: a topic tree with the real launcher and a recording dist entry; a bolt worktree with a record in
    // EN: progress, its story and its own launcher and dist entry as markers.
    // RU: Подготовка: дерево topic с настоящим лаунчером и записывающим входом dist; worktree болта с записью в работе,
    // RU: его историей и собственными лаунчером и входом dist в виде маркеров.
    const evidence = makeTempDir("aidlc-run-evidence-");
    const topic = makeRepo();
    writeFiles(topic, {
      [LAUNCHER]: readFileSync(join(REPOSITORY_ROOT, LAUNCHER), "utf8"),
    });
    makeExecutable(join(topic, LAUNCHER));
    plantMarker(topic, DIST_ENTRY, join(evidence, "topic-dist.ran"));
    const story = "one-story";
    const tree = makeRepo({
      [RECORD]: `---\nid: ${BOLT}\nunit: core\nintent: ${INTENT}\ntype: simple-construction-bolt\nstatus: in-progress\nstories:\n  - ${story}\ngit:\n  branch: ${BRANCH}\n---\n\n# Bolt\n`,
      [`memory-bank/intents/${INTENT}/units/core/stories/${story}.md`]: `---\nid: ${story}\nunit: core\nintent: ${INTENT}\nstatus: draft\nimplemented: false\n---\n\n# Story\n`,
    });
    plantMarker(tree, LAUNCHER, join(evidence, "bolt-launcher.ran"));
    plantMarker(tree, DIST_ENTRY, join(evidence, "bolt-dist.ran"));
    gitSync(tree, "add", "-A");
    gitSync(tree, "commit", "-q", "-m", "feat(core): worker tools");

    // EN: Act: the script run in the bolt worktree, as the worker or the coordinator runs it.
    // RU: Действие: скрипт, запущенный в worktree болта, как его запускает рабочий или координатор.
    const run = spawnSync(
      process.execPath,
      [join(REPOSITORY_ROOT, COMPLETE_SCRIPT), BOLT],
      {
        cwd: tree,
        encoding: "utf8",
        env: { ...gitTestEnv(), AIDLC_GIT_BIN: join(topic, LAUNCHER) },
      },
    );

    // EN: Assert: no code of the bolt worktree ran; the topic dist ran the completion commit in the bolt worktree.
    // RU: Проверка: код worktree болта не запускался; dist topic выполнил коммит завершения в worktree болта.
    const output = `${run.stdout}\n${run.stderr}`;
    expect(existsSync(join(evidence, "bolt-dist.ran")), output).toBe(false);
    expect(existsSync(join(evidence, "bolt-launcher.ran")), output).toBe(false);
    expect(existsSync(join(evidence, "topic-dist.ran")), output).toBe(true);
    const topicRun = JSON.parse(
      readFileSync(join(evidence, "topic-dist.ran"), "utf8"),
    ) as { script: string; args: string[]; cwd: string };
    expect(realpathSync(topicRun.script)).toBe(
      realpathSync(join(topic, DIST_ENTRY)),
    );
    expect(topicRun.args.slice(0, 7)).toEqual([
      "commit",
      "--intent",
      INTENT,
      "--bolt",
      BOLT,
      "--stage",
      "complete",
    ]);
    expect(realpathSync(topicRun.cwd)).toBe(realpathSync(tree));
    expect(run.status, output).toBe(0);
  });
});

// EN: MR/PR text that `aidlc-git integrate --json` prints with `bolt_integration: pr`.
// RU: Текст MR/PR, который `aidlc-git integrate --json` печатает при `bolt_integration: pr`.
const PR_TITLE = `feat(${INTENT}): integrate bolt ${BOLT}`;
const PR_SUMMARY = "Merge request of the bolt branch, nothing merged locally.";

// EN: Standard output of `aidlc-git integrate --json` in mode `pr`: exit 0, no merge commit, the MR/PR title and body.
// RU: Стандартный вывод `aidlc-git integrate --json` в режиме `pr`: код 0, коммита слияния нет, заголовок и тело MR/PR.
const PR_OUTPUT = `${JSON.stringify({
  command: "integrate",
  ok: true,
  exit_code: 0,
  result: {
    intent: INTENT,
    target: { kind: "bolt", id: BOLT },
    topic: "feature/x",
    branch: BRANCH,
    mode: "pr",
    title: PR_TITLE,
    body: `${PR_SUMMARY}\n\n## Changes\n\n- src/short/a.ts`,
  },
})}\n`;

// EN: Statuses a run has after it ended; an active run has none of them and `ended: null`.
// RU: Статусы запуска после его завершения; у активного запуска нет ни одного из них и `ended: null`.
const ENDED_STATUSES = ["finished", "integrated", "failed"];

// EN: A process result of a fake process runner.
// RU: Результат процесса поддельного запуска процессов.
function processResult(
  argv: readonly string[],
  status: number,
  stdout = "",
  stderr = "",
): ExecResult {
  return {
    argv,
    status,
    signal: null,
    stdout,
    stderr,
    stdoutBytes: Buffer.from(stdout),
    durationMs: 0,
  };
}

// EN: Recorded steps whose integrate step returns the given output.
// RU: Записанные шаги, чей шаг интеграции возвращает заданный вывод.
function stepsWithIntegrate(
  topicRoot: string,
  output: { exitCode: number; stdout: string; stderr: string },
): { steps: IntegrationSteps; order: string[]; eventsInputs: unknown[] } {
  const recorded = recordedSteps({ topicRoot, eventsCommitted: true });
  return {
    order: recorded.order,
    eventsInputs: recorded.eventsInputs,
    steps: {
      ...recorded.steps,
      integrate: () => {
        recorded.order.push("integrate");
        return Promise.resolve(output);
      },
    },
  };
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

describe("integration outcome of a finished run", () => {
  it("run-finish-integration-state#AC-1 with bolt_integration pr the bolt is not taken as merged: the run stays active, is not integrated and the MR/PR text is reported", async () => {
    // EN: Arrange: `aidlc-git integrate --json` exits 0 in mode pr and merges nothing.
    // RU: Подготовка: `aidlc-git integrate --json` завершается с кодом 0 в режиме pr и ничего не сливает.
    const root = rootWithRun();
    const recorded = stepsWithIntegrate(TOPIC_ROOT, {
      exitCode: 0,
      stdout: PR_OUTPUT,
      stderr: "",
    });

    // EN: Act.
    // RU: Действие.
    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    // EN: Assert: no integrated status, the run keeps `ended: null`, the MR/PR text is in the result.
    // RU: Проверка: статуса integrated нет, запуск сохраняет `ended: null`, текст MR/PR есть в результате.
    expect(recorded.order).toContain("integrate");
    expect(result.status).not.toBe("integrated");
    expect(result.run.ended).toBeNull();
    expect(JSON.stringify(result)).toContain(PR_TITLE);
    expect(JSON.stringify(result)).toContain(PR_SUMMARY);
    const runs = await schedulerRuns(root);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.ended).toBeNull();
    expect(ENDED_STATUSES).not.toContain(runs[0]?.status);
  });

  it("run-finish-integration-state#AC-1 the real integrate step runs aidlc-git integrate with --json and its pr result leaves the run active and not integrated", async () => {
    // EN: Arrange: a real topic repository; the process runner answers `aidlc-git integrate` with the pr result and
    // EN: every other git call with an empty success.
    // RU: Подготовка: настоящий репозиторий topic; запуск процессов отвечает на `aidlc-git integrate` результатом pr, а
    // RU: на остальные вызовы git - пустым успехом.
    const topic = makeRepo();
    const root = rootWithRun();
    const recorded = recordedSteps({ topicRoot: topic, eventsCommitted: true });
    const calls: string[][] = [];
    const exec: RunExec = (argv) => {
      calls.push([...argv]);
      return Promise.resolve(
        argv.includes("integrate")
          ? processResult(argv, 0, PR_OUTPUT)
          : processResult(argv, 0),
      );
    };

    // EN: Act: the real integrate step.
    // RU: Действие: настоящий шаг интеграции.
    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      {
        steps: {
          topicRoot: recorded.steps.topicRoot,
          complete: recorded.steps.complete,
          commitEvents: recorded.steps.commitEvents,
        },
        exec,
      },
    );

    // EN: Assert: one `aidlc-git integrate ... --json`; the run is active and not integrated.
    // RU: Проверка: один вызов `aidlc-git integrate ... --json`; запуск активен и не интегрирован.
    const integrations = calls.filter((argv) => argv.includes("integrate"));
    expect(integrations).toHaveLength(1);
    expect(integrations[0]).toEqual(
      expect.arrayContaining(["--bolt", BOLT, "--intent", INTENT, "--json"]),
    );
    expect(result.status).not.toBe("integrated");
    expect(JSON.stringify(result)).toContain(PR_TITLE);
    const runs = await schedulerRuns(root);
    expect(runs[0]?.ended).toBeNull();
    expect(ENDED_STATUSES).not.toContain(runs[0]?.status);
  });

  it("run-finish-integration-state#AC-2 a non-zero exit of aidlc-git integrate leaves the run active with the reason, for a conflict and for a refusal", async () => {
    const cases: readonly {
      label: string;
      exitCode: number;
      stderr: string;
      reason: string;
    }[] = [
      {
        label: "conflict",
        exitCode: 6,
        stderr: CONFLICT_TEXT,
        reason: `aidlc-git integrate --intent ${INTENT} --bolt ${BOLT} --continue`,
      },
      {
        label: "refusal",
        exitCode: 3,
        stderr: `error: work branch ${BRANCH} has no worktree in git worktree list; nothing merged\n`,
        reason: `work branch ${BRANCH} has no worktree in git worktree list; nothing merged`,
      },
    ];
    for (const { label, exitCode, stderr, reason } of cases) {
      // EN: Arrange: `aidlc-git integrate` exits non-zero.
      // RU: Подготовка: `aidlc-git integrate` завершается с ненулевым кодом.
      const root = rootWithRun();
      const recorded = stepsWithIntegrate(TOPIC_ROOT, {
        exitCode,
        stdout: "",
        stderr,
      });

      // EN: Act.
      // RU: Действие.
      const result = await integrateRun(
        { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
        { steps: recorded.steps },
      );

      // EN: Assert: the integrate code, the reason, no events commit, the run active with its status.
      // RU: Проверка: код интеграции, причина, коммита событий нет, запуск активен со своим статусом.
      expect(result.exitCode, label).toBe(exitCode);
      expect(result.status, label).not.toBe("integrated");
      expect(JSON.stringify(result), label).toContain(reason);
      expect(recorded.eventsInputs, label).toEqual([]);
      expect(result.run.ended, label).toBeNull();
      const runs = await schedulerRuns(root);
      expect(runs, label).toHaveLength(1);
      expect(runs[0], label).toMatchObject({
        bolt: BOLT,
        status: "running",
        ended: null,
      });
    }
  });

  it("run-finish-integration-state#AC-3 a merged run is marked integrated only after the events commit", async () => {
    // EN: Arrange: the events step records the status of the run at the moment of the events commit.
    // RU: Подготовка: шаг событий записывает статус запуска в момент коммита событий.
    const root = rootWithRun();
    const recorded = recordedSteps({ topicRoot: TOPIC_ROOT });
    const seen: string[] = [];
    const commitEvents: IntegrationSteps["commitEvents"] = async () => {
      const runs = await schedulerRuns(root);
      seen.push(String(runs[0]?.status));
      return { committed: true, sha: "1".repeat(40) };
    };

    // EN: Act.
    // RU: Действие.
    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: { ...recorded.steps, commitEvents } },
    );

    // EN: Assert: finished during the events commit, integrated after it.
    // RU: Проверка: finished во время коммита событий, integrated после него.
    expect(seen).toEqual(["finished"]);
    expect(result).toMatchObject({
      status: "integrated",
      events: { committed: true, sha: "1".repeat(40) },
    });
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "integrated", ended: NOW });
  });

  it("run-finish-integration-state#AC-3 a refused events commit is reported with its cause and the run stays finished, not integrated", async () => {
    // EN: Arrange: the events commit is refused by git.
    // RU: Подготовка: коммит событий отклонен git.
    const root = rootWithRun();
    const recorded = recordedSteps({ topicRoot: TOPIC_ROOT });
    const cause = `fatal: Unable to create '${TOPIC_ROOT}/.git/index.lock': File exists.`;
    const commitEvents: IntegrationSteps["commitEvents"] = () =>
      Promise.reject(
        new RefusalError(
          `commit the event log: git commit --quiet --only -m chore(${INTENT}): record coordinator events -- memory-bank/intents/${INTENT}/events.jsonl exited with 128: ${cause}`,
        ),
      );

    // EN: Act.
    // RU: Действие.
    const outcome = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: { ...recorded.steps, commitEvents } },
    ).then(
      (result): unknown => result,
      (error: unknown) => error,
    );

    // EN: Assert: an error naming the cause; the run is finished and retryable, never integrated.
    // RU: Проверка: ошибка с причиной; запуск finished и может быть повторен, но не integrated.
    expect(outcome, messageOf(outcome)).toBeInstanceOf(Error);
    expect(messageOf(outcome)).toContain("index.lock");
    expect(messageOf(outcome)).toMatch(/event/i);
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({
      bolt: BOLT,
      status: "finished",
      ended: NOW,
    });
  });

  it("run-finish-integration-state#AC-4 two finishes in one topic worktree run their integrations one after the other under a lock in the git common dir", async () => {
    // EN: Arrange: two active runs of two bolts with one topic worktree; the integrate step counts the integrations in
    // EN: flight and lists the lock entries of the git common dir while it runs.
    // RU: Подготовка: два активных запуска двух болтов с одним worktree topic; шаг интеграции считает одновременные
    // RU: интеграции и перечисляет записи блокировок общего каталога git во время работы.
    const topic = makeRepo();
    const root = rootWithRun();
    const other = B.long;
    writeFiles(root, {
      [`memory-bank/bolts/${other}/bolt.md`]: `---\nid: ${other}\nunit: core\nintent: ${INTENT}\ntype: simple-construction-bolt\nstatus: planned\nstories: []\n---\n\n# Bolt\n`,
    });
    writeSchedulerRuns(root, [
      schedulerRun(BOLT, {
        backend: "subagent",
        worktree: WORKTREE,
        branch: BRANCH,
        handle: "agent-1",
        status: "running",
        started: STARTED,
      }),
      schedulerRun(other, {
        backend: "subagent",
        worktree: `/work/trees/bolt-${other}`,
        branch: `bolt/${other}`,
        handle: "agent-2",
        status: "running",
        started: STARTED,
      }),
    ]);
    const recorded = recordedSteps({ topicRoot: topic });
    const locks = join(topic, ".git", "aidlc");
    let inFlight = 0;
    let most = 0;
    const seenLocks: string[][] = [];
    const integrate: IntegrationSteps["integrate"] = async () => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      seenLocks.push(existsSync(locks) ? readdirSync(locks) : []);
      await sleep(300);
      inFlight -= 1;
      return { exitCode: 0, stdout: "", stderr: "" };
    };
    const steps = { ...recorded.steps, integrate };

    // EN: Act: both finishes at once.
    // RU: Действие: оба завершения одновременно.
    const results = await Promise.all(
      [BOLT, other].map((bolt) =>
        integrateRun(
          { root, intent: INTENT, bolt, outcome: "completed", now: clock },
          { steps },
        ),
      ),
    );

    // EN: Assert: never two integrations at once; each ran while a finish lock existed; both integrated.
    // RU: Проверка: никогда двух интеграций одновременно; каждая шла при существующей блокировке finish; обе интегрированы.
    expect(most).toBe(1);
    expect(seenLocks).toHaveLength(2);
    for (const entries of seenLocks) {
      expect(
        entries.filter(
          (name) => name.startsWith("finish-") && name.endsWith(".lock"),
        ),
        `entries of ${locks}: ${entries.join(", ")}`,
      ).toHaveLength(1);
    }
    expect(results.map((result) => result.status)).toEqual([
      "integrated",
      "integrated",
    ]);
  });
});

describe("named causes of the integration of a finished run", () => {
  it("run-named-causes#AC-1 a failing git command of the integration names the git failure, the command and the topic worktree and leaves the run active", async () => {
    // EN: Arrange: a real topic repository whose `git status` fails in the integrate step.
    // RU: Подготовка: настоящий репозиторий topic, чей `git status` в шаге интеграции завершается сбоем.
    const topic = makeRepo();
    const root = rootWithRun();
    const recorded = recordedSteps({ topicRoot: topic });
    const exec: RunExec = (argv, options?: ExecOptions) =>
      argv[0] === "git" && argv[1] === "status"
        ? Promise.resolve(
            processResult(
              argv,
              128,
              "",
              "fatal: index file smaller than expected\n",
            ),
          )
        : realExec(argv, options);

    // EN: Act: the real integrate step.
    // RU: Действие: настоящий шаг интеграции.
    const outcome = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      {
        steps: {
          topicRoot: recorded.steps.topicRoot,
          complete: recorded.steps.complete,
          commitEvents: recorded.steps.commitEvents,
        },
        exec,
      },
    ).then(
      (result): unknown => result,
      (error: unknown) => error,
    );

    // EN: Assert: the class, the command and the path are named; the run is still active.
    // RU: Проверка: названы класс, команда и путь; запуск по-прежнему активен.
    expect(outcome, messageOf(outcome)).toBeInstanceOf(Error);
    expect(messageOf(outcome)).toMatch(/git failure/i);
    expect(messageOf(outcome)).toContain("git status");
    expect(messageOf(outcome)).toContain(topic);
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ bolt: BOLT, ended: null });
  });
});
