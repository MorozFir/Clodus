import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_ATTACHMENT_BYTES, storeAttachment, UploadError } from "./attachments.js";

async function config() {
  return { attachmentsDir: await mkdtemp(path.join(tmpdir(), "att-")) };
}

describe("storeAttachment", () => {
  it("stores the file under the page directory and returns its relative path", async () => {
    const cfg = await config();
    const rel = await storeAttachment(cfg, "release-notes", "diagram.png", new Uint8Array([1, 2, 3]));
    expect(rel).toBe(path.join("release-notes", "diagram.png"));
    expect([...(await readFile(path.join(cfg.attachmentsDir, rel)))]).toEqual([1, 2, 3]);
  });

  it("rejects file types that are not allowed", async () => {
    await expect(storeAttachment(await config(), "p", "run.sh", new Uint8Array(1))).rejects.toBeInstanceOf(UploadError);
  });

  it("rejects files of 5 MiB or more", async () => {
    const big = new Uint8Array(MAX_ATTACHMENT_BYTES + 1);
    await expect(storeAttachment(await config(), "p", "big.pdf", big)).rejects.toBeInstanceOf(UploadError);
  });
});
