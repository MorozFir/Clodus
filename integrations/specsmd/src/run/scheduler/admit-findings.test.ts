// EN: Admission of `aidlc-run start` next to a bolt whose latest run failed: the failed bolt neither takes the free
// EN: parallel slot nor holds its paths against the requested bolt (finding f-364e909fd077).
// RU: Допуск `aidlc-run start` рядом с болтом, чей последний запуск завершился сбоем: такой болт не занимает свободный
// RU: слот параллельности и не удерживает свои пути против запрошенного болта (замечание f-364e909fd077).
import { describe, expect, it } from "vitest";
import { admitStart, type AdmitInput } from "./admit.js";
import {
  A,
  B,
  C,
  emptyState,
  finishedRun,
  loadedLimits,
  node,
  runEntry,
} from "./test-helpers.js";

function input(overrides: Partial<AdmitInput>): AdmitInput {
  return {
    bolt: B,
    nodes: [node(A), node(B), node(C)],
    state: emptyState(),
    integrated: new Set(),
    limits: loadedLimits(),
    memAvailableMb: undefined,
    ignoreLimits: false,
    ...overrides,
  };
}

describe("start next to a failed bolt", () => {
  it("f-364e909fd077 execution-limits#AC-4 a bolt whose latest run failed does not take the free slot of a start", () => {
    // EN: C runs, A failed; with max_parallel_bolts 2 one slot is free for B.
    // RU: C выполняется, A завершился сбоем; при max_parallel_bolts 2 для B свободен один слот.
    const state = {
      ...emptyState(),
      runs: [runEntry(C), finishedRun(A, { status: "failed" })],
    };

    const result = admitStart(
      input({ state, limits: loadedLimits({ max_parallel_bolts: 2 }) }),
    );

    expect(result).toMatchObject({ admitted: true, reasons: [], notes: [] });
  });

  it("f-364e909fd077 owned-paths-overlap#AC-4 a bolt whose latest run failed does not block an overlapping start", () => {
    // EN: A failed and owns src/run/**; nothing runs, so B (src/run/plan.ts) overlaps no started bolt.
    // RU: A завершился сбоем и владеет src/run/**; ничего не выполняется, поэтому B (src/run/plan.ts) не пересекается
    // RU: ни с одним запущенным болтом.
    const nodes = [
      node(A, { ownedPaths: ["src/run/**"] }),
      node(B, { ownedPaths: ["src/run/plan.ts"] }),
    ];
    const state = {
      ...emptyState(),
      runs: [finishedRun(A, { status: "failed" })],
    };

    for (const ignoreLimits of [false, true]) {
      const result = admitStart(input({ nodes, state, ignoreLimits }));

      expect(result.admitted, String(ignoreLimits)).toBe(true);
      expect(result.reasons, String(ignoreLimits)).toEqual([]);
    }
  });
});
