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
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitSync } from "../shared/test-helpers.js";
import { runModelsCli } from "../models/cli/main.js";
import { serializeRunRecord, validateRunRecord } from "../models/runs/log.js";
import { makeRecord } from "../models/runs/test-helpers.js";
import {
  B,
  INTENT,
  NOW,
  WORKER_STAGE,
  cleanEnv,
  cleanupTempDirs,
  jsonLines,
  makeFakeExec,
  makeRunFixture,
  recordedSteps,
  runEntryOf,
  runRun,
  runsLog,
  schedulerRuns,
  startBolt,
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

// EN: A started bolt whose worker committed its work and set its record in progress, as a worker does before it
// EN: reports done.
// RU: Запущенный болт, чей рабочий закоммитил работу и перевел запись в работу, как рабочий делает перед сообщением о
// RU: завершении.
async function workedBolt(
  fixture: RunFixture,
  fake: FakeExec,
  bolt: string,
): Promise<string> {
  const result = await startBolt(fixture, bolt, "subagent", fake);
  const worktree = String(result["worktree"]);
  const record = join(worktree, "memory-bank", "bolts", bolt, "bolt.md");
  writeFileSync(
    record,
    readFileSync(record, "utf8").replace(
      /^status: .*$/m,
      "status: in-progress",
    ),
  );
  mkdirSync(join(worktree, "src", "simple"), { recursive: true });
  writeFileSync(
    join(worktree, "src", "simple", "work.ts"),
    "export const work = 1;\n",
  );
  gitSync(worktree, "add", "-A");
  gitSync(worktree, "commit", "-q", "-m", "feat(core): simple work");
  return worktree;
}

function subjectsOn(fixture: RunFixture, branch: string): string[] {
  return gitSync(fixture.root, "log", branch, "--format=%s").split("\n");
}

describe("aidlc-run finish integration on real git repositories", () => {
  it("aidlc-run-wiring#AC-4 finish completes the bolt record, integrates the bolt branch from the topic worktree, marks the run integrated and commits the events", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const worktree = await workedBolt(fixture, fake, B.simple);
    mkdirSync(dirname(join(fixture.root, EVENTS)), { recursive: true });
    writeFileSync(join(fixture.root, EVENTS), EVENT_LINE);

    const run = await runRun(
      fixture,
      ["finish", B.simple, "--outcome", "completed", "--json"],
      { exec: fake.exec, env: cleanEnv() },
    );

    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(0);
    const completions = fake.completeCalls();
    expect(completions).toHaveLength(1);
    expect(completions[0]?.args[0]).toBe(B.simple);
    expect(real(completions[0]?.cwd ?? "")).toBe(real(worktree));
    const integrations = fake
      .gitCallsIn()
      .filter((call) => call.args[0] === "integrate");
    expect(integrations).toHaveLength(1);
    expect(integrations[0]?.args).toEqual(
      expect.arrayContaining(["--bolt", B.simple, "--intent", INTENT]),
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
  it("aidlc-run-wiring#AC-4 an integration conflict leaves the run finished and not integrated, commits no events, prints the --continue procedure and exits with the integrate code", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { gitStart: "simulated" });
    await startBolt(fixture, B.short, "subagent", fake);
    const steps = recordedSteps({
      topicRoot: fixture.root,
      integrateExit: 6,
      integrateStderr: conflictText(fixture, B.short),
      eventsCommitted: true,
    });

    const run = await finish(
      fixture,
      B.short,
      ["--outcome", "completed"],
      steps,
    );

    expect(run.code).toBe(6);
    expect(`${run.stdout}\n${run.stderr}`).toContain(
      `aidlc-git integrate --intent ${INTENT} --bolt ${B.short} --continue`,
    );
    expect(steps.integrateInputs).toEqual([
      { topicRoot: fixture.root, intent: INTENT, bolt: B.short },
    ]);
    expect(steps.eventsInputs).toEqual([]);
    const runs = await schedulerRuns(fixture.root);
    expect(runs.at(-1)).toMatchObject({
      bolt: B.short,
      status: "finished",
      ended: NOW,
    });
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
