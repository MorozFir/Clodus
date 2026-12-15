// EN: Tests of the loop state (loop-state-and-phases AC-1, schema, persistence).
// RU: Тесты состояния цикла (loop-state-and-phases AC-1, схема, хранение).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  createState,
  logEvent,
  moveTo,
  readLoopState,
  StateInvalidError,
  validateLoopState,
  writeLoopState,
} from "./state.js";
import { makeConfig, makeState, NOW } from "./test-helpers.js";

afterEach(cleanupTempDirs);

describe("createState", () => {
  it("starts in planning with the base commit and the config snapshot", () => {
    const state = createState({
      bolt: "demo-bolt",
      baseCommit: "a".repeat(40),
      config: makeConfig(),
      now: NOW,
    });
    expect(state).toMatchObject({
      schema: "aidlc-loop-state/v1",
      bolt: "demo-bolt",
      phase: "planning",
      round: 0,
      base_commit: "a".repeat(40),
      created: NOW,
      updated: NOW,
      extra_rounds_used: 0,
      attempts: {},
      checkpoints: {},
      last_red: null,
      last_red_pass: null,
      last_green: null,
      lock_pending: false,
      lock_epoch: 0,
      pending_outputs: {},
      round_stats: [],
      escalation: null,
      abort: null,
    });
    expect(state.config.profile).toBe("ts");
    expect(state.history).toEqual([{ at: NOW, event: "init", to: "planning" }]);
    expect(validateLoopState(state)).toEqual([]);
  });
});

describe("validateLoopState", () => {
  it("accepts a complete state", () => {
    expect(validateLoopState(makeState())).toEqual([]);
  });

  it.each([
    ["a non-object", "text"],
    ["a wrong schema", { ...makeState(), schema: "other/v1" }],
    ["an unknown phase", { ...makeState(), phase: "sleeping" }],
    ["a negative round", { ...makeState(), round: -1 }],
    ["a non-integer round", { ...makeState(), round: 1.5 }],
    ["an unknown key", { ...makeState(), extra: 1 }],
    ["a missing base commit", { ...makeState(), base_commit: "" }],
    ["an invalid config", { ...makeState(), config: { profile: 1 } }],
    ["an invalid attempts map", { ...makeState(), attempts: { "red-0": "x" } }],
    [
      "a pending output with a malformed role",
      {
        ...makeState(),
        pending_outputs: {
          "run-1": {
            role: "Not A Role",
            round: 1,
            output: "x.json",
            hook_blocks: 0,
            status: "pending",
          },
        },
      },
    ],
    [
      "an escalation without a resume phase",
      {
        ...makeState({ phase: "awaiting-human" }),
        escalation: { kind: "manual", reasons: [], summary: "", at: NOW },
      },
    ],
  ])("rejects %s", (_name, value) => {
    expect(validateLoopState(value).length).toBeGreaterThan(0);
  });
});

describe("persistence", () => {
  it("round-trips canonical JSON with sorted keys and a final newline", async () => {
    const dir = makeTempDir();
    const path = join(dir, "verification", "state.json");
    const state = makeState({ round: 2, phase: "verifying" });
    await writeLoopState(path, state);
    const text = readFileSync(path, "utf8");
    expect(text.endsWith("\n")).toBe(true);
    const keys = Object.keys(JSON.parse(text) as object);
    expect(keys).toEqual([...keys].sort());
    // EN: A state written without budget fields reads back with empty defaults.
    // RU: Состояние, записанное без полей бюджета, читается с пустыми значениями по умолчанию.
    expect(await readLoopState(path)).toEqual({
      ...state,
      budget_history: [],
      selected_for_fix: [],
    });
  });

  it("raises a state error (exit 4) for a missing, corrupt or invalid file", async () => {
    const dir = makeTempDir();
    const missing = join(dir, "none.json");
    await expect(readLoopState(missing)).rejects.toBeInstanceOf(
      StateInvalidError,
    );
    const corrupt = join(dir, "corrupt.json");
    writeFileSync(corrupt, "{not json");
    await expect(readLoopState(corrupt)).rejects.toMatchObject({
      exitCode: 4,
    });
    const invalid = join(dir, "invalid.json");
    writeFileSync(invalid, JSON.stringify({ schema: "x" }));
    await expect(readLoopState(invalid)).rejects.toMatchObject({
      exitCode: 4,
    });
  });

  it("refuses to write an invalid state", async () => {
    const dir = makeTempDir();
    await expect(
      writeLoopState(join(dir, "s.json"), { ...makeState(), round: -3 }),
    ).rejects.toBeInstanceOf(StateInvalidError);
  });
});

describe("moveTo and logEvent", () => {
  it("changes the phase, appends history and does not mutate the input", () => {
    const before = makeState({ phase: "verifying" });
    const copy = structuredClone(before);
    const after = moveTo(
      before,
      "triaging",
      "2026-10-05T15:00:00Z",
      "ingest",
      "round 1",
    );
    expect(before).toEqual(copy);
    expect(after.phase).toBe("triaging");
    expect(after.updated).toBe("2026-10-05T15:00:00Z");
    expect(after.history.at(-1)).toEqual({
      at: "2026-10-05T15:00:00Z",
      event: "ingest",
      from: "verifying",
      to: "triaging",
      detail: "round 1",
    });
  });

  it("logs an event without changing the phase", () => {
    const after = logEvent(
      makeState(),
      "2026-10-05T15:00:00Z",
      "checkpoint",
      "plan by h",
    );
    expect(after.phase).toBe("planning");
    expect(after.history.at(-1)).toEqual({
      at: "2026-10-05T15:00:00Z",
      event: "checkpoint",
      detail: "plan by h",
    });
  });
});
