// EN: Tests of the audit log switch.
// RU: Тесты переключателя журналов аудита.
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appendEvent } from "../autonomy/events.js";
import { appendRunRecord } from "../models/runs/log.js";
import { auditLogEnabled } from "./audit-log.js";

async function repo(setting: string | null): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "audit-"));
  await mkdir(join(root, "memory-bank", "intents", "i-1"), { recursive: true });
  if (setting !== null) {
    await writeFile(
      join(root, "memory-bank", "execution.yaml"),
      `audit_log: ${setting}\n`,
    );
  }
  return root;
}

describe("audit_log", () => {
  it("defaults to on and reads off", async () => {
    expect(await auditLogEnabled(await repo(null))).toBe(true);
    expect(await auditLogEnabled(await repo("on"))).toBe(true);
    expect(await auditLogEnabled(await repo("off"))).toBe(false);
  });

  it("appendEvent writes on and skips off", async () => {
    const on = await repo("on");
    await appendEvent(on, "i-1", { kind: "x" });
    expect(
      await readFile(join(on, "memory-bank/intents/i-1/events.jsonl"), "utf8"),
    ).toContain('"kind":"x"');
    const off = await repo("off");
    await appendEvent(off, "i-1", { kind: "x" });
    await expect(
      readFile(join(off, "memory-bank/intents/i-1/events.jsonl"), "utf8"),
    ).rejects.toThrow();
  });

  it("appendRunRecord with off writes no file", async () => {
    const off = await repo("off");
    const file = join(off, "memory-bank/bolts/b/model-runs.jsonl");
    await mkdir(join(off, "memory-bank/bolts/b"), { recursive: true });
    await expect(appendRunRecord(file, { bogus: 1 })).rejects.toThrow();
    await expect(readFile(file, "utf8")).rejects.toThrow();
  });
});
