import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sha256File, sha256Hex, sha256Parts, shortId } from "./hash.js";

const EMPTY =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

let dir = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "hash-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("sha256Hex", () => {
  it("matches published vectors", () => {
    expect(sha256Hex("")).toBe(EMPTY);
    expect(sha256Hex("abc")).toBe(ABC);
    expect(sha256Hex(new TextEncoder().encode("abc"))).toBe(ABC);
  });

  it("hashes bytes that are not valid UTF-8", () => {
    const bytes = Uint8Array.from([0xff, 0xfe, 0x00, 0x80]);
    expect(sha256Hex(bytes)).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex(bytes)).not.toBe(sha256Hex(new Uint8Array(4)));
    // EN: Different bytes must not collapse to the same text.
    // RU: Разные байты не должны сводиться к одному тексту.
    expect(sha256Hex(Uint8Array.from([0xff]))).not.toBe(
      sha256Hex(Uint8Array.from([0xfe])),
    );
  });
});

describe("sha256File", () => {
  it("hashes file bytes, including non-UTF-8 content", async () => {
    const file = join(dir, "bin");
    const bytes = Uint8Array.from([0xff, 0xfe, 0x00, 0x80, 0x0a]);
    writeFileSync(file, bytes);
    expect(await sha256File(file)).toBe(sha256Hex(bytes));
  });

  it("hashes an empty file", async () => {
    const file = join(dir, "empty");
    writeFileSync(file, "");
    expect(await sha256File(file)).toBe(EMPTY);
  });

  it("rejects when the file does not exist", async () => {
    await expect(sha256File(join(dir, "missing"))).rejects.toThrow();
  });
});

describe("shortId", () => {
  it("returns the leading hex characters", () => {
    expect(shortId(ABC)).toBe("ba7816bf8f01");
    expect(shortId(ABC, 6)).toBe("ba7816");
  });

  it("rejects invalid lengths", () => {
    expect(() => shortId(ABC, 0)).toThrow();
    expect(() => shortId(ABC, 65)).toThrow();
  });
});

describe("sha256Parts", () => {
  it("joins parts with a separator", () => {
    expect(sha256Parts(["a", "b"])).toBe(sha256Hex("a|b"));
    expect(sha256Parts(["a", "b"], "\u0000")).toBe(sha256Hex("a\u0000b"));
  });

  it("is sensitive to part boundaries", () => {
    expect(sha256Parts(["ab", "c"])).not.toBe(sha256Parts(["a", "bc"]));
  });
});
