// EN: Waves of bolts: connected components of overlapping intervals, concurrency and parallel speedup.
// RU: Волны болтов: связные компоненты пересекающихся интервалов, параллелизм и ускорение.
import type { WaveDetail } from "../types.js";

// EN: Interval of one measured bolt in epoch milliseconds; `completed` is not before `started`.
// RU: Интервал одного измеряемого болта в миллисекундах эпохи; `completed` не раньше `started`.
export interface BoltInterval {
  readonly bolt: string;
  readonly started: number;
  readonly completed: number;
}

export interface WaveAnalysis {
  /** EN: Waves in the order of their earliest `started`. RU: Волны в порядке их самого раннего `started`. */
  readonly waves: readonly WaveDetail[];
  /** EN: Maximum number of intervals overlapping at one instant. RU: Максимум интервалов, пересекающихся в один момент. */
  readonly max_concurrent: number;
  /**
   * EN: sum(`wall_s`) / sum(`sum_s`) over waves of at least 2 bolts; `null` without such a wave.
   * RU: sum(`wall_s`) / sum(`sum_s`) по волнам из 2 и более болтов; `null`, если таких волн нет.
   */
  readonly parallel_speedup: number | null;
}

const byStart = (a: BoltInterval, b: BoltInterval): number =>
  a.started - b.started || a.completed - b.completed || compareIds(a, b);

function compareIds(a: BoltInterval, b: BoltInterval): number {
  if (a.bolt === b.bolt) {
    return 0;
  }
  return a.bolt < b.bolt ? -1 : 1;
}

// EN: Splits intervals sorted by start into groups; a group continues while the next start is before the group end.
// RU: Делит интервалы, отсортированные по началу, на группы; группа продолжается, пока следующее начало раньше конца группы.
function groupOverlapping(sorted: readonly BoltInterval[]): BoltInterval[][] {
  const groups: BoltInterval[][] = [];
  let end = Number.NEGATIVE_INFINITY;
  for (const item of sorted) {
    const current = groups.at(-1);
    if (current !== undefined && item.started < end) {
      current.push(item);
      end = Math.max(end, item.completed);
    } else {
      groups.push([item]);
      end = item.completed;
    }
  }
  return groups;
}

function maxConcurrent(intervals: readonly BoltInterval[]): number {
  // EN: An end sorts before a start at the same instant, so touching intervals do not overlap.
  // RU: Конец сортируется перед началом в тот же момент, поэтому касающиеся интервалы не пересекаются.
  const points = intervals.flatMap((item) => [
    { at: item.started, delta: 1 },
    { at: item.completed, delta: -1 },
  ]);
  points.sort((a, b) => a.at - b.at || a.delta - b.delta);
  let active = 0;
  let peak = 0;
  for (const point of points) {
    active += point.delta;
    peak = Math.max(peak, active);
  }
  return peak;
}

/**
 * EN: Groups the intervals into waves; intervals that only touch (one ends when the other starts) do not overlap.
 * RU: Группирует интервалы в волны; касающиеся интервалы (один кончается, когда другой начинается) не пересекаются.
 */
export function analyseWaves(intervals: readonly BoltInterval[]): WaveAnalysis {
  const sorted = [...intervals].sort(byStart);
  const waves = groupOverlapping(sorted).map((group): WaveDetail => {
    const wallMs =
      Math.max(...group.map((item) => item.completed)) -
      Math.min(...group.map((item) => item.started));
    const sumMs = group.reduce(
      (total, item) => total + (item.completed - item.started),
      0,
    );
    return {
      bolts: group.map((item) => item.bolt),
      wall_s: wallMs / 1000,
      sum_s: sumMs / 1000,
      speedup: sumMs === 0 ? 1 : wallMs / sumMs,
    };
  });
  const multi = waves.filter((wave) => wave.bolts.length >= 2);
  const sumTotal = multi.reduce((total, wave) => total + wave.sum_s, 0);
  const wallTotal = multi.reduce((total, wave) => total + wave.wall_s, 0);
  return {
    waves,
    max_concurrent: maxConcurrent(sorted),
    parallel_speedup:
      multi.length === 0 || sumTotal === 0 ? null : wallTotal / sumTotal,
  };
}
