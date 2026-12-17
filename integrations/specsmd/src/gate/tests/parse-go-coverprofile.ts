// EN: Parser of Go coverage profiles.
// RU: Разбор профилей покрытия Go.
import type { CoverageData, FileCoverage } from "./coverage.js";

const BLOCK = /^(.+):(\d+)\.\d+,(\d+)\.\d+ \d+ (\d+)$/;

/**
 * EN: Expands every block into its lines; a line is covered when any block spanning it was hit.
 * RU: Раскрывает каждый блок в его строки; строка покрыта, если выполнен любой охватывающий ее блок.
 */
export function parseGoCoverprofile(text: string): CoverageData {
  const files = new Map<string, FileCoverage>();
  for (const raw of text.split("\n")) {
    const match = BLOCK.exec(raw.trim());
    if (match === null) {
      continue;
    }
    const [, path, start, end, count] = match as unknown as [
      string,
      string,
      string,
      string,
      string,
    ];
    const file: FileCoverage = files.get(path) ?? {
      lines: new Map<number, number>(),
      branches: new Map(),
    };
    files.set(path, file);
    for (let n = Number(start); n <= Number(end); n += 1) {
      file.lines.set(n, Math.max(file.lines.get(n) ?? 0, Number(count)));
    }
  }
  return { files, hasBranches: false };
}
