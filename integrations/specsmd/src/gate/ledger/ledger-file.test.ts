import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LedgerCorruptError } from "./errors.js";
import {
  canonicalJson,
  loadOrCreateLedger,
  readLedger,
  writeLedger,
} from "./ledger-file.js";
import { createLedger } from "./ledger.js";
import { ingestRound } from "./test-helpers.js";

// EN: Persistence of the ledger: canonical bytes, atomic writes, typed errors for corrupted files.
// RU: Хранение журнала: канонические байты, атомарная запись, типизированные ошибки для поврежденных файлов.

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "ledger-file-"));
  dirs.push(dir);
  return dir;
}

describe("canonicalJson", () => {
  it("sorts keys at every depth, keeps array order and ends with a newline", () => {
    const text = canonicalJson({ b: 1, a: { d: [3, 1, 2], c: null } });
    expect(text).toBe(
      '{\n  "a": {\n    "c": null,\n    "d": [\n      3,\n      1,\n      2\n    ]\n  },\n  "b": 1\n}\n',
    );
  });

  it("is independent of key insertion order", () => {
    expect(canonicalJson({ x: 1, y: { p: 1, q: 2 } })).toBe(
      canonicalJson({ y: { q: 2, p: 1 }, x: 1 }),
    );
  });

  it("omits undefined values", () => {
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{\n  "b": 1\n}\n');
  });
});

describe("writeLedger and readLedger", () => {
  it("round-trips a ledger through canonical bytes", async () => {
    const path = join(tempDir(), "verification", "findings.json");
    const ledger = ingestRound(createLedger("demo-bolt"), 1, {
      security: [{}],
    });
    await writeLedger(path, ledger);
    expect(readFileSync(path, "utf8")).toBe(canonicalJson(ledger));
    expect(await readLedger(path)).toEqual(ledger);
  });

  it("leaves no temporary files after writing", async () => {
    const dir = tempDir();
    await writeLedger(join(dir, "findings.json"), createLedger("demo-bolt"));
    expect(readdirSync(dir)).toEqual(["findings.json"]);
  });

  it("raises a typed error with exit code 1 for malformed JSON and leaves the file untouched", async () => {
    const path = join(tempDir(), "findings.json");
    writeFileSync(path, '{"schema": ', "utf8");
    const error = await readLedger(path).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LedgerCorruptError);
    expect((error as LedgerCorruptError).exitCode).toBe(1);
    expect((error as LedgerCorruptError).path).toBe(path);
    expect(readFileSync(path, "utf8")).toBe('{"schema": ');
  });

  it("raises a typed error for a schema-invalid ledger", async () => {
    const path = join(tempDir(), "findings.json");
    writeFileSync(
      path,
      JSON.stringify({ schema: "aidlc-findings-ledger/v1", bolt: "x" }),
      "utf8",
    );
    await expect(readLedger(path)).rejects.toBeInstanceOf(LedgerCorruptError);
  });

  it("raises a typed error when the file is missing", async () => {
    await expect(
      readLedger(join(tempDir(), "missing.json")),
    ).rejects.toBeInstanceOf(LedgerCorruptError);
  });
});

describe("loadOrCreateLedger", () => {
  it("creates an empty ledger in memory when the file does not exist and does not write it", async () => {
    const path = join(tempDir(), "findings.json");
    const ledger = await loadOrCreateLedger(path, "demo-bolt");
    expect(ledger).toEqual(createLedger("demo-bolt"));
    expect(existsSync(path)).toBe(false);
  });

  it("loads an existing ledger", async () => {
    const path = join(tempDir(), "findings.json");
    const ledger = ingestRound(createLedger("demo-bolt"), 1, {
      security: [{}],
    });
    await writeLedger(path, ledger);
    expect(await loadOrCreateLedger(path, "demo-bolt")).toEqual(ledger);
  });

  it("refuses a corrupted file instead of replacing it", async () => {
    const path = join(tempDir(), "findings.json");
    writeFileSync(path, "garbage", "utf8");
    await expect(loadOrCreateLedger(path, "demo-bolt")).rejects.toBeInstanceOf(
      LedgerCorruptError,
    );
    expect(readFileSync(path, "utf8")).toBe("garbage");
  });

  it("refuses a ledger that belongs to another bolt", async () => {
    const path = join(tempDir(), "findings.json");
    await writeLedger(path, createLedger("other-bolt"));
    await expect(loadOrCreateLedger(path, "demo-bolt")).rejects.toThrow(
      /other-bolt/,
    );
  });
});
