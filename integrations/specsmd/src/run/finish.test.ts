// EN: Tests of `aidlc-run finish`: one run record per run with the backend and the rule, the end of the run in the run
// EN: state, refusals and usage errors; old run records stay readable (stories bolt-runner-contract AC-7, EC-5, EC-6,
// EN: backend-selection AC-6, stage-delegation-reconcile EC-1).
// RU: Тесты `aidlc-run finish`: одна запись запуска на запуск с бэкендом и правилом, завершение запуска в состоянии
// RU: запусков, отказы и ошибки использования; старые записи запусков остаются читаемыми (истории bolt-runner-contract
// RU: AC-7, EC-5, EC-6, backend-selection AC-6, stage-delegation-reconcile EC-1).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runModelsCli } from "../models/cli/main.js";
import { serializeRunRecord, validateRunRecord } from "../models/runs/log.js";
import { makeRecord } from "../models/runs/test-helpers.js";
import {
  B,
  WORKER_STAGE,
  cleanEnv,
  cleanupTempDirs,
  jsonLines,
  makeFakeExec,
  makeRunFixture,
  runEntryOf,
  runRun,
  runsLog,
  startBolt,
  type RunFixture,
  type RunResult,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

function finish(
  fixture: RunFixture,
  bolt: string,
  args: readonly string[],
): Promise<RunResult> {
  return runRun(fixture, ["finish", bolt, ...args, "--json"], {
    env: cleanEnv(),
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
