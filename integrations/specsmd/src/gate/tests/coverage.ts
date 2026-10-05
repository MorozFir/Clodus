// EN: Changed-line and changed-branch coverage (design 4.14 step 5).
// RU: Покрытие измененных строк и ветвей (п. 4.14, шаг 5 дизайна).
import type { CoverageRatio, CoverageSummary, Thresholds } from "./types.js";

export interface FileCoverage {
  /** EN: Instrumented line -> hit count. RU: Инструментированная строка -> число попаданий. */
  readonly lines: Map<number, number>;
  /** EN: Line -> branches seen and taken. RU: Строка -> число ветвей и число выполненных ветвей. */
  readonly branches: Map<number, { total: number; taken: number }>;
}

export interface CoverageData {
  readonly files: Map<string, FileCoverage>;
  readonly hasBranches: boolean;
}

function matches(coveragePath: string, file: string): boolean {
  return (
    coveragePath === file ||
    coveragePath.endsWith(`/${file}`) ||
    file.endsWith(`/${coveragePath}`)
  );
}

function ratioOf(
  covered: number,
  total: number,
  threshold: number,
): CoverageRatio {
  if (total === 0) {
    return { covered, total, ratio: null, threshold, status: "n/a" };
  }
  const ratio = covered / total;
  return {
    covered,
    total,
    ratio: Math.round(ratio * 10000) / 10000,
    threshold,
    status: ratio >= threshold ? "pass" : "fail",
  };
}

/**
 * EN: Intersects added lines with instrumented lines. A file absent from the report counts all its added lines as uncovered.
 * RU: Пересекает добавленные строки с инструментированными. Файл, отсутствующий в отчете, считается полностью непокрытым.
 */
export function computeChangedCoverage(input: {
  changed: ReadonlyMap<string, readonly number[]>;
  coverage: CoverageData;
  thresholds: Thresholds;
}): CoverageSummary {
  const notes: string[] = [];
  const files = [...input.changed.keys()].sort();
  const coverageKeys = [...input.coverage.files.keys()];
  const uncovered: string[] = [];
  const perFile: { file: string; covered: number; total: number }[] = [];
  let covered = 0;
  let total = 0;
  let branchCovered = 0;
  let branchTotal = 0;
  for (const file of files) {
    const lines = input.changed.get(file) ?? [];
    const candidates = coverageKeys.filter((key) => matches(key, file));
    const exact = candidates.filter((key) => key === file);
    const keys = exact.length > 0 ? exact : candidates;
    // EN: A relative report path that fits several changed files is not guessed. RU: Относительный путь отчета, подходящий нескольким измененным файлам, не угадывается.
    const ambiguous =
      keys.length === 1 &&
      keys.every(
        (key) => files.filter((other) => matches(key, other)).length > 1,
      );
    if (keys.length === 0 || ambiguous) {
      if (ambiguous) {
        notes.push(`ambiguous coverage path for ${file}`);
      }
      uncovered.push(file);
      total += lines.length;
      perFile.push({ file, covered: 0, total: lines.length });
      continue;
    }
    let fileCovered = 0;
    let fileTotal = 0;
    for (const key of keys) {
      const data = input.coverage.files.get(key);
      if (data === undefined) {
        continue;
      }
      for (const line of lines) {
        const hits = data.lines.get(line);
        if (hits !== undefined) {
          fileTotal += 1;
          if (hits > 0) {
            fileCovered += 1;
          }
        }
        const branch = data.branches.get(line);
        if (branch !== undefined) {
          branchTotal += branch.total;
          branchCovered += branch.taken;
        }
      }
    }
    covered += fileCovered;
    total += fileTotal;
    perFile.push({ file, covered: fileCovered, total: fileTotal });
  }
  let changedBranch: CoverageRatio | null = null;
  if (input.coverage.hasBranches) {
    changedBranch = ratioOf(
      branchCovered,
      branchTotal,
      input.thresholds.changed_branch_coverage,
    );
  } else if (total > 0 || files.length > 0) {
    notes.push(
      "branch coverage is not available in this format; branch threshold skipped",
    );
  }
  return {
    changed_line: ratioOf(
      covered,
      total,
      input.thresholds.changed_line_coverage,
    ),
    changed_branch: changedBranch,
    files: perFile.filter(
      (item) => item.total > 0 || uncovered.includes(item.file),
    ),
    uncovered_files: uncovered,
    notes,
  };
}
