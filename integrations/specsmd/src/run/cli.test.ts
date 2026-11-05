// EN: Tests of the command tree of `aidlc-run` (story bolt-runner-contract AC-1, interpretation I-1; story
// EN: aidlc-run-wiring AC-2, AC-3): the help lists the runner, question, autonomy and scheduler commands, and `start`
// EN: and `finish` print their own help with the documented options. The routing of the question and scheduler commands
// EN: is tested in `wiring-routing.test.ts`.
// RU: Тесты дерева команд `aidlc-run` (история bolt-runner-contract AC-1, интерпретация I-1; история aidlc-run-wiring
// RU: AC-2, AC-3): справка перечисляет команды исполнителя, вопросов, автономности и планировщика, а `start` и `finish`
// RU: печатают собственную справку с документированными опциями. Маршрутизация команд вопросов и планировщика проверяется
// RU: в `wiring-routing.test.ts`.
// EN: `finish` under `AIDLC_ROLE=worker` exits with the refusal code before any write (story finish-refused-for-worker
// EN: AC-1).
// RU: `finish` при `AIDLC_ROLE=worker` завершается с кодом отказа до любой записи (история finish-refused-for-worker
// RU: AC-1).
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { gitSync, makeTempDir } from "../shared/test-helpers.js";
import {
  B,
  cleanEnv,
  cleanupTempDirs,
  makeRunFixture,
  recordedSteps,
  runRun,
  runStateText,
  runsLog,
  startBolt,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SCHEDULER = ["plan", "next", "state", "cleanup"];

describe("aidlc-run command tree", () => {
  it("bolt-runner-contract#AC-1 the help lists start, finish, ask, inbox, answer, autonomy and decide-allowed", async () => {
    const run = await runRun(makeTempDir("aidlc-run-help-"), ["--help"]);
    expect(run.code).toBe(0);
    const commands = run.stdout
      .slice(run.stdout.indexOf("Commands:"))
      .split("\n")
      .slice(1)
      .map((line) => line.trim().split(/\s+/)[0] ?? "")
      .filter((word) => word !== "");
    for (const command of [
      "start",
      "finish",
      "ask",
      "inbox",
      "answer",
      "autonomy",
      "decide-allowed",
      ...SCHEDULER,
    ]) {
      expect(commands, command).toContain(command);
    }
  });

  it("bolt-runner-contract#AC-1 start and finish print their own help with the documented options", async () => {
    const cwd = makeTempDir("aidlc-run-help-");
    const start = await runRun(cwd, ["start", "--help"]);
    expect(start.code).toBe(0);
    for (const option of [
      "--backend",
      "--dry-run",
      "--coordinator-mode",
      "--json",
    ]) {
      expect(start.stdout, option).toContain(option);
    }
    const finish = await runRun(cwd, ["finish", "--help"]);
    expect(finish.code).toBe(0);
    for (const option of ["--outcome", "--orca-dispatch", "--observed-model"]) {
      expect(finish.stdout, option).toContain(option);
    }
  });

  it("aidlc-run-wiring#AC-3 start documents --resume and --handle in its help", async () => {
    const start = await runRun(makeTempDir("aidlc-run-help-"), [
      "start",
      "--help",
    ]);
    expect(start.code).toBe(0);
    for (const option of ["--resume", "--handle"]) {
      expect(start.stdout, option).toContain(option);
    }
  });
});

describe("aidlc-run finish under the worker role", () => {
  it("finish-refused-for-worker#AC-1 aidlc-run finish of the own bolt under AIDLC_ROLE=worker exits 3 with a refusal and writes nothing", async () => {
    // EN: Arrange: a started bolt with its worktree; an Orca worker and a subagent worker, each in the bolt worktree.
    // RU: Подготовка: запущенный болт с worktree; рабочий Orca и рабочий-субагент, каждый в worktree болта.
    const fixture = makeRunFixture();
    const started = await startBolt(fixture, B.short, "subagent");
    const worktree = String(started["worktree"]);
    const cases = [
      {
        label: "orca worker",
        env: cleanEnv({
          AIDLC_ROLE: "worker",
          AIDLC_BACKEND: "orca",
          AIDLC_BOLT: B.short,
          AIDLC_COORDINATOR_ROOT: fixture.root,
        }),
      },
      {
        label: "subagent worker",
        env: cleanEnv({ AIDLC_ROLE: "worker", AIDLC_BACKEND: "subagent" }),
      },
    ];
    for (const { label, env } of cases) {
      const state = runStateText(fixture.root);
      const topicHead = gitSync(fixture.root, "rev-parse", "HEAD");
      const boltHead = gitSync(worktree, "rev-parse", "HEAD");
      const steps = recordedSteps({ topicRoot: fixture.root });

      // EN: Act.
      // RU: Действие.
      const run = await runRun(
        fixture,
        ["finish", B.short, "--outcome", "completed", "--json"],
        { env, cwd: worktree, ports: { integration: steps.steps } },
      );

      // EN: Assert: exit 3 with a refusal naming the worker role; run state, run records and branches unchanged.
      // RU: Проверка: код 3 и отказ с названием роли рабочего; состояние запусков, записи запусков и ветки не изменены.
      expect(run.code, `${label}: ${run.stdout}${run.stderr}`).toBe(3);
      expect(`${run.stdout}${run.stderr}`, label).toMatch(/worker/i);
      expect(steps.order, label).toEqual([]);
      expect(runStateText(fixture.root), label).toBe(state);
      expect(existsSync(runsLog(fixture.root, B.short)), label).toBe(false);
      expect(gitSync(fixture.root, "rev-parse", "HEAD"), label).toBe(
        topicHead,
      );
      expect(gitSync(worktree, "rev-parse", "HEAD"), label).toBe(boltHead);
    }
  }, 60_000);
});
