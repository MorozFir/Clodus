// EN: The command seam `runSchedulerCommand`: `state` output with runs and the ready set of `next`, the empty state,
// EN: `--set-handle`, and usage errors.
// RU: Точка входа команд `runSchedulerCommand`: вывод `state` с запусками и множеством готовых болтов `next`, пустое
// RU: состояние, `--set-handle` и ошибки использования.
import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { recordRun } from "./state.js";
import {
  A,
  B,
  C,
  D,
  errorOf,
  fakePorts,
  finishedRun,
  INTENT,
  makeIntentRoot,
  readRunStateFile,
  resultOf,
  run,
  runEntry,
  runStateFile,
  writeRunState,
  type StateView,
} from "./test-helpers.js";
import { DEFAULT_LIMITS } from "./limits.js";
import type { NextResult } from "./types.js";

afterEach(cleanupTempDirs);

describe("loop-state-resume state command", () => {
  it("loop-state-resume#AC-2 state prints the runs with ready, blocked and running as next computes them", async () => {
    const root = makeIntentRoot({
      [A]: { ownedPaths: ["src/run/**"] },
      [B]: { ownedPaths: ["src/run/plan.ts"] },
      [C]: { requires: [A, D] },
      [D]: {},
    });
    writeRunState(root, [finishedRun(D), runEntry(A, { handle: "orca-a" })]);
    const ports = fakePorts({
      integrated: [D],
      workers: { "orca-a": "alive" },
    }).ports;

    const state = resultOf<StateView>(
      await run(root, ["state", "--intent", INTENT, "--json"], ports),
    );
    const next = resultOf<NextResult>(
      await run(root, ["next", "--intent", INTENT, "--json"], ports),
    );

    expect(state.runs.map((entry) => [entry.index, entry.bolt])).toEqual([
      [0, D],
      [1, A],
    ]);
    expect(state.ready).toEqual(next.ready);
    expect(state.blocked).toEqual(next.blocked);
    expect(state.running).toEqual(next.running);
    expect(state.limits).toEqual(next.limits);
    expect(state.running).toEqual([A]);
    expect(state.blocked.map((item) => item.bolt)).toEqual([B, C]);
  });

  it("loop-state-resume#AC-2 state without a state file prints an empty state", async () => {
    const root = makeIntentRoot({ [A]: {} });

    const state = resultOf<StateView>(
      await run(root, ["state", "--intent", INTENT, "--json"]),
    );

    expect(state.runs).toEqual([]);
    expect(state.ready).toEqual([A]);
    expect(state.running).toEqual([]);
    expect(existsSync(runStateFile(root))).toBe(false);
  });

  it("loop-state-resume#AC-1 state --set-handle records the handle of the latest run", async () => {
    const root = makeIntentRoot({ [A]: {} });
    await recordRun(root, INTENT, {
      bolt: A,
      backend: "orca",
      rule: "R2",
      model: "fixture-model",
      effort: null,
      worktree: null,
      branch: null,
      limits: DEFAULT_LIMITS,
    });

    const outcome = await run(root, [
      "state",
      "--intent",
      INTENT,
      "--bolt",
      A,
      "--set-handle",
      "dispatch-9",
      "--json",
    ]);

    expect(outcome.exitCode, outcome.stderr).toBe(0);
    expect(readRunStateFile(root).runs[0]).toMatchObject({
      bolt: A,
      handle: "dispatch-9",
      status: "running",
    });
  });

  it("loop-state-resume#AC-1 state --set-handle refuses a bolt without an open run", async () => {
    const root = makeIntentRoot({ [A]: {}, [B]: {} });
    writeRunState(root, [finishedRun(A)]);
    const before = readFileSync(runStateFile(root), "utf8");

    for (const bolt of [A, B]) {
      errorOf(
        await run(root, [
          "state",
          "--intent",
          INTENT,
          "--bolt",
          bolt,
          "--set-handle",
          "dispatch-1",
          "--json",
        ]),
        3,
      );
    }
    expect(readFileSync(runStateFile(root), "utf8")).toBe(before);
  });
});

describe("scheduler command usage", () => {
  it("an unknown subcommand, a missing intent or a stray option is a usage error", async () => {
    const root = makeIntentRoot({ [A]: {} });

    for (const argv of [
      ["deploy", "--intent", INTENT, "--json"],
      ["plan", "--json"],
      ["next", "--intent", INTENT, "--json", "--fast"],
      ["state", "--intent", INTENT, "--set-handle", "dispatch-1", "--json"],
    ]) {
      const outcome = await run(root, argv);
      expect(outcome.exitCode, argv.join(" ")).toBe(2);
    }
  });

  it("an intent id that is not a kebab-case identifier is a usage error", async () => {
    const root = makeIntentRoot({ [A]: {} });

    for (const intent of ["../escape", "Demo", "a b"]) {
      const outcome = await run(root, ["plan", "--intent", intent, "--json"]);
      expect(outcome.exitCode, intent).toBe(2);
    }
  });
});
