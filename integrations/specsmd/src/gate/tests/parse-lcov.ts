// EN: Parser of lcov tracefiles.
// RU: Разбор файлов трассировки lcov.
import type { CoverageData, FileCoverage } from "./coverage.js";

/**
 * EN: Reads `SF`, `DA` and `BRDA` records; repeated records of one file are summed.
 * RU: Читает записи `SF`, `DA` и `BRDA`; повторные записи одного файла суммируются.
 */
export function parseLcov(text: string): CoverageData {
  const files = new Map<string, FileCoverage>();
  let hasBranches = false;
  let current: FileCoverage | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\r$/, "");
    if (line.startsWith("SF:")) {
      const path = line.slice(3);
      current = files.get(path) ?? { lines: new Map(), branches: new Map() };
      files.set(path, current);
    } else if (line === "end_of_record") {
      current = null;
    } else if (current !== null && line.startsWith("DA:")) {
      const [number, hits] = line.slice(3).split(",");
      const lineNumber = Number(number);
      const count = Number(hits);
      if (
        Number.isInteger(lineNumber) &&
        Number.isFinite(count) &&
        hits !== undefined
      ) {
        current.lines.set(
          lineNumber,
          (current.lines.get(lineNumber) ?? 0) + count,
        );
      }
    } else if (current !== null && line.startsWith("BRDA:")) {
      const [number, , , taken] = line.slice(5).split(",");
      const lineNumber = Number(number);
      if (Number.isInteger(lineNumber) && taken !== undefined) {
        const entry = current.branches.get(lineNumber) ?? {
          total: 0,
          taken: 0,
        };
        entry.total += 1;
        if (taken !== "-" && Number(taken) > 0) {
          entry.taken += 1;
        }
        current.branches.set(lineNumber, entry);
        hasBranches = true;
      }
    }
  }
  return { files, hasBranches };
}
