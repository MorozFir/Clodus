// EN: Tests of `aidlc-run finish`: one run record per run with the backend and the rule, the end of the run in the run
// EN: state, refusals and usage errors; old run records stay readable; the integration of a completed run (completion,
// EN: `aidlc-git integrate` from the topic worktree, integrated status, events commit) on real git repositories and with
// EN: injected steps (stories bolt-runner-contract AC-7, EC-5, EC-6, backend-selection AC-6, stage-delegation-reconcile
// EN: EC-1, aidlc-run-wiring AC-4, EC-3, EC-4, EC-5).
// RU: Тесты `aidlc-run finish`: одна запись запуска на запуск с бэкендом и правилом, завершение запуска в состоянии
// RU: запусков, отказы и ошибки использования; старые записи запусков остаются читаемыми; интеграция завершенного
// RU: запуска (завершение, `aidlc-git integrate` из worktree topic, статус integrated, коммит событий) на настоящих
// RU: git-репозиториях и с подставленными шагами (истории bolt-runner-contract AC-7, EC-5, EC-6, backend-selection AC-6,
// RU: stage-delegation-reconcile EC-1, aidlc-run-wiring AC-4, EC-3, EC-4, EC-5).
// EN: Isolation of `finish` from the bolt worktree: no planted executable of the bolt worktree runs, a bolt record that is
// EN: not complete and committed is refused, `aidlc-git integrate` comes from the running toolkit even with
// EN: `AIDLC_GIT_BIN` pinned, and a worker is refused before any write (stories finish-no-worktree-code AC-1, AC-2, AC-3,
// EN: finish-refused-for-worker AC-1, worker-completes-record-order AC-1).
// RU: Изоляция `finish` от worktree болта: ни один подложенный исполняемый файл worktree болта не запускается, запись
// RU: болта, не завершенная и не закоммиченная, отклоняется, `aidlc-git integrate` берется из запущенного инструментария
// RU: даже при заданном `AIDLC_GIT_BIN`, а рабочий получает отказ до любой записи (истории finish-no-worktree-code AC-1,
// RU: AC-2, AC-3, finish-refused-for-worker AC-1, worker-completes-record-order AC-1).
// EN: One run record per run on a retried finish, the pr mode and a conflict leave the run active, named causes of a
// EN: missing bolt worktree and a bad run entry (stories run-start-admission-lock AC-2, run-finish-integration-state
// EN: AC-1, AC-2, run-named-causes AC-1).
// RU: Одна запись запуска на запуск при повторном finish, режим pr и конфликт оставляют запуск активным, именованные
// RU: причины отсутствующего worktree болта и плохой записи запуска (истории run-start-admission-lock AC-2,
// RU: run-finish-integration-state AC-1, AC-2, run-named-causes AC-1).
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, sep } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  PACKAGE_ROOT,
  REPOSITORY_ROOT,
  gitSync,
  makeExecutable,
  makeTempDir,
} from "../shared/test-helpers.js";
import { exec as realExec, type ExecOptions } from "../shared/exec.js";
import { exitCodeOf } from "../shared/errors.js";
import { runModelsCli } from "../models/cli/main.js";
import { serializeRunRecord, validateRunRecord } from "../models/runs/log.js";
import { makeRecord } from "../models/runs/test-helpers.js";
import { finishRun } from "./finish.js";
import { evaluateBoltCost } from "./cost/warning.js";
import type { IntegrationSteps } from "./integration.js";
import type { RunEntry as SchedulerRunEntry } from "./scheduler/types.js";
import { GIT_ENTRY } from "./start.js";
import { RunRefusedError, type Env, type RunExec } from "./types.js";
import {
  B,
  INTENT,
  NOW,
  WORKER_STAGE,
  cleanEnv,
  cleanupTempDirs,
  copyRepositoryFile,
  jsonLines,
  makeFakeExec,
  makeRunFixture,
  recordedSteps,
  resultOf,
  runEntryOf,
  runRun,
  runStateFile,
  runStateText,
  runsLog,
  schedulerRuns,
  startBolt,
  writeFiles,
  type FakeExec,
  type RecordedSteps,
  type RunFixture,
  type RunResult,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: `aidlc-run finish` with integration steps that succeed and are recorded, so no bolt is merged.
// RU: `aidlc-run finish` с шагами интеграции, которые завершаются успешно и записываются, поэтому болт не сливается.
function finish(
  fixture: RunFixture,
  bolt: string,
  args: readonly string[],
  steps: RecordedSteps = recordedSteps({ topicRoot: fixture.root }),
): Promise<RunResult> {
  return runRun(fixture, ["finish", bolt, ...args, "--json"], {
    env: cleanEnv(),
    ports: { integration: steps.steps },
  });
}

function notesOf(line: Record<string, unknown> | undefined): string[] {
  const notes = line?.["notes"];
  return Array.isArray(notes) ? (notes as string[]) : [];
}

describe("aidlc-run finish", () => {
  it("bolt-runner-contract#AC-7 appends exactly one run record with the backend, the outcome and the rule, ends the run, and refuses a second finish", async () => {
    const fixture = makeRunFixture();
    await startBolt(fixture, B.short, "subagent");
    expect(runEntryOf(fixture.root, B.short)?.["ended"] ?? null).toBeNull();
    const run = await finish(fixture, B.short, [
      "--outcome",
      "completed",
      "--observed-model",
      "sonnet",
    ]);
    expect(run.code, run.stderr).toBe(0);
    const lines = jsonLines(runsLog(fixture.root, B.short));
    expect(lines).toHaveLength(1);
    const line = lines[0];
    expect(validateRunRecord(line).ok).toBe(true);
    expect(line).toMatchObject({
      stage: WORKER_STAGE,
      bolt: B.short,
      executor: "subagent",
      outcome: "completed",
      model: "sonnet",
      observed_model: "sonnet",
    });
    expect(notesOf(line)).toContain("backend-rule:flag");
    const entry = runEntryOf(fixture.root, B.short);
    expect(typeof entry?.["ended"]).toBe("string");
    const second = await finish(fixture, B.short, ["--outcome", "failed"]);
    expect(second.code).toBe(3);
    expect(jsonLines(runsLog(fixture.root, B.short))).toHaveLength(1);
  });

  it("bolt-runner-contract#AC-7 a failed orca run is recorded with executor orca and outcome failed", async () => {
    const fixture = makeRunFixture();
    await startBolt(fixture, B.long, "orca");
    const run = await finish(fixture, B.long, ["--outcome", "failed"]);
    expect(run.code, run.stderr).toBe(0);
    const lines = jsonLines(runsLog(fixture.root, B.long));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      executor: "orca",
      outcome: "failed",
      model: "sonnet",
    });
    expect(notesOf(lines[0])).toContain("backend-rule:flag");
  });

  it("backend-selection#AC-6 the run record carries the selected backend in executor and the table rule in the note", async () => {
    const fixture = makeRunFixture();
    const reachable = makeFakeExec(fixture, { orca: "reachable" });
    const auto = await runRun(fixture, ["start", B.long, "--json"], {
      exec: reachable.exec,
    });
    expect(auto.code, auto.stderr).toBe(0);
    const unreachable = makeFakeExec(fixture, { orca: "missing" });
    const fallback = await runRun(fixture, ["start", B.many, "--json"], {
      exec: unreachable.exec,
    });
    expect(fallback.code, fallback.stderr).toBe(0);
    expect(
      (await finish(fixture, B.long, ["--outcome", "completed"])).code,
    ).toBe(0);
    expect(
      (await finish(fixture, B.many, ["--outcome", "completed"])).code,
    ).toBe(0);
    const long = jsonLines(runsLog(fixture.root, B.long))[0];
    expect(long?.["executor"]).toBe("orca");
    expect(notesOf(long)).toContain("backend-rule:long-bolt");
    const many = jsonLines(runsLog(fixture.root, B.many))[0];
    expect(many?.["executor"]).toBe("subagent");
    expect(notesOf(many)).toContain("backend-rule:subagent-fallback");
  });

  it("bolt-runner-contract#EC-5 finish of a bolt that was never started exits 3 and writes no run record", async () => {
    const fixture = makeRunFixture();
    const run = await finish(fixture, B.short, ["--outcome", "completed"]);
    expect(run.code).toBe(3);
    expect(existsSync(runsLog(fixture.root, B.short))).toBe(false);
  });

  it("bolt-runner-contract#EC-6 an unknown outcome exits 2 and changes nothing", async () => {
    const fixture = makeRunFixture();
    await startBolt(fixture, B.short, "subagent");
    const run = await finish(fixture, B.short, ["--outcome", "done"]);
    expect(run.code).toBe(2);
    expect(existsSync(runsLog(fixture.root, B.short))).toBe(false);
    expect(runEntryOf(fixture.root, B.short)?.["ended"] ?? null).toBeNull();
  });

  it("stage-delegation-reconcile#EC-1 run records written by the stage path stay readable by aidlc-models report next to a runner record", async () => {
    const fixture = makeRunFixture();
    const file = runsLog(fixture.root, B.short);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      serializeRunRecord(
        makeRecord({
          bolt: B.short,
          stage: "verify.implementer",
          client: "claude-code",
          executor: "orca",
          model: "sonnet",
          observed_model: "sonnet",
          notes: [],
        }),
      ),
    );
    await startBolt(fixture, B.short, "subagent");
    expect(
      (await finish(fixture, B.short, ["--outcome", "completed"])).code,
    ).toBe(0);
    expect(jsonLines(file)).toHaveLength(2);
    let stdout = "";
    let stderr = "";
    const code = await runModelsCli(["report", "--bolt", B.short, "--json"], {
      stdout: (text) => {
        stdout += text;
      },
      stderr: (text) => {
        stderr += text;
      },
      env: {},
      cwd: fixture.root,
    });
    expect(code, stderr).toBe(0);
    // EN: Extension 2 (F3): a runner record without usage is listed under `usage_unknown`, the stage-path line with
    // EN: usage under `by_stage`; both lines are read.
    // RU: Расширение 2 (F3): запись исполнителя без расхода перечислена в `usage_unknown`, строка пути стадий с
    // RU: расходом - в `by_stage`; обе строки прочитаны.
    const report = (
      JSON.parse(stdout) as {
        report?: {
          by_stage?: { key: string }[];
          usage_unknown?: { stage: string; executor: string }[];
        };
      }
    ).report;
    const stages = [
      ...(report?.by_stage ?? []).map((row) => row.key),
      ...(report?.usage_unknown ?? []).map((row) => row.stage),
    ];
    expect(stages).toEqual(
      expect.arrayContaining(["verify.implementer", WORKER_STAGE]),
    );
    expect((report?.by_stage ?? []).map((row) => row.key)).toContain(
      "verify.implementer",
    );
    expect(report?.usage_unknown ?? []).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ stage: WORKER_STAGE, executor: "subagent" }),
      ]),
    );
  });
});

const TOPIC = "feature/x";
const EVENTS = `memory-bank/intents/${INTENT}/events.jsonl`;
const EVENTS_SUBJECT = `chore(${INTENT}): record coordinator events`;

// EN: One coordinator event line of the fixture intent.
// RU: Одна строка события координатора намерения фикстуры.
const EVENT_LINE = `${JSON.stringify({
  type: "question",
  id: "q-0000000a",
  intent: INTENT,
  kind: "procedural",
  question: "Resume after the red gate?",
  options: ["resume", "stop"],
  recommendation: "resume",
  asked_at: NOW,
})}\n`;

// EN: Real path of a path that may be gone (integrate removes the bolt worktree): the parent is resolved instead.
// RU: Реальный путь пути, которого может уже не быть (integrate удаляет worktree болта): разрешается родитель.
const real = (path: string): string =>
  existsSync(path)
    ? realpathSync(path)
    : join(realpathSync(dirname(path)), basename(path));

// EN: State of the bolt record the worker leaves before it reports done: completed and committed (the order "worker
// EN: completes the record, coordinator finishes"), still in progress, or completed in the working tree only.
// RU: Состояние записи болта, которое рабочий оставляет перед сообщением о завершении: завершена и закоммичена (порядок
// RU: "рабочий завершает запись, координатор завершает запуск"), еще в работе или завершена только в рабочем дереве.
type RecordState = "complete" | "in-progress" | "complete-uncommitted";

interface WorkedBoltOptions {
  readonly record?: RecordState;
  // EN: Executable markers committed by the worker on its bolt branch.
  // RU: Исполняемые маркеры, закоммиченные рабочим в ветке болта.
  readonly plant?: Planted;
}

function setRecordStatus(worktree: string, bolt: string, status: string): void {
  const record = join(worktree, "memory-bank", "bolts", bolt, "bolt.md");
  writeFileSync(
    record,
    readFileSync(record, "utf8").replace(/^status: .*$/m, `status: ${status}`),
  );
}

// EN: A started bolt whose worker committed its work and left its record in the given state (completed and committed by
// EN: default), as a worker does before it reports done.
// RU: Запущенный болт, чей рабочий закоммитил работу и оставил запись в заданном состоянии (по умолчанию завершена и
// RU: закоммичена), как рабочий делает перед сообщением о завершении.
async function workedBolt(
  fixture: RunFixture,
  fake: FakeExec,
  bolt: string,
  options: WorkedBoltOptions = {},
): Promise<string> {
  const result = await startBolt(fixture, bolt, "subagent", fake);
  const worktree = String(result["worktree"]);
  setRecordStatus(worktree, bolt, "in-progress");
  mkdirSync(join(worktree, "src", "simple"), { recursive: true });
  writeFileSync(
    join(worktree, "src", "simple", "work.ts"),
    "export const work = 1;\n",
  );
  if (options.plant !== undefined) {
    plantMarkers(worktree, options.plant);
  }
  gitSync(worktree, "add", "-A");
  gitSync(worktree, "commit", "-q", "-m", "feat(core): simple work");
  const state = options.record ?? "complete";
  if (state !== "in-progress") {
    setRecordStatus(worktree, bolt, "complete");
  }
  if (state === "complete") {
    gitSync(worktree, "add", "-A");
    gitSync(
      worktree,
      "commit",
      "-q",
      "-m",
      `chore(${INTENT}): complete bolt ${bolt}`,
    );
  }
  return worktree;
}

function subjectsOn(fixture: RunFixture, branch: string): string[] {
  return gitSync(fixture.root, "log", branch, "--format=%s").split("\n");
}

// EN: The bolt branch commit merged into the topic branch by the merge commit with the `Bolt:` trailer of `bolt`, or
// EN: `null` when the topic branch holds no such merge.
// RU: Коммит ветки болта, слитый в ветку topic коммитом слияния с трейлером `Bolt:` болта `bolt`, или `null`, если такого
// RU: слияния в ветке topic нет.
function mergedTip(fixture: RunFixture, bolt: string): string | null {
  const parents = gitSync(
    fixture.root,
    "log",
    TOPIC,
    "--merges",
    "--format=%P",
    `--grep=Bolt: ${bolt}`,
  )
    .split("\n")[0]
    ?.split(" ");
  return parents?.[1] ?? null;
}

describe("aidlc-run finish integration on real git repositories", () => {
  it("aidlc-run-wiring#AC-4 finish integrates the bolt branch whose record the worker completed, from the topic worktree, without running the completion script, marks the run integrated and commits the events", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    await workedBolt(fixture, fake, B.simple);
    const boltTip = gitSync(fixture.root, "rev-parse", `bolt/${B.simple}`);
    mkdirSync(dirname(join(fixture.root, EVENTS)), { recursive: true });
    writeFileSync(join(fixture.root, EVENTS), EVENT_LINE);

    const run = await runRun(
      fixture,
      ["finish", B.simple, "--outcome", "completed", "--json"],
      { exec: fake.exec, env: cleanEnv() },
    );

    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(0);
    // EN: The worker completed the record; finish runs no completion script and adds no commit to the bolt branch.
    // RU: Запись завершил рабочий; finish не запускает скрипт завершения и не добавляет коммитов в ветку болта.
    expect(fake.completeCalls()).toEqual([]);
    expect(mergedTip(fixture, B.simple)).toBe(boltTip);
    const integrations = fake
      .gitCallsIn()
      .filter((call) => call.args[0] === "integrate");
    expect(integrations).toHaveLength(1);
    expect(integrations[0]?.args).toEqual(
      expect.arrayContaining([
        "--bolt",
        B.simple,
        "--intent",
        INTENT,
        "--json",
      ]),
    );
    expect(integrations[0]?.args).not.toContain("--continue");
    expect(real(integrations[0]?.cwd ?? "")).toBe(real(fixture.root));
    expect(gitSync(fixture.root, "log", TOPIC, "--format=%B")).toContain(
      `Bolt: ${B.simple}`,
    );
    expect(gitSync(fixture.root, "show", `${TOPIC}:src/simple/work.ts`)).toBe(
      "export const work = 1;",
    );
    expect(
      gitSync(
        fixture.root,
        "show",
        `${TOPIC}:memory-bank/bolts/${B.simple}/bolt.md`,
      ),
    ).toMatch(/^status: complete$/m);
    const runs = await schedulerRuns(fixture.root);
    expect(runs.at(-1)).toMatchObject({
      bolt: B.simple,
      status: "integrated",
      ended: NOW,
    });
    expect(subjectsOn(fixture, TOPIC)).toContain(EVENTS_SUBJECT);
    expect(gitSync(fixture.root, "status", "--porcelain", "--", EVENTS)).toBe(
      "",
    );
    expect(gitSync(fixture.root, "show", `${TOPIC}:${EVENTS}`)).toBe(
      EVENT_LINE.trim(),
    );
    const records = jsonLines(runsLog(fixture.root, B.simple));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ outcome: "completed" });
  });

  it("aidlc-run-wiring#EC-5 finish without uncommitted event lines integrates the run and creates no events commit", async () => {
    const fixture = makeRunFixture();
    mkdirSync(dirname(join(fixture.root, EVENTS)), { recursive: true });
    writeFileSync(join(fixture.root, EVENTS), EVENT_LINE);
    gitSync(fixture.root, "add", EVENTS);
    gitSync(fixture.root, "commit", "-q", "-m", "chore(core): seed events");
    const fake = makeFakeExec(fixture);
    await workedBolt(fixture, fake, B.simple);

    const run = await runRun(
      fixture,
      ["finish", B.simple, "--outcome", "completed", "--json"],
      { exec: fake.exec, env: cleanEnv() },
    );

    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(0);
    expect(gitSync(fixture.root, "log", TOPIC, "--format=%B")).toContain(
      `Bolt: ${B.simple}`,
    );
    const runs = await schedulerRuns(fixture.root);
    expect(runs.at(-1)).toMatchObject({
      bolt: B.simple,
      status: "integrated",
    });
    expect(subjectsOn(fixture, TOPIC)).not.toContain(EVENTS_SUBJECT);
  });
});

// EN: Text `aidlc-git integrate` prints for a conflicting merge.
// RU: Текст, который `aidlc-git integrate` печатает при конфликтующем слиянии.
function conflictText(fixture: RunFixture, bolt: string): string {
  return [
    `error: merge of bolt/${bolt} into ${TOPIC} conflicts in: src/short/a.ts; the merge was aborted and ${fixture.root} is on 0123abc`,
    `resolve the conflicts on the topic branch ${TOPIC}, in the topic worktree ${fixture.root}:`,
    `  1. git merge --no-ff --no-commit bolt/${bolt}`,
    "  2. resolve the conflicting files and stage them with git add",
    `  3. aidlc-git integrate --intent ${INTENT} --bolt ${bolt} --continue`,
    "",
  ].join("\n");
}

describe("aidlc-run finish integration with injected steps", () => {
  it("run-finish-integration-state#AC-2 an integration conflict leaves the run active and not integrated, commits no events, prints the --continue procedure and exits with the integrate code", async () => {
    // EN: Arrange: a started bolt whose integration conflicts.
    // RU: Подготовка: запущенный болт, чья интеграция конфликтует.
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { gitStart: "simulated" });
    await startBolt(fixture, B.short, "subagent", fake);
    const steps = recordedSteps({
      topicRoot: fixture.root,
      integrateExit: 6,
      integrateStderr: conflictText(fixture, B.short),
      eventsCommitted: true,
    });

    // EN: Act.
    // RU: Действие.
    const run = await finish(
      fixture,
      B.short,
      ["--outcome", "completed"],
      steps,
    );

    // EN: Assert: the integrate code and the procedure; the run keeps `ended: null`; one run record.
    // RU: Проверка: код интеграции и процедура; запуск сохраняет `ended: null`; одна запись запуска.
    expect(run.code).toBe(6);
    expect(`${run.stdout}\n${run.stderr}`).toContain(
      `aidlc-git integrate --intent ${INTENT} --bolt ${B.short} --continue`,
    );
    expect(steps.integrateInputs).toEqual([
      { topicRoot: fixture.root, intent: INTENT, bolt: B.short },
    ]);
    expect(steps.eventsInputs).toEqual([]);
    expect(resultOf(run)["ended"]).toBeNull();
    expect(resultOf(run)["status"]).not.toBe("integrated");
    const runs = await schedulerRuns(fixture.root);
    expect(runs).toHaveLength(1);
    expect(runs.at(-1)?.ended).toBeNull();
    expect(["finished", "integrated", "failed"]).not.toContain(
      runs.at(-1)?.status,
    );
    expect(jsonLines(runsLog(fixture.root, B.short))).toHaveLength(1);
  });

  it("aidlc-run-wiring#EC-3 finish --outcome failed marks the run failed without completion, integration or events commit", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { gitStart: "simulated" });
    await startBolt(fixture, B.short, "subagent", fake);
    const steps = recordedSteps({ topicRoot: fixture.root });

    const run = await finish(fixture, B.short, ["--outcome", "failed"], steps);

    expect(run.code, run.stderr).toBe(0);
    expect(steps.completeInputs).toEqual([]);
    expect(steps.integrateInputs).toEqual([]);
    expect(steps.eventsInputs).toEqual([]);
    const runs = await schedulerRuns(fixture.root);
    expect(runs.at(-1)).toMatchObject({
      bolt: B.short,
      status: "failed",
      ended: NOW,
    });
    const records = jsonLines(runsLog(fixture.root, B.short));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ outcome: "failed" });
  });

  it("aidlc-run-wiring#EC-4 finish of a session bolt marks the run integrated without calling aidlc-git integrate", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { gitStart: "simulated" });
    await startBolt(fixture, B.short, "session", fake);
    const steps = recordedSteps({ topicRoot: fixture.root });

    const run = await finish(
      fixture,
      B.short,
      ["--outcome", "completed"],
      steps,
    );

    expect(run.code, run.stderr).toBe(0);
    expect(steps.integrateInputs).toEqual([]);
    expect(fake.gitCalls().filter((call) => call[0] === "integrate")).toEqual(
      [],
    );
    const runs = await schedulerRuns(fixture.root);
    expect(runs.at(-1)).toMatchObject({
      bolt: B.short,
      backend: "session",
      status: "integrated",
      ended: NOW,
    });
  });
});

// EN: Marker templates and the toolkit paths of a work tree.
// RU: Шаблоны маркеров и пути инструментария в рабочем дереве.
const MARKER_DIR = join(
  PACKAGE_ROOT,
  "testdata",
  "bolt-execution-finish-isolation-93c27685",
);
const COMPLETE_SCRIPT = ".specsmd/aidlc/scripts/bolt-complete.cjs";
const LAUNCHER = "integrations/specsmd/bin/aidlc-git";
const DIST_ENTRY = "integrations/specsmd/dist/bin/aidlc-git.js";
const GIT_WORD = /^aidlc-git(?:\.js|\.ts)?$/;

// EN: Executable paths of a bolt worktree that a finish could reach: the completion script, the `aidlc-git` launcher,
// EN: the dist entry, other toolkit scripts and launchers, a package binary and a plain script.
// RU: Исполняемые пути worktree болта, до которых мог бы дойти finish: скрипт завершения, лаунчер `aidlc-git`, вход dist,
// RU: другие скрипты и лаунчеры инструментария, бинарник пакета и обычный скрипт.
const PLANTED_PATHS: readonly string[] = [
  COMPLETE_SCRIPT,
  ".specsmd/aidlc/scripts/status-integrity.cjs",
  LAUNCHER,
  "integrations/specsmd/bin/aidlc-run",
  DIST_ENTRY,
  "integrations/specsmd/dist/bin/aidlc-run.js",
  "node_modules/.bin/aidlc-git",
  "tools/finish-step.sh",
];

// EN: Markers to plant in a work tree and the directory, outside every work tree, where a marker that runs leaves its
// EN: evidence file.
// RU: Маркеры для размещения в рабочем дереве и каталог вне всех рабочих деревьев, куда запущенный маркер пишет файл-
// RU: свидетельство.
interface Planted {
  readonly paths: readonly string[];
  readonly evidence: string;
}

// EN: Source of the marker at `path`: a node program for `.js`, `.cjs` and `.mjs`, a shell script otherwise.
// RU: Исходный текст маркера по пути `path`: программа node для `.js`, `.cjs` и `.mjs`, иначе shell-скрипт.
function markerSource(path: string, evidence: string): string {
  const node = /\.[cm]?js$/.test(path);
  const template = readFileSync(
    join(MARKER_DIR, node ? "marker-node.txt" : "marker-sh.txt"),
    "utf8",
  );
  return template.replace(
    "__EVIDENCE__",
    node ? JSON.stringify(evidence) : `'${evidence}'`,
  );
}

function plantMarkers(tree: string, planted: Planted): void {
  planted.paths.forEach((path, index) => {
    const full = join(tree, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(
      full,
      markerSource(path, join(planted.evidence, `${String(index)}.ran`)),
    );
    makeExecutable(full);
  });
}

// EN: Markers that ran, as `<planted path>: <evidence>`.
// RU: Запущенные маркеры в виде `<путь маркера>: <свидетельство>`.
function markersThatRan(planted: Planted): string[] {
  return readdirSync(planted.evidence)
    .sort()
    .map(
      (name) =>
        `${planted.paths[Number(name.replace(/\.ran$/, ""))] ?? name}: ${readFileSync(join(planted.evidence, name), "utf8").trim()}`,
    );
}

// EN: The trusted toolkit committed on the topic branch before the bolt starts: the real completion script and the real
// EN: `aidlc-git` launcher, the story of the bolt, and the packages the script loads (a link ignored by git).
// RU: Доверенный инструментарий, закоммиченный в ветку topic до старта болта: настоящие скрипт завершения и лаунчер
// RU: `aidlc-git`, история болта и пакеты, которые загружает скрипт (ссылка, игнорируемая git).
function installToolkit(fixture: RunFixture): void {
  const root = fixture.root;
  copyRepositoryFile(root, COMPLETE_SCRIPT);
  copyRepositoryFile(root, LAUNCHER);
  makeExecutable(join(root, LAUNCHER));
  writeFiles(root, {
    [`memory-bank/intents/${INTENT}/units/core/stories/simple-story.md`]: `---\nid: simple-story\nunit: core\nintent: ${INTENT}\nstatus: draft\nimplemented: false\n---\n\n# Story\n`,
  });
  symlinkSync(
    join(REPOSITORY_ROOT, "node_modules"),
    join(root, "node_modules"),
  );
  mkdirSync(join(root, ".git", "info"), { recursive: true });
  appendFileSync(join(root, ".git", "info", "exclude"), "/node_modules\n");
  gitSync(root, "add", "-A");
  gitSync(root, "commit", "-q", "-m", "chore(core): add the toolkit");
}

interface ProcessCall {
  readonly argv: readonly string[];
  readonly cwd: string | undefined;
}

// EN: Process runner of the isolation tests: records every call; the completion script runs for real, so whatever it
// EN: reaches runs too; every other call goes to the fake runner (`aidlc-git` in process, Orca answers, real git).
// RU: Запуск процессов тестов изоляции: записывает каждый вызов; скрипт завершения запускается по-настоящему, поэтому
// RU: запускается и все, до чего он доходит; прочие вызовы идут в поддельный запуск (`aidlc-git` в процессе, ответы
// RU: Orca, настоящий git).
function isolationExec(fake: FakeExec): {
  exec: RunExec;
  calls: ProcessCall[];
} {
  const calls: ProcessCall[] = [];
  const exec: RunExec = (argv, options?: ExecOptions) => {
    calls.push({ argv: [...argv], cwd: options?.cwd });
    if (argv.some((word) => basename(word) === "bolt-complete.cjs")) {
      return realExec(argv, options);
    }
    return fake.exec(argv, options);
  };
  return { exec, calls };
}

interface IsolatedBolt {
  readonly fixture: RunFixture;
  // EN: Recorded and real path of the bolt worktree.
  // RU: Записанный и реальный путь worktree болта.
  readonly trees: readonly string[];
  readonly planted: Planted;
  readonly exec: RunExec;
  readonly calls: ProcessCall[];
}

// EN: A fixture with the toolkit, a started bolt whose worker committed markers at `paths` and left its record in
// EN: `record`, and the recording process runner for the finish.
// RU: Фикстура с инструментарием, запущенный болт, чей рабочий закоммитил маркеры по путям `paths` и оставил запись в
// RU: состоянии `record`, и записывающий запуск процессов для finish.
async function isolatedBolt(
  record: RecordState,
  paths: readonly string[],
): Promise<IsolatedBolt> {
  const fixture = makeRunFixture();
  installToolkit(fixture);
  const fake = makeFakeExec(fixture);
  const planted = { paths, evidence: makeTempDir("aidlc-run-evidence-") };
  const worktree = await workedBolt(fixture, fake, B.simple, {
    record,
    plant: planted,
  });
  return {
    fixture,
    trees: [worktree, realpathSync(worktree)],
    planted,
    ...isolationExec(fake),
  };
}

const finishCompleted = (bolt: IsolatedBolt, env: Env): Promise<RunResult> =>
  runRun(
    bolt.fixture,
    ["finish", B.simple, "--outcome", "completed", "--json"],
    { exec: bolt.exec, env },
  );

const inside = (path: string, tree: string): boolean =>
  path === tree || path.startsWith(`${tree}${sep}`);

// EN: Calls whose program or script is a file of the bolt worktree (its recorded path and its real path, taken before
// EN: the finish, which may remove the worktree).
// RU: Вызовы, чья программа или скрипт - файл worktree болта (записанный путь и реальный путь, взятый до finish, который
// RU: может удалить worktree).
function callsOfWorktreeFiles(
  calls: readonly ProcessCall[],
  trees: readonly string[],
): string[] {
  return calls
    .filter((call) =>
      call.argv
        .slice(0, 2)
        .some((word) => trees.some((tree) => inside(word, tree))),
    )
    .map((call) => call.argv.join(" "));
}

const completionScriptCalls = (calls: readonly ProcessCall[]): string[] =>
  calls
    .filter((call) =>
      call.argv.some((word) => basename(word) === "bolt-complete.cjs"),
    )
    .map((call) => call.argv.join(" "));

// EN: Expected exit code of `finish --outcome completed` per record state: only a completed and committed record is
// EN: integrated; the others are refused (exit 3).
// RU: Ожидаемый код `finish --outcome completed` по состоянию записи: интегрируется только завершенная и закоммиченная
// RU: запись; остальные отклоняются (код 3).
const RECORD_CASES: readonly { record: RecordState; code: number }[] = [
  { record: "complete", code: 0 },
  { record: "in-progress", code: 3 },
];

describe("finish runs no code of the bolt worktree", () => {
  it("finish-no-worktree-code#AC-1 finish runs no planted marker of the bolt worktree (bolt-complete.cjs, launcher, dist file, other executable)", async () => {
    for (const { record, code } of RECORD_CASES) {
      // EN: Arrange: markers at every executable path of the bolt worktree, committed on the bolt branch.
      // RU: Подготовка: маркеры во всех исполняемых путях worktree болта, закоммиченные в ветке болта.
      const bolt = await isolatedBolt(record, PLANTED_PATHS);

      // EN: Act.
      // RU: Действие.
      const run = await finishCompleted(bolt, cleanEnv());

      // EN: Assert: no marker ran, no completion script and no file of the bolt worktree was started.
      // RU: Проверка: ни один маркер не запускался, скрипт завершения и файлы worktree болта не запускались.
      expect(markersThatRan(bolt.planted), record).toEqual([]);
      expect(completionScriptCalls(bolt.calls), record).toEqual([]);
      expect(callsOfWorktreeFiles(bolt.calls, bolt.trees), record).toEqual([]);
      expect(run.code, `${record}: ${run.stderr}`).toBe(code);
    }
  }, 120_000);

  it("finish-no-worktree-code#AC-1 property: for any path of the bolt worktree, finish does not execute the file at that path", async () => {
    // EN: Generator: one to four relative paths of one to three lowercase segments with an optional script extension,
    // EN: outside the directories of the fixture, none a directory of another.
    // RU: Генератор: от одного до четырех относительных путей из одного-трех сегментов в нижнем регистре с необязательным
    // RU: расширением скрипта, вне каталогов фикстуры, ни один не является каталогом другого.
    const reserved = new Set([
      "memory-bank",
      "src",
      "integrations",
      "node_modules",
      "tools",
    ]);
    const path = fc
      .tuple(
        fc.array(fc.stringMatching(/^[a-z][a-z0-9-]{0,7}$/), {
          minLength: 1,
          maxLength: 3,
        }),
        fc.constantFrom("", ".sh", ".js", ".cjs", ".mjs"),
      )
      .map(([segments, extension]) => `${segments.join("/")}${extension}`)
      .filter((candidate) => !reserved.has(candidate.split("/")[0] ?? ""));
    const paths = fc
      .uniqueArray(path, { minLength: 1, maxLength: 4 })
      .filter((list) =>
        list.every((a) => list.every((b) => a === b || !b.startsWith(`${a}/`))),
      );
    // EN: `fc.check` returns the run details instead of throwing, so a counterexample is reported by an assertion
    // EN: that names it together with the failed expectation.
    // RU: `fc.check` возвращает сведения о прогоне вместо исключения, поэтому контрпример сообщается проверкой,
    // RU: которая называет его вместе с нарушенным ожиданием.
    const details = await fc.check(
      fc.asyncProperty(
        fc.constantFrom<RecordState>("in-progress", "complete"),
        paths,
        async (record, extra) => {
          const bolt = await isolatedBolt(record, [...PLANTED_PATHS, ...extra]);
          await finishCompleted(bolt, cleanEnv());
          expect(markersThatRan(bolt.planted), record).toEqual([]);
          expect(callsOfWorktreeFiles(bolt.calls, bolt.trees), record).toEqual(
            [],
          );
        },
      ),
      {
        numRuns: 3,
        endOnFailure: true,
        examples: [["in-progress", ["scripts/complete.cjs", "run.sh"]]],
      },
    );
    const failure =
      details.errorInstance instanceof Error
        ? details.errorInstance.message
        : String(details.errorInstance);
    expect(
      details.failed,
      `counterexample ${JSON.stringify(details.counterexample)}: ${failure}`,
    ).toBe(false);
  }, 240_000);

  it("finish-no-worktree-code#AC-2 finish refuses a bolt record that is not marked complete and committed, names the missing completion and leaves the run active", async () => {
    const cases: readonly RecordState[] = [
      "in-progress",
      "complete-uncommitted",
    ];
    for (const record of cases) {
      // EN: Arrange: the worker reported done without a committed completion of its record.
      // RU: Подготовка: рабочий сообщил о завершении без закоммиченного завершения своей записи.
      const fixture = makeRunFixture();
      const fake = makeFakeExec(fixture);
      const worktree = await workedBolt(fixture, fake, B.simple, { record });
      const tip = gitSync(worktree, "rev-parse", "HEAD");
      const status = gitSync(worktree, "status", "--porcelain");

      // EN: Act.
      // RU: Действие.
      const run = await runRun(
        fixture,
        ["finish", B.simple, "--outcome", "completed", "--json"],
        { exec: fake.exec, env: cleanEnv() },
      );

      // EN: Assert: refusal naming the bolt and its missing completion; nothing completed, committed or merged.
      // RU: Проверка: отказ с именем болта и отсутствующим завершением; ничего не завершено, не закоммичено и не слито.
      expect(run.code, `${record}: ${run.stdout}`).toBe(3);
      expect(run.stderr, record).toContain(B.simple);
      expect(run.stderr, record).toMatch(/complet/i);
      expect(fake.completeCalls(), record).toEqual([]);
      expect(gitSync(worktree, "rev-parse", "HEAD"), record).toBe(tip);
      expect(gitSync(worktree, "status", "--porcelain"), record).toBe(status);
      expect(mergedTip(fixture, B.simple), record).toBeNull();
      const entry = runEntryOf(fixture.root, B.simple);
      expect(entry?.["ended"] ?? null, record).toBeNull();
      expect(["finished", "integrated", "failed"], record).not.toContain(
        entry?.["status"],
      );
    }
  }, 120_000);

  it("finish-no-worktree-code#AC-3 with AIDLC_GIT_BIN pinned to the topic launcher, finish runs aidlc-git integrate from the running toolkit in the topic worktree and never the dist of the bolt worktree", async () => {
    for (const { record, code } of RECORD_CASES) {
      // EN: Arrange: the bolt worktree holds its own launcher and dist entry; AIDLC_GIT_BIN names the topic launcher.
      // RU: Подготовка: worktree болта содержит свои лаунчер и вход dist; AIDLC_GIT_BIN называет лаунчер topic.
      const bolt = await isolatedBolt(record, [LAUNCHER, DIST_ENTRY]);
      const pinned = join(bolt.fixture.root, LAUNCHER);
      const inherited = process.env.AIDLC_GIT_BIN;
      process.env.AIDLC_GIT_BIN = pinned;

      // EN: Act.
      // RU: Действие.
      let run: RunResult;
      try {
        run = await finishCompleted(bolt, cleanEnv({ AIDLC_GIT_BIN: pinned }));
      } finally {
        if (inherited === undefined) {
          delete process.env.AIDLC_GIT_BIN;
        } else {
          process.env.AIDLC_GIT_BIN = inherited;
        }
      }

      // EN: Assert: the dist of the bolt worktree never ran; every aidlc-git call is the running toolkit entry run by
      // EN: node in the topic worktree.
      // RU: Проверка: dist worktree болта не запускался; каждый вызов aidlc-git - вход запущенного инструментария,
      // RU: выполняемый node в worktree topic.
      expect(markersThatRan(bolt.planted), record).toEqual([]);
      const gitCalls = bolt.calls.filter((call) =>
        call.argv.some((word) => GIT_WORD.test(basename(word))),
      );
      for (const call of gitCalls) {
        expect(call.argv[0], record).toBe(process.execPath);
        expect(call.argv[1], record).toBe(GIT_ENTRY);
        expect(realpathSync(call.cwd ?? ""), record).toBe(
          realpathSync(bolt.fixture.root),
        );
      }
      expect(
        bolt.calls.filter((call) => call.argv.includes(pinned)),
        record,
      ).toEqual([]);
      expect(run.code, `${record}: ${run.stderr}`).toBe(code);
      if (record === "complete") {
        expect(gitCalls.map((call) => call.argv[2])).toEqual(["integrate"]);
      }
    }
  }, 120_000);
});

// EN: Environments of a worker calling `aidlc-run finish` for its own bolt: an Orca worker names its bolt and the
// EN: coordinator root; a subagent worker sets only the role and the backend.
// RU: Окружения рабочего, вызывающего `aidlc-run finish` для своего болта: рабочий Orca называет свой болт и корень
// RU: координатора; рабочий-субагент задает только роль и бэкенд.
const workerEnvs = (root: string): readonly { label: string; env: Env }[] => [
  {
    label: "orca worker",
    env: cleanEnv({
      AIDLC_ROLE: "worker",
      AIDLC_BACKEND: "orca",
      AIDLC_BOLT: B.simple,
      AIDLC_COORDINATOR_ROOT: root,
    }),
  },
  {
    label: "subagent worker",
    env: cleanEnv({ AIDLC_ROLE: "worker", AIDLC_BACKEND: "subagent" }),
  },
];

describe("finish under the worker role", () => {
  it("finish-refused-for-worker#AC-1 finishRun refuses under AIDLC_ROLE=worker before any write: run state, run records, branches and work trees stay unchanged", async () => {
    // EN: Arrange: a bolt whose worker completed and committed its record, so only the role decides.
    // RU: Подготовка: болт, чей рабочий завершил и закоммитил запись, поэтому решает только роль.
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const worktree = await workedBolt(fixture, fake, B.simple);
    for (const { label, env } of workerEnvs(fixture.root)) {
      const state = runStateText(fixture.root);
      const topicHead = gitSync(fixture.root, "rev-parse", TOPIC);
      const boltHead = gitSync(worktree, "rev-parse", "HEAD");
      const topicStatus = gitSync(fixture.root, "status", "--porcelain");
      const steps = recordedSteps({ topicRoot: fixture.root });

      // EN: Act.
      // RU: Действие.
      const outcome = await finishRun(
        {
          root: fixture.root,
          env,
          bolt: B.simple,
          outcome: "completed",
          orcaDispatch: null,
          observedModel: null,
        },
        { exec: fake.exec, now: () => NOW, integration: steps.steps },
      ).then(
        () => null,
        (error: unknown) => error,
      );

      // EN: Assert: a refusal (exit 3) naming the worker role, and nothing written.
      // RU: Проверка: отказ (код 3) с названием роли рабочего, и ничего не записано.
      expect(outcome, label).toBeInstanceOf(RunRefusedError);
      expect(exitCodeOf(outcome), label).toBe(3);
      expect(outcome instanceof Error ? outcome.message : "", label).toMatch(
        /worker/i,
      );
      expect(steps.order, label).toEqual([]);
      expect(runStateText(fixture.root), label).toBe(state);
      expect(existsSync(runsLog(fixture.root, B.simple)), label).toBe(false);
      expect(gitSync(fixture.root, "rev-parse", TOPIC), label).toBe(topicHead);
      expect(gitSync(worktree, "rev-parse", "HEAD"), label).toBe(boltHead);
      expect(gitSync(fixture.root, "status", "--porcelain"), label).toBe(
        topicStatus,
      );
    }
  }, 60_000);
});

// EN: Recorded steps of a finish with the integrate step replaced.
// RU: Записанные шаги finish с подмененным шагом интеграции.
function withIntegrate(
  recorded: RecordedSteps,
  integrate: IntegrationSteps["integrate"],
): RecordedSteps {
  return { ...recorded, steps: { ...recorded.steps, integrate } };
}

describe("aidlc-run finish run record and integration outcome", () => {
  it("run-start-admission-lock#AC-2 a finish retried after a refused completion leaves one run record of the run, noted run-started with the start time of the run", async () => {
    // EN: Arrange: a started bolt whose completion is refused on the first finish and accepted on the second.
    // RU: Подготовка: запущенный болт, чье завершение отклоняется при первом finish и принимается при втором.
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { gitStart: "simulated" });
    await startBolt(fixture, B.short, "subagent", fake);
    const started = runEntryOf(fixture.root, B.short)?.["started"];
    expect(typeof started).toBe("string");
    const recorded = recordedSteps({ topicRoot: fixture.root });
    let attempts = 0;
    const steps: RecordedSteps = {
      ...recorded,
      steps: {
        ...recorded.steps,
        complete: () => {
          attempts += 1;
          return Promise.resolve(
            attempts === 1
              ? {
                  exitCode: 1,
                  stdout: "",
                  stderr: `bolt ${B.short}: its bolt record is not marked complete\n`,
                }
              : { exitCode: 0, stdout: "", stderr: "" },
          );
        },
      },
    };
    const first = await finish(
      fixture,
      B.short,
      ["--outcome", "completed"],
      steps,
    );
    expect(first.code, first.stdout).toBe(3);
    expect(runEntryOf(fixture.root, B.short)?.["ended"] ?? null).toBeNull();

    // EN: Act: the retry.
    // RU: Действие: повтор.
    const second = await finish(
      fixture,
      B.short,
      ["--outcome", "completed"],
      steps,
    );

    // EN: Assert: the run is integrated and has exactly one run record, which names the start of the run.
    // RU: Проверка: запуск интегрирован и имеет ровно одну запись запуска, которая называет начало запуска.
    expect(second.code, second.stderr).toBe(0);
    const records = jsonLines(runsLog(fixture.root, B.short));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      stage: WORKER_STAGE,
      executor: "subagent",
      outcome: "completed",
    });
    expect(notesOf(records[0])).toContain(`run-started:${String(started)}`);
    const runs = await schedulerRuns(fixture.root);
    expect(runs.at(-1)).toMatchObject({ bolt: B.short, status: "integrated" });
  });

  it("run-finish-integration-state#AC-1 finish with bolt_integration pr reports the MR/PR text, does not report the run integrated and leaves it active", async () => {
    // EN: Arrange: `aidlc-git integrate --json` answers in mode pr with the MR/PR text and merges nothing.
    // RU: Подготовка: `aidlc-git integrate --json` отвечает в режиме pr текстом MR/PR и ничего не сливает.
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { gitStart: "simulated" });
    await startBolt(fixture, B.short, "subagent", fake);
    const title = `feat(${INTENT}): integrate bolt ${B.short}`;
    const output = `${JSON.stringify({
      command: "integrate",
      ok: true,
      exit_code: 0,
      result: {
        intent: INTENT,
        target: { kind: "bolt", id: B.short },
        topic: TOPIC,
        branch: `bolt/${B.short}`,
        mode: "pr",
        title,
        body: "Merge request of the bolt branch.",
      },
    })}\n`;
    const steps = withIntegrate(
      recordedSteps({ topicRoot: fixture.root, eventsCommitted: true }),
      () => Promise.resolve({ exitCode: 0, stdout: output, stderr: "" }),
    );

    // EN: Act.
    // RU: Действие.
    const run = await finish(
      fixture,
      B.short,
      ["--outcome", "completed"],
      steps,
    );

    // EN: Assert: the MR/PR text in the result, no integrated status, the run keeps `ended: null`.
    // RU: Проверка: текст MR/PR в результате, статуса integrated нет, запуск сохраняет `ended: null`.
    expect(run.stdout, run.stderr).toContain(title);
    const result = resultOf(run);
    expect(result["status"]).not.toBe("integrated");
    expect(result["ended"]).toBeNull();
    const runs = await schedulerRuns(fixture.root);
    expect(runs.at(-1)?.ended).toBeNull();
    expect(["finished", "integrated", "failed"]).not.toContain(
      runs.at(-1)?.status,
    );
    expect(jsonLines(runsLog(fixture.root, B.short))).toHaveLength(1);
  });
});

describe("aidlc-run finish named causes", () => {
  it("run-named-causes#AC-1 finish of a run whose bolt worktree is missing names the missing worktree and its path and leaves the run active", async () => {
    // EN: Arrange: a run recorded with a bolt worktree that does not exist (the git step was simulated).
    // RU: Подготовка: запуск, записанный с несуществующим worktree болта (шаг git был имитирован).
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { gitStart: "simulated" });
    const started = await startBolt(fixture, B.short, "subagent", fake);
    const worktree = String(started["worktree"]);
    expect(existsSync(worktree)).toBe(false);

    // EN: Act: the real completion step, the topic worktree is the fixture root.
    // RU: Действие: настоящий шаг завершения, worktree topic - корень фикстуры.
    const run = await runRun(
      fixture,
      ["finish", B.short, "--outcome", "completed", "--json"],
      {
        exec: fake.exec,
        env: cleanEnv(),
        ports: {
          integration: { topicRoot: () => Promise.resolve(fixture.root) },
        },
      },
    );

    // EN: Assert: the class and the path; the run is still active and nothing was integrated.
    // RU: Проверка: класс и путь; запуск по-прежнему активен и ничего не интегрировано.
    expect(run.code).not.toBe(0);
    expect(run.stderr).toMatch(/missing worktree/i);
    expect(run.stderr).toContain(worktree);
    expect(fake.gitCalls().filter((call) => call[0] === "integrate")).toEqual(
      [],
    );
    expect(runEntryOf(fixture.root, B.short)?.["ended"] ?? null).toBeNull();
  });

  it("run-named-causes#AC-1 finish with an invalid run entry in run-state.json names the bad record and the file", async () => {
    // EN: Arrange: a started bolt whose run entry was damaged afterwards.
    // RU: Подготовка: запущенный болт, чья запись запуска затем повреждена.
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { gitStart: "simulated" });
    await startBolt(fixture, B.short, "subagent", fake);
    const state = JSON.parse(
      readFileSync(runStateFile(fixture.root), "utf8"),
    ) as { runs: SchedulerRunEntry[] };
    writeFileSync(
      runStateFile(fixture.root),
      `${JSON.stringify({
        ...state,
        runs: state.runs.map((entry) => ({ ...entry, status: "lost" })),
      })}\n`,
    );

    // EN: Act.
    // RU: Действие.
    const run = await finish(fixture, B.short, ["--outcome", "completed"]);

    // EN: Assert: the class and the file; no run record written.
    // RU: Проверка: класс и файл; запись запуска не создана.
    expect(run.code).not.toBe(0);
    expect(run.stderr).toMatch(/bad record/i);
    expect(run.stderr).toContain(
      `memory-bank/intents/${INTENT}/run-state.json`,
    );
    expect(existsSync(runsLog(fixture.root, B.short))).toBe(false);
  });
});

describe("finish cost warning integration", () => {
  it("captures a warning before integration without stopping completion", async () => {
    const fixture = makeRunFixture();
    await startBolt(fixture, B.short, "subagent");
    writeFiles(fixture.root, {
      [`memory-bank/bolts/${B.short}/model-runs.jsonl`]: serializeRunRecord(
        makeRecord({ bolt: B.short, cost_usd: 21 }),
      ),
    });
    const recorded = recordedSteps({ topicRoot: fixture.root });
    let observed = false;
    const result = await runRun(
      fixture,
      ["finish", B.short, "--outcome", "completed", "--json"],
      {
        env: cleanEnv(),
        ports: {
          integration: {
            ...recorded.steps,
            topicRoot: async (
              ...args: Parameters<IntegrationSteps["topicRoot"]>
            ) => {
              observed = existsSync(
                join(
                  fixture.root,
                  "memory-bank/bolts",
                  B.short,
                  "cost-warning.json",
                ),
              );
              return recorded.steps.topicRoot(...args);
            },
          },
        },
      },
    );
    expect(result.code, result.stderr).toBe(0);
    expect(observed).toBe(true);
    expect(jsonLines(runsLog(fixture.root, B.short))).toHaveLength(2);
    expect(runEntryOf(fixture.root, B.short)?.["ended"]).toEqual(
      expect.any(String),
    );
  });
});

describe("finish warning clean-worktree boundary", () => {
  it("integrates a completed isolated bolt after a new crossing and commits only warning metadata", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const worktree = await workedBolt(fixture, fake, B.simple);
    const boltTip = gitSync(worktree, "rev-parse", "HEAD");
    const warningPath = `memory-bank/bolts/${B.simple}/cost-warning.json`;
    const logPath = `memory-bank/bolts/${B.simple}/model-runs.jsonl`;
    const unrelatedPaths = [
      "memory-bank/execution.yaml",
      "memory-bank/model-selection.yaml",
      ".specsmd/aidlc/model-catalog.yaml",
      ".gitignore",
    ];
    const unrelated = unrelatedPaths.map((path) => ({
      path,
      content: readFileSync(join(fixture.root, path), "utf8"),
    }));
    writeFiles(fixture.root, {
      [logPath]: serializeRunRecord(
        makeRecord({ bolt: B.simple, cost_usd: 21 }),
      ),
    });
    gitSync(fixture.root, "add", "--", logPath);
    gitSync(
      fixture.root,
      "commit",
      "-q",
      "-m",
      "chore(core): record prior execution cost",
    );
    expect(gitSync(fixture.root, "status", "--porcelain")).toBe("");
    expect(gitSync(worktree, "status", "--porcelain")).toBe("");
    expect(existsSync(join(fixture.root, warningPath))).toBe(false);
    expect(
      gitSync(worktree, "show", `HEAD:memory-bank/bolts/${B.simple}/bolt.md`),
    ).toMatch(/^status: complete$/m);

    const run = await runRun(
      fixture,
      ["finish", B.simple, "--outcome", "completed", "--json"],
      { exec: fake.exec, env: cleanEnv() },
    );

    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(0);
    expect(mergedTip(fixture, B.simple)).toBe(boltTip);
    expect((await schedulerRuns(fixture.root)).at(-1)).toMatchObject({
      bolt: B.simple,
      status: "integrated",
      ended: NOW,
    });
    const warningText = readFileSync(join(fixture.root, warningPath), "utf8");
    const warning: unknown = JSON.parse(warningText);
    expect(warning).toMatchObject({
      bolt: B.simple,
      known_total_usd: 21,
      threshold_usd: 20,
      unknown_count: 1,
      warning: true,
      delivery: "unknown",
      ts: expect.any(String) as unknown,
    });
    expect(Object.keys(warning as Record<string, unknown>).sort()).toEqual(
      [
        "bolt",
        "known_total_usd",
        "unknown_count",
        "threshold_usd",
        "warning",
        "delivery",
        "ts",
      ].sort(),
    );
    expect(gitSync(fixture.root, "ls-files", "--", warningPath)).toBe(
      warningPath,
    );
    expect(gitSync(fixture.root, "show", `HEAD:${warningPath}`)).toBe(
      warningText.trimEnd(),
    );
    expect(jsonLines(runsLog(fixture.root, B.simple))).toHaveLength(2);
    expect(gitSync(fixture.root, "status", "--porcelain")).toBe("");
    expect(gitSync(fixture.root, "diff", "--cached", "--name-only")).toBe("");
    for (const { path, content } of unrelated) {
      expect(readFileSync(join(fixture.root, path), "utf8"), path).toBe(
        content,
      );
      expect(gitSync(fixture.root, "show", `HEAD:${path}`), path).toBe(
        content.trimEnd(),
      );
    }
  }, 120_000);
});

describe("finish warning branch persistence boundary", () => {
  it("integrates a completed bolt with an existing committed crossing event and retains one durable event", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const logPath = `memory-bank/bolts/${B.simple}/model-runs.jsonl`;
    const warningPath = `memory-bank/bolts/${B.simple}/cost-warning.json`;
    writeFiles(fixture.root, {
      [logPath]: serializeRunRecord(
        makeRecord({ bolt: B.simple, cost_usd: 21 }),
      ),
    });
    gitSync(fixture.root, "add", "--", logPath);
    gitSync(
      fixture.root,
      "commit",
      "-q",
      "-m",
      "chore(core): record prior execution cost",
    );
    const worktree = await workedBolt(fixture, fake, B.simple);
    const configBefore = readFileSync(
      join(fixture.root, "memory-bank/execution.yaml"),
      "utf8",
    );
    const ignoreBefore = readFileSync(join(fixture.root, ".gitignore"), "utf8");
    await evaluateBoltCost({
      root: worktree,
      bolt: B.simple,
      env: {},
      now: () => "2026-11-01T12:00:00Z",
      notify: () => Promise.resolve(),
    });
    const captured = JSON.parse(
      readFileSync(join(worktree, warningPath), "utf8"),
    ) as Record<string, unknown>;
    expect(captured).toMatchObject({
      bolt: B.simple,
      known_total_usd: 21,
      threshold_usd: 20,
      warning: true,
      unknown_count: 0,
      delivery: "sent",
    });
    gitSync(worktree, "add", "--", warningPath);
    gitSync(
      worktree,
      "commit",
      "-q",
      "-m",
      "chore(core): record crossing metadata",
    );
    const boltTip = gitSync(worktree, "rev-parse", "HEAD");
    expect(gitSync(worktree, "status", "--porcelain")).toBe("");
    expect(gitSync(fixture.root, "status", "--porcelain")).toBe("");
    expect(existsSync(join(fixture.root, warningPath))).toBe(false);

    const run = await runRun(
      fixture,
      ["finish", B.simple, "--outcome", "completed", "--json"],
      { exec: fake.exec, env: cleanEnv() },
    );

    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(0);
    expect(mergedTip(fixture, B.simple)).toBe(boltTip);
    expect((await schedulerRuns(fixture.root)).at(-1)).toMatchObject({
      bolt: B.simple,
      status: "integrated",
      ended: NOW,
    });
    const retainedText = readFileSync(join(fixture.root, warningPath), "utf8");
    const retained = JSON.parse(retainedText) as Record<string, unknown>;
    expect(retained).toMatchObject({
      bolt: B.simple,
      known_total_usd: 21,
      threshold_usd: 20,
      warning: true,
      ts: expect.any(String) as unknown,
    });
    expect([0, 1]).toContain(retained["unknown_count"]);
    expect(["sent", "unknown", "undelivered"]).toContain(retained["delivery"]);
    expect(Object.keys(retained).sort()).toEqual(
      [
        "bolt",
        "known_total_usd",
        "unknown_count",
        "threshold_usd",
        "warning",
        "delivery",
        "ts",
      ].sort(),
    );
    expect(gitSync(fixture.root, "ls-files", "--", warningPath)).toBe(
      warningPath,
    );
    expect(gitSync(fixture.root, "show", `HEAD:${warningPath}`)).toBe(
      retainedText.trimEnd(),
    );
    expect(
      readdirSync(join(fixture.root, "memory-bank/bolts", B.simple)).filter(
        (name) => name === "cost-warning.json",
      ),
    ).toHaveLength(1);
    expect(jsonLines(runsLog(fixture.root, B.simple))).toHaveLength(2);
    expect(gitSync(fixture.root, "status", "--porcelain")).toBe("");
    expect(gitSync(fixture.root, "diff", "--cached", "--name-only")).toBe("");
    expect(
      readFileSync(join(fixture.root, "memory-bank/execution.yaml"), "utf8"),
    ).toBe(configBefore);
    expect(readFileSync(join(fixture.root, ".gitignore"), "utf8")).toBe(
      ignoreBefore,
    );
  }, 120_000);
});
