// EN: Surviving mutants from a mutation testing report (mutation-testing-report-schema JSON).
// RU: Выжившие мутанты из отчета мутационного тестирования (JSON mutation-testing-report-schema).
import type { SurvivingMutant } from "./types.js";

interface RawMutant {
  readonly status?: string;
  readonly mutatorName?: string;
  readonly location?: { readonly start?: { readonly line?: number } };
}

const SURVIVING = new Set(["Survived", "NoCoverage"]);

/**
 * EN: `Survived` and `NoCoverage` mutants, sorted by file and line.
 * RU: Мутанты `Survived` и `NoCoverage`, отсортированные по файлу и строке.
 */
export function parseMutationReport(json: string): SurvivingMutant[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (error) {
    throw new Error("not a mutation report: invalid JSON", { cause: error });
  }
  const files = (raw as { files?: unknown } | null)?.files;
  if (typeof files !== "object" || files === null) {
    throw new Error("not a mutation report: files is missing");
  }
  const result: SurvivingMutant[] = [];
  for (const [file, entry] of Object.entries(files)) {
    const mutants = (entry as { mutants?: RawMutant[] }).mutants ?? [];
    for (const mutant of mutants) {
      if (mutant.status !== undefined && SURVIVING.has(mutant.status)) {
        result.push({
          file,
          line: mutant.location?.start?.line ?? 0,
          mutator: mutant.mutatorName ?? "unknown",
          status: mutant.status,
        });
      }
    }
  }
  return result.sort((a, b) =>
    a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1,
  );
}
