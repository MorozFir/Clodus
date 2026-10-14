// EN: Discovery warnings of `doctor`: stale or missing discovery and launches that failed with an unknown model.
// RU: Предупреждения `doctor` об обнаружении: устаревшее или отсутствующее обнаружение и запуски с неизвестной моделью.
import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { isRecord, MODEL_ID_PATTERN } from "../config/check.js";
import type { ProjectRules } from "../config/types.js";

export const DEFAULT_MAX_AGE_DAYS = 30;

const DAY_MS = 86_400_000;
const RUN_FILE = "model-runs.jsonl";
const RUN_PARENTS = ["memory-bank/bolts", "memory-bank/intents"];
const MAX_RUN_FILE_BYTES = 8 * 1024 * 1024;
const UNKNOWN_MODEL = "unknown-model";

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// EN: Run record files below one parent directory; symbolic links and oversized files are skipped.
// RU: Файлы записей запусков под одним родительским каталогом; символические ссылки и слишком большие файлы пропускаются.
async function runFiles(root: string, parent: string): Promise<string[]> {
  const base = join(root, parent);
  let names: string[];
  try {
    names = (await readdir(base, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort(byCode);
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const name of names) {
    const file = join(base, name, RUN_FILE);
    try {
      const info = await lstat(file);
      if (info.isFile() && info.size <= MAX_RUN_FILE_BYTES) {
        files.push(file);
      }
    } catch {
      // EN: No record file in this directory. RU: В этом каталоге нет файла записей.
    }
  }
  return files;
}

// EN: True for a failed launch whose failure or first note word is `unknown-model`.
// RU: Истина для неудачного запуска, у которого причина или заметка - `unknown-model`.
function isUnknownModelFailure(record: Record<string, unknown>): boolean {
  if (record["outcome"] !== "failed") {
    return false;
  }
  if (record["failure"] === UNKNOWN_MODEL) {
    return true;
  }
  const notes = record["notes"];
  return (
    Array.isArray(notes) &&
    notes.some(
      (note: unknown) =>
        typeof note === "string" && note.startsWith(UNKNOWN_MODEL),
    )
  );
}

/**
 * EN: Models of run records whose launch failed with an unknown-model error.
 * RU: Модели из записей запусков, где запуск завершился ошибкой неизвестной модели.
 */
export async function readUnknownModelFailures(
  root: string,
): Promise<{ model: string; client: string | null; file: string }[]> {
  const found = new Map<
    string,
    { model: string; client: string | null; file: string }
  >();
  for (const parent of RUN_PARENTS) {
    for (const file of await runFiles(root, parent)) {
      let text: string;
      try {
        text = await readFile(file, "utf8");
      } catch {
        continue;
      }
      for (const line of text.split("\n")) {
        let record: unknown;
        try {
          record = JSON.parse(line);
        } catch {
          continue;
        }
        if (!isRecord(record) || !isUnknownModelFailure(record)) {
          continue;
        }
        const model = record["model"];
        if (typeof model !== "string" || !MODEL_ID_PATTERN.test(model)) {
          continue;
        }
        const client =
          typeof record["client"] === "string" ? record["client"] : null;
        const key = `${client ?? ""}\u0000${model}`;
        if (!found.has(key)) {
          found.set(key, { model, client, file });
        }
      }
    }
  }
  return [...found.values()];
}

// EN: Warning about the age of the discovery of the client, none when the discovery is fresh.
// RU: Предупреждение о возрасте обнаружения моделей клиента; пусто, если обнаружение свежее.
function ageWarning(
  project: ProjectRules,
  client: string,
  now: number,
): string | null {
  const at = Object.hasOwn(project.clients, client)
    ? project.clients[client]?.discovered_at
    : undefined;
  if (at === undefined) {
    return `client ${client}: discovery has not been run; run model discovery (model-setup)`;
  }
  const parsed = Date.parse(at);
  if (Number.isNaN(parsed)) {
    return `client ${client}: discovered_at is not a valid date`;
  }
  if (parsed > now) {
    return `client ${client}: discovered_at is in the future`;
  }
  const days = Math.floor((now - parsed) / DAY_MS);
  const maxAge = project.discovery?.max_age_days ?? DEFAULT_MAX_AGE_DAYS;
  return days > maxAge
    ? `client ${client}: discovery is ${String(days)} days old`
    : null;
}

/**
 * EN: Warnings about the discovery of the client; `now` is a timestamp in milliseconds.
 * RU: Предупреждения об обнаружении моделей клиента; `now` - метка времени в миллисекундах.
 */
export async function discoveryWarnings(input: {
  root: string;
  project: ProjectRules;
  client: string;
  now?: number;
}): Promise<string[]> {
  const { client } = input;
  const warnings: string[] = [];
  const age = ageWarning(input.project, client, input.now ?? Date.now());
  if (age !== null) {
    warnings.push(age);
  }
  const models = (await readUnknownModelFailures(input.root))
    .filter((item) => item.client === null || item.client === client)
    .map((item) => item.model);
  for (const model of [...new Set(models)].sort(byCode)) {
    warnings.push(
      `model ${model} (client ${client}): launch failed with an unknown model; run model discovery (model-setup)`,
    );
  }
  return warnings;
}
