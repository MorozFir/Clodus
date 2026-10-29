// EN: Waves, maximum concurrency and parallel speedup of bolt intervals.
// RU: Волны, максимальный параллелизм и ускорение для интервалов болтов.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { analyseWaves, type BoltInterval } from "./waves.js";

const HOUR = 3_600_000;
const at = (hours: number): number => Date.UTC(2026, 9, 11) + hours * HOUR;
const interval = (bolt: string, from: number, to: number): BoltInterval => ({
  bolt,
  started: at(from),
  completed: at(to),
});

// EN: Intervals in whole seconds with positive durations, unique bolt ids.
// RU: Интервалы в целых секундах с положительной длительностью и уникальными идентификаторами болтов.
const intervalsArbitrary = fc
  .array(
    fc.record({
      start: fc.integer({ min: 0, max: 200 }),
      duration: fc.integer({ min: 1, max: 60 }),
    }),
    { minLength: 1, maxLength: 12 },
  )
  .map((items) =>
    items.map((item, index): BoltInterval => ({
      bolt: `bolt-${String(index).padStart(2, "0")}`,
      started: item.start * 1000,
      completed: (item.start + item.duration) * 1000,
    })),
  );

const overlaps = (a: BoltInterval, b: BoltInterval): boolean =>
  a.started < b.completed && b.started < a.completed;

// EN: Connected components of the overlap relation, as sorted id lists in a sorted list.
// RU: Связные компоненты отношения пересечения как отсортированные списки идентификаторов в отсортированном списке.
function referenceComponents(intervals: readonly BoltInterval[]): string[][] {
  const parent = intervals.map((_, index) => index);
  const find = (index: number): number => {
    let current = index;
    while (parent[current] !== current) {
      current = parent[current] ?? current;
    }
    return current;
  };
  intervals.forEach((a, i) => {
    intervals.forEach((b, j) => {
      if (i < j && overlaps(a, b)) {
        parent[find(i)] = find(j);
      }
    });
  });
  const groups = new Map<number, string[]>();
  intervals.forEach((item, index) => {
    const key = find(index);
    groups.set(key, [...(groups.get(key) ?? []), item.bolt]);
  });
  return [...groups.values()]
    .map((group) => [...group].sort())
    .sort((a, b) => (a.join(",") < b.join(",") ? -1 : 1));
}

// EN: Largest number of intervals that contain one instant; a touching end does not contain the instant.
// RU: Наибольшее число интервалов, содержащих один момент; касающийся конец этот момент не содержит.
function referenceMaxConcurrent(intervals: readonly BoltInterval[]): number {
  return Math.max(
    0,
    ...intervals.map(
      (probe) =>
        intervals.filter(
          (item) =>
            item.started <= probe.started && probe.started < item.completed,
        ).length,
    ),
  );
}

describe("analyseWaves", () => {
  it("finds the waves A with B and C of the story fixture with wall and sum times", () => {
    const result = analyseWaves([
      interval("A", 10, 12),
      interval("B", 11, 13),
      interval("C", 14, 15),
    ]);

    expect(result.waves).toEqual([
      { bolts: ["A", "B"], wall_s: 10800, sum_s: 14400, speedup: 0.75 },
      { bolts: ["C"], wall_s: 3600, sum_s: 3600, speedup: 1 },
    ]);
    expect(result.max_concurrent).toBe(2);
    expect(result.parallel_speedup).toBe(0.75);
  });

  it("computes the parallel speedup over all waves of at least 2 bolts only", () => {
    const result = analyseWaves([
      interval("A", 0, 2),
      interval("B", 1, 3),
      interval("C", 10, 11),
      interval("D", 10, 12),
      interval("E", 20, 25),
    ]);

    expect(result.waves.map((wave) => wave.bolts)).toEqual([
      ["A", "B"],
      ["C", "D"],
      ["E"],
    ]);
    expect(result.parallel_speedup).toBeCloseTo((3 + 2) / (4 + 3), 10);
  });

  it("returns no parallel speedup without a wave of at least 2 bolts", () => {
    const result = analyseWaves([interval("A", 0, 1), interval("B", 2, 3)]);

    expect(result.parallel_speedup).toBeNull();
  });

  it("keeps two intervals that only touch in separate waves", () => {
    const result = analyseWaves([interval("A", 10, 12), interval("B", 12, 13)]);

    expect(result.waves.map((wave) => wave.bolts)).toEqual([["A"], ["B"]]);
    expect(result.max_concurrent).toBe(1);
    expect(result.parallel_speedup).toBeNull();
  });

  it("reports concurrency 1 and no speedup for a single interval", () => {
    const result = analyseWaves([interval("A", 10, 12)]);

    expect(result.waves).toEqual([
      { bolts: ["A"], wall_s: 7200, sum_s: 7200, speedup: 1 },
    ]);
    expect(result.max_concurrent).toBe(1);
    expect(result.parallel_speedup).toBeNull();
  });

  it("property: waves partition the bolts into overlap components and the speedup is the ratio of their sums", () => {
    fc.assert(
      fc.property(intervalsArbitrary, (intervals) => {
        const result = analyseWaves(intervals);

        const ids = result.waves.flatMap((wave) => wave.bolts);
        expect([...ids].sort()).toEqual(
          intervals.map((item) => item.bolt).sort(),
        );
        expect(
          result.waves
            .map((wave) => [...wave.bolts].sort())
            .sort((a, b) => (a.join(",") < b.join(",") ? -1 : 1)),
        ).toEqual(referenceComponents(intervals));
        const byId = new Map(intervals.map((item) => [item.bolt, item]));
        for (const wave of result.waves) {
          const members = wave.bolts.map(
            (bolt) => byId.get(bolt) ?? expect.fail(`unknown bolt ${bolt}`),
          );
          const wall =
            (Math.max(...members.map((item) => item.completed)) -
              Math.min(...members.map((item) => item.started))) /
            1000;
          const sum = members.reduce(
            (total, item) => total + (item.completed - item.started) / 1000,
            0,
          );
          expect(wave.wall_s).toBe(wall);
          expect(wave.sum_s).toBe(sum);
          expect(wave.speedup).toBeCloseTo(wall / sum, 10);
        }
        const multi = result.waves.filter((wave) => wave.bolts.length >= 2);
        if (multi.length === 0) {
          expect(result.parallel_speedup).toBeNull();
        } else {
          const wallTotal = multi.reduce(
            (total, wave) => total + wave.wall_s,
            0,
          );
          const sumTotal = multi.reduce((total, wave) => total + wave.sum_s, 0);
          expect(result.parallel_speedup).toBeCloseTo(wallTotal / sumTotal, 10);
        }
      }),
      { numRuns: 200, includeErrorInReport: true },
    );
  });

  it("property: maximum concurrency equals the largest set of intervals sharing an instant", () => {
    fc.assert(
      fc.property(intervalsArbitrary, (intervals) => {
        const result = analyseWaves(intervals);

        expect(result.max_concurrent).toBe(referenceMaxConcurrent(intervals));
      }),
      { numRuns: 200, includeErrorInReport: true },
    );
  });
});
