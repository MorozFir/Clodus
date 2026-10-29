// EN: Tests of the command tree of `aidlc-run` (story bolt-runner-contract AC-1, interpretation I-1; story
// EN: aidlc-run-wiring AC-2, AC-3): the help lists the runner, question, autonomy and scheduler commands, and `start`
// EN: and `finish` print their own help with the documented options. The routing of the question and scheduler commands
// EN: is tested in `wiring-routing.test.ts`.
// RU: Тесты дерева команд `aidlc-run` (история bolt-runner-contract AC-1, интерпретация I-1; история aidlc-run-wiring
// RU: AC-2, AC-3): справка перечисляет команды исполнителя, вопросов, автономности и планировщика, а `start` и `finish`
// RU: печатают собственную справку с документированными опциями. Маршрутизация команд вопросов и планировщика проверяется
// RU: в `wiring-routing.test.ts`.
import { afterEach, describe, expect, it } from "vitest";
import { makeTempDir } from "../shared/test-helpers.js";
import { cleanupTempDirs, runRun } from "./test-helpers.js";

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
