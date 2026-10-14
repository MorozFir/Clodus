// EN: Discovery warnings of `doctor`: stale or missing discovery and launches that failed with an unknown model.
// RU: Предупреждения `doctor` об обнаружении: устаревшее или отсутствующее обнаружение и запуски с неизвестной моделью.
import { lstat, readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { isRecord, MODEL_ID_PATTERN } from "../config/check.js";
import type { ProjectRules } from "../config/types.js";

export const DEFAULT_MAX_AGE_DAYS = 30;

const DAY_MS = 86_400_000;
const RUN_FILE = "model-runs.jsonl";
const RUN_PARENTS = ["memory-bank/bolts", "memory-bank/intents"];
const MAX_RUN_FILE_BYTES = 8 * 1024 * 1024;
const UNKNOWN_MODEL = "unknown-model";

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// EN: Run record files below one parent directory plus the paths that could not be listed or read.
// EN: Symbolic links are skipped silently; a missing file or directory is silent too.
// RU: Файлы записей запусков под одним родительским каталогом и пути, которые не удалось перечислить или прочитать.
// RU: Символические ссылки пропускаются молча; отсутствующий файл или каталог тоже не порождает сообщений.
interface RunFiles {
  files: string[];
  skipped: string[];
}

const MISSING_CODES = new Set(["ENOENT", "ENOTDIR"]);

const reasonOf = (error: unknown): string =>
  (error as NodeJS.ErrnoException).code ?? "unreadable";

const skippedNote = (root: string, path: string, reason: string): string =>
  `run records ${relative(root, path).split(sep).join("/")} skipped: ${reason}`;

async function runFiles(root: string, parent: string): Promise<RunFiles> {
  const base = join(root, parent);
  const result: RunFiles = { files: [], skipped: [] };
  let names: string[];
  try {
    names = (await readdir(base, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort(byCode);
  } catch (error) {
    if (!MISSING_CODES.has(reasonOf(error))) {
      result.skipped.push(skippedNote(root, base, reasonOf(error)));
    }
    return result;
  }
  for (const name of names) {
    const file = join(base, name, RUN_FILE);
    try {
      const info = await lstat(file);
      if (!info.isFile()) {
        continue;
      }
      if (info.size > MAX_RUN_FILE_BYTES) {
        result.skipped.push(skippedNote(root, file, "file is too large"));
      } else {
        result.files.push(file);
      }
    } catch (error) {
      if (!MISSING_CODES.has(reasonOf(error))) {
        result.skipped.push(skippedNote(root, file, reasonOf(error)));
      }
    }
  }
  return result;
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

interface UnknownModelFailure {
  model: string;
  client: string | null;
  file: string;
  ts: number | null;
}

// EN: Unknown-model failures of all run files (the latest record per client and model) and the skipped paths.
// RU: Отказы по неизвестной модели из всех файлов запусков (последняя запись на клиента и модель) и пропущенные пути.
async function scanRunRecords(
  root: string,
): Promise<{ failures: UnknownModelFailure[]; skipped: string[] }> {
  const found = new Map<string, UnknownModelFailure>();
  const skipped: string[] = [];
  for (const parent of RUN_PARENTS) {
    const listing = await runFiles(root, parent);
    skipped.push(...listing.skipped);
    for (const file of listing.files) {
      let text: string;
      try {
        text = await readFile(file, "utf8");
      } catch (error) {
        skipped.push(skippedNote(root, file, reasonOf(error)));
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
        const stamp =
          typeof record["ts"] === "string" ? Date.parse(record["ts"]) : NaN;
        const ts = Number.isNaN(stamp) ? null : stamp;
        const key = `${client ?? ""}\u0000${model}`;
        const previous = found.get(key);
        // EN: A record without a valid `ts` cannot be dated, so it always stays reportable.
        // RU: Запись без корректного `ts` нельзя датировать, поэтому она всегда остается в отчете.
        if (
          previous === undefined ||
          (previous.ts !== null && (ts === null || ts > previous.ts))
        ) {
          found.set(key, { model, client, file, ts });
        }
      }
    }
  }
  return { failures: [...found.values()], skipped };
}

/**
 * EN: Models of run records whose launch failed with an unknown-model error.
 * RU: Модели из записей запусков, где запуск завершился ошибкой неизвестной модели.
 */
export async function readUnknownModelFailures(
  root: string,
): Promise<{ model: string; client: string | null; file: string }[]> {
  return (await scanRunRecords(root)).failures.map(
    ({ model, client, file }) => ({ model, client, file }),
  );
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

// EN: A failure is actionable unless the client was discovered at or after the record time.
// RU: Отказ требует действий, если обнаружение клиента не произошло в момент записи или позже.
function isActionable(
  project: ProjectRules,
  client: string,
  ts: number | null,
): boolean {
  if (ts === null) {
    return true;
  }
  const at = Object.hasOwn(project.clients, client)
    ? project.clients[client]?.discovered_at
    : undefined;
  const discovered = at === undefined ? NaN : Date.parse(at);
  return Number.isNaN(discovered) || ts > discovered;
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
  const scan = await scanRunRecords(input.root);
  warnings.push(...scan.skipped);
  const lines = new Set<string>();
  for (const item of scan.failures) {
    const owner = item.client ?? client;
    if (!isActionable(input.project, owner, item.ts)) {
      continue;
    }
    lines.add(
      `model ${item.model} (client ${owner}): launch failed with an unknown model; run model discovery (model-setup)`,
    );
  }
  warnings.push(...[...lines].sort(byCode));
  return warnings;
}
