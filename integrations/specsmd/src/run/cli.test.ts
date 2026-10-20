// EN: Tests of the command tree of `aidlc-run` (story bolt-runner-contract AC-1, interpretation I-1): the help lists the
// EN: runner, autonomy and stub commands; the stubs exit 1 with the unit that replaces them.
// RU: Тесты дерева команд `aidlc-run` (история bolt-runner-contract AC-1, интерпретация I-1): справка перечисляет команды
// RU: исполнителя, автономности и заглушки; заглушки завершаются с кодом 1 и называют модуль, который их заменит.
import { afterEach, describe, expect, it } from "vitest";
import { makeTempDir } from "../shared/test-helpers.js";
import { cleanupTempDirs, runRun } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const HUMAN_INTERFACE = ["ask", "inbox", "answer"];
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

  it("bolt-runner-contract#AC-1 ask, inbox and answer exit 1 with not implemented (unit human-interface)", async () => {
    const cwd = makeTempDir("aidlc-run-stub-");
    for (const command of HUMAN_INTERFACE) {
      const run = await runRun(cwd, [command]);
      expect(run.code, command).toBe(1);
      expect(run.stderr, command).toContain(
        `aidlc-run ${command}: not implemented (unit human-interface)`,
      );
      expect(run.stdout, command).toBe("");
    }
  });

  it("bolt-runner-contract#AC-1 the scheduler commands exit 1 with not implemented (unit bolt-execution)", async () => {
    const cwd = makeTempDir("aidlc-run-stub-");
    for (const command of SCHEDULER) {
      const run = await runRun(cwd, [command]);
      expect(run.code, command).toBe(1);
      expect(run.stderr, command).toContain(
        `aidlc-run ${command}: not implemented (unit bolt-execution)`,
      );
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
});
