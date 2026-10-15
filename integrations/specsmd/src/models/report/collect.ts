// EN: Sources of a report: the run records and quality signals of one bolt or of an intent (decision D10).
// RU: Источники отчета: записи запусков и сигналы качества одного болта или интента (решение D10).
import { type Dirent, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { BOLTS_DIR, boltPaths } from "../cli/context.js";
import { ModelConfigError } from "../config/errors.js";
import { readRunRecords, runsFileFor } from "../runs/log.js";
import type { RunRecord } from "../runs/types.js";
import { readQualitySignals, type QualitySignals } from "./report.js";

export interface ReportSources {
  readonly records: RunRecord[];
  readonly signals: QualitySignals[];
}

// EN: Bolts of the root whose frontmatter names the intent, sorted by id; unreadable bolt files are skipped.
// RU: Болты корня, в frontmatter которых указан интент, по возрастанию идентификатора; нечитаемые файлы болтов пропускаются.
function boltsOfIntent(root: string, intent: string): string[] {
  let entries: Dirent[];
  try {
    entries = readdirSync(join(root, BOLTS_DIR), { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .filter((name) => {
      try {
        const data = FrontmatterDocument.parse(
          readFileSync(join(root, BOLTS_DIR, name, "bolt.md")),
        ).data;
        return data["intent"] === intent;
      } catch {
        return false;
      }
    });
}

/**
 * EN: Records and quality signals of a bolt.
 * RU: Записи и сигналы качества болта.
 */
export async function boltSources(
  root: string,
  bolt: string,
): Promise<ReportSources> {
  const { dir } = boltPaths(root, bolt);
  return {
    records: await readRunRecords(runsFileFor(root, { bolt })),
    signals: [readQualitySignals(dir, bolt)],
  };
}

/**
 * EN: Records of the intent and of every bolt of the intent, with the signals of those bolts.
 * RU: Записи интента и каждого его болта вместе с сигналами этих болтов.
 */
export async function intentSources(
  root: string,
  intent: string,
): Promise<ReportSources> {
  const dir = join(root, "memory-bank", "intents", intent);
  let isDirectory = false;
  try {
    isDirectory = lstatSync(dir).isDirectory();
  } catch {
    // EN: A missing intent directory is reported below.
    // RU: Об отсутствующем каталоге интента сообщается ниже.
  }
  if (!isDirectory) {
    throw new ModelConfigError(dir, [
      { path: "", message: `intent directory not found for intent ${intent}` },
    ]);
  }
  const records = await readRunRecords(runsFileFor(root, { intent }));
  const signals: QualitySignals[] = [];
  for (const bolt of boltsOfIntent(root, intent)) {
    const own = await boltSources(root, bolt);
    records.push(...own.records);
    signals.push(...own.signals);
  }
  return { records, signals };
}
