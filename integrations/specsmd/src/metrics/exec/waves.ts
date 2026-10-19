// EN: Waves of bolts: connected components of overlapping intervals, concurrency and parallel speedup.
// RU: Волны болтов: связные компоненты пересекающихся интервалов, параллелизм и ускорение.
import { NotImplementedError, type WaveDetail } from "../types.js";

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

/**
 * EN: Groups the intervals into waves; intervals that only touch (one ends when the other starts) do not overlap.
 * RU: Группирует интервалы в волны; касающиеся интервалы (один кончается, когда другой начинается) не пересекаются.
 */
export function analyseWaves(intervals: readonly BoltInterval[]): WaveAnalysis {
  throw new NotImplementedError(`analyseWaves ${String(intervals.length)}`);
}
