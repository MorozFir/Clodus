import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { canonicalJson } from "./canonical.js";
import { LedgerCorruptError } from "./errors.js";
import { createLedger } from "./ledger.js";
import { parseJsonText, validateLedger } from "./validate.js";
import type { Ledger } from "./types.js";

// EN: Persistence of `verification/findings.json`: canonical bytes, atomic writes, typed errors for corrupted files.
// RU: Хранение `verification/findings.json`: канонические байты, атомарная запись, типизированные ошибки повреждений.

export { canonicalJson };

function isMissing(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}

/**
 * EN: Reads and validates the ledger; a corrupted file raises `LedgerCorruptError` and is never touched.
 * RU: Читает и проверяет журнал; поврежденный файл вызывает `LedgerCorruptError` и не изменяется.
 */
export async function readLedger(path: string): Promise<Ledger> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (cause) {
    throw new LedgerCorruptError(`ledger ${path} cannot be read`, {
      cause,
      path,
    });
  }
  let raw: unknown;
  try {
    raw = parseJsonText(text, path);
  } catch (cause) {
    throw new LedgerCorruptError(`ledger ${path} is not valid JSON`, {
      cause,
      path,
    });
  }
  const result = validateLedger(raw);
  if (!result.ok) {
    const first = result.issues[0];
    throw new LedgerCorruptError(
      `ledger ${path} violates its schema${first === undefined ? "" : `: ${first.path || "/"} ${first.message}`}`,
      { path },
    );
  }
  return result.value;
}

/**
 * EN: Reads the ledger, or returns an empty one (not written) when the file does not exist.
 * RU: Читает журнал либо возвращает пустой (не записывая), если файла нет.
 */
export async function loadOrCreateLedger(
  path: string,
  bolt: string,
): Promise<Ledger> {
  let ledger: Ledger;
  try {
    ledger = await readLedger(path);
  } catch (error) {
    if (error instanceof LedgerCorruptError && isMissing(error.cause)) {
      return createLedger(bolt);
    }
    throw error;
  }
  if (ledger.bolt !== bolt) {
    throw new LedgerCorruptError(
      `ledger ${path} belongs to bolt ${ledger.bolt}, expected ${bolt}`,
      { path },
    );
  }
  return ledger;
}

/**
 * EN: Writes the ledger atomically in canonical form.
 * RU: Атомарно записывает журнал в каноническом виде.
 */
export async function writeLedger(path: string, ledger: Ledger): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeAtomic(path, canonicalJson(ledger));
}
