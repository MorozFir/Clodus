// EN: Admission of `aidlc-run start` at library level: refusal while an overlapping bolt runs, admission after its
// EN: integration, the memory threshold and `--ignore-limits` recorded as note `limits-ignored`.
// RU: Допуск `aidlc-run start` на уровне библиотеки: отказ, пока работает пересекающийся болт, допуск после его
// RU: интеграции, порог памяти и `--ignore-limits`, записанный как заметка `limits-ignored`.
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { admitStart, type AdmitInput } from "./admit.js";
import { recordRun } from "./state.js";
import {
  A,
  B,
  emptyState,
  finishedRun,
  INTENT,
  loadedLimits,
  makeIntentRoot,
  node,
  readRunStateFile,
  runEntry,
  runStateFile,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const nodes = [
  node(A, { ownedPaths: ["src/run/**"] }),
  node(B, { ownedPaths: ["src/run/plan.ts"] }),
];

function input(overrides: Partial<AdmitInput> = {}): AdmitInput {
  return {
    bolt: B,
    nodes,
    state: emptyState(),
    integrated: new Set(),
    limits: loadedLimits(),
    memAvailableMb: 65_536,
    ignoreLimits: false,
    ...overrides,
  };
}

describe("owned-paths-overlap start", () => {
  it("owned-paths-overlap#AC-4 start is refused while an overlapping bolt runs, also with ignored limits", () => {
    const state = { ...emptyState(), runs: [runEntry(A)] };

    for (const ignoreLimits of [false, true]) {
      const result = admitStart(input({ state, ignoreLimits }));

      expect(result.admitted, String(ignoreLimits)).toBe(false);
      expect(result.reasons).toContain(
        `overlap:${A}:src/run/plan.ts~src/run/**`,
      );
      expect(result.message).toContain(A);
      expect(result.message).toContain("src/run/plan.ts");
      expect(result.message).toContain("src/run/**");
    }
  });

  it("owned-paths-overlap#AC-4 start is admitted after the overlapping bolt is integrated", () => {
    const state = { ...emptyState(), runs: [finishedRun(A)] };

    const pending = admitStart(input({ state }));
    const integrated = admitStart(input({ state, integrated: new Set([A]) }));

    expect(pending.admitted).toBe(false);
    expect(integrated).toMatchObject({
      admitted: true,
      reasons: [],
      notes: [],
    });
  });
});

describe("execution-limits start", () => {
  it("execution-limits#AC-5 start is refused below the memory threshold", () => {
    const result = admitStart(
      input({
        bolt: A,
        limits: loadedLimits({ min_free_memory_mb: 4096 }),
        memAvailableMb: 3000,
      }),
    );

    expect(result.admitted).toBe(false);
    expect(result.reasons).toContain("memory:available=3000MB<4096MB");
    expect(result.message).toContain("memory:available=3000MB<4096MB");
  });

  it("execution-limits#AC-5 ignored limits admit the start and the run records note limits-ignored", async () => {
    const root = makeIntentRoot({});
    const limits = loadedLimits({ min_free_memory_mb: 4096 });

    const result = admitStart(
      input({ bolt: A, limits, memAvailableMb: 3000, ignoreLimits: true }),
    );
    expect(existsSync(runStateFile(root))).toBe(false);
    await recordRun(root, INTENT, {
      bolt: A,
      backend: "subagent",
      rule: "fixture",
      model: "fixture-model",
      effort: null,
      worktree: null,
      branch: null,
      limits: limits.limits,
      notes: result.notes,
    });

    expect(result.admitted).toBe(true);
    expect(result.notes).toContain("limits-ignored");
    expect(readRunStateFile(root).runs[0]?.notes).toContain("limits-ignored");
  });
});
