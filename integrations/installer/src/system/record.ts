// EN: Reading and atomic writing of the system install record.
// RU: Чтение и атомарная запись записи системной установки.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { RECORD_FILE, type InstallRecord } from "./types.js";

/**
 * EN: Path of the record inside a data directory.
 * RU: Путь записи внутри каталога данных.
 */
export function recordPath(dataDir: string): string {
  return join(dataDir, RECORD_FILE);
}

/**
 * EN: Reads the record; undefined when absent, throws when the file is not a valid record.
 * RU: Читает запись; undefined при отсутствии, выбрасывает ошибку, если файл не является записью.
 */
export function readRecord(dataDir: string): InstallRecord | undefined {
  const path = recordPath(dataDir);
  if (!existsSync(path)) {
    return undefined;
  }
  const data = JSON.parse(
    readFileSync(path, "utf8"),
  ) as Partial<InstallRecord>;
  if (
    data.schema !== "clodus-system-install/v1" ||
    !Array.isArray(data.tools)
  ) {
    throw new Error(`${path} is not a clodus system install record`);
  }
  return data as InstallRecord;
}

/**
 * EN: Writes the record through a temporary file and a rename.
 * RU: Записывает запись через временный файл и переименование.
 */
export function writeRecord(record: InstallRecord): void {
  mkdirSync(record.dataDir, { recursive: true });
  const path = recordPath(record.dataDir);
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, "utf8");
  renameSync(tmp, path);
}

/**
 * EN: Deletes the record file.
 * RU: Удаляет файл записи.
 */
export function deleteRecord(dataDir: string): void {
  rmSync(recordPath(dataDir), { force: true });
}
