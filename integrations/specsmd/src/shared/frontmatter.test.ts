import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EncodingError, FrontmatterError } from "./errors.js";
import {
  FrontmatterDocument,
  readFrontmatter,
  writeFrontmatter,
} from "./frontmatter.js";

const SAMPLE =
  "---\n" +
  "id: node-toolchain-scaffold\n" +
  "# keep this comment\n" +
  "type: simple-construction-bolt\n" +
  "status: planned\n" +
  "stories: [a, b]\n" +
  "created: 2026-10-05T13:50:00Z\n" +
  "nested:\n" +
  "  zeta: 1\n" +
  "  alpha: 2\n" +
  "---\n" +
  "\n# Title\n\nBody  with trailing spaces  \n\r\nlast line without newline";

const enc = new TextEncoder();
const bytes = (text: string): Uint8Array => enc.encode(text);

let dir = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fm-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("FrontmatterDocument.parse", () => {
  it("exposes data, key order and body", () => {
    const doc = FrontmatterDocument.parse(bytes(SAMPLE));
    expect(doc.hasFrontmatter).toBe(true);
    expect(doc.keys).toEqual([
      "id",
      "type",
      "status",
      "stories",
      "created",
      "nested",
    ]);
    expect(doc.get("status")).toBe("planned");
    expect(doc.get("stories")).toEqual(["a", "b"]);
    expect(doc.data.nested).toEqual({ zeta: 1, alpha: 2 });
    expect(Buffer.from(doc.body).toString("utf8")).toBe(
      "\n# Title\n\nBody  with trailing spaces  \n\r\nlast line without newline",
    );
  });

  it("keeps ISO timestamps as strings", () => {
    const doc = FrontmatterDocument.parse(bytes(SAMPLE));
    expect(doc.get("created")).toBe("2026-10-05T13:50:00Z");
  });

  it("accepts string input", () => {
    expect(FrontmatterDocument.parse(SAMPLE).get("id")).toBe(
      "node-toolchain-scaffold",
    );
  });

  it("treats an empty header as empty data", () => {
    const doc = FrontmatterDocument.parse("---\n---\nbody\n");
    expect(doc.data).toEqual({});
    expect(doc.keys).toEqual([]);
    expect(Buffer.from(doc.body).toString()).toBe("body\n");
  });

  it("handles CRLF delimiters", () => {
    const text = "---\r\nid: a\r\n---\r\nbody\r\n";
    const doc = FrontmatterDocument.parse(text);
    expect(doc.get("id")).toBe("a");
    expect(Buffer.from(doc.body).toString()).toBe("body\r\n");
    expect(Buffer.from(doc.toBytes()).toString()).toBe(text);
  });

  it("handles a header closed on the last line without newline", () => {
    const doc = FrontmatterDocument.parse("---\nid: a\n---");
    expect(doc.get("id")).toBe("a");
    expect(doc.body.length).toBe(0);
  });

  it("does not treat a later --- line in the body as a delimiter", () => {
    const text = "---\nid: a\n---\nbody\n---\nnot: header\n---\n";
    const doc = FrontmatterDocument.parse(text);
    expect(Buffer.from(doc.body).toString()).toBe(
      "body\n---\nnot: header\n---\n",
    );
  });

  it("keeps a UTF-8 byte order mark", () => {
    const text = "﻿---\nid: a\n---\nbody\n";
    const doc = FrontmatterDocument.parse(text, { file: "bom.md" });
    expect(doc.get("id")).toBe("a");
    expect(Buffer.from(doc.toBytes()).toString("utf8")).toBe(text);
  });
});

describe("round trip", () => {
  it("returns identical bytes when nothing changed", () => {
    const input = bytes(SAMPLE);
    const output = FrontmatterDocument.parse(input).toBytes();
    expect(Buffer.from(output).equals(Buffer.from(input))).toBe(true);
  });

  it("keeps body bytes and key order after a field update", () => {
    const doc = FrontmatterDocument.parse(SAMPLE);
    const bodyBefore = Buffer.from(doc.body);
    doc.set("status", "in-progress");
    const out = FrontmatterDocument.parse(doc.toBytes());
    expect(out.keys).toEqual(doc.keys);
    expect(out.keys).toEqual([
      "id",
      "type",
      "status",
      "stories",
      "created",
      "nested",
    ]);
    expect(out.get("status")).toBe("in-progress");
    expect(Buffer.from(out.body).equals(bodyBefore)).toBe(true);
    expect(out.data.nested).toEqual({ zeta: 1, alpha: 2 });
    expect(Buffer.from(doc.toBytes()).toString("utf8")).toContain(
      "# keep this comment",
    );
  });

  it("appends new keys at the end and removes deleted keys", () => {
    const doc = FrontmatterDocument.parse(SAMPLE);
    doc.set("started", "2026-10-05T14:14:00Z");
    doc.delete("type");
    expect(doc.keys).toEqual([
      "id",
      "status",
      "stories",
      "created",
      "nested",
      "started",
    ]);
    expect(doc.has("type")).toBe(false);
    expect(doc.has("started")).toBe(true);
  });

  it("does not reflow long strings", () => {
    const long = "word ".repeat(80).trim();
    const doc = FrontmatterDocument.parse("---\nid: a\n---\nb\n");
    doc.set("summary", long);
    expect(FrontmatterDocument.parse(doc.toBytes()).get("summary")).toBe(long);
    expect(Buffer.from(doc.toBytes()).toString()).toContain(long);
  });

  it("keeps arbitrary body text intact after an update", () => {
    const body = "тело ✓ \u0000 binary-ish\r\n\r\n";
    const doc = FrontmatterDocument.parse(`---\nid: a\n---\n${body}`);
    doc.set("id", "b");
    const out = FrontmatterDocument.parse(doc.toBytes());
    expect(Buffer.from(out.body).toString("utf8")).toBe(body);
  });

  it("creates a header for a document that had none", () => {
    const doc = FrontmatterDocument.parse("plain body\n", {
      allowMissing: true,
    });
    expect(doc.hasFrontmatter).toBe(false);
    expect(doc.data).toEqual({});
    expect(Buffer.from(doc.toBytes()).toString()).toBe("plain body\n");
    doc.set("id", "x");
    expect(Buffer.from(doc.toBytes()).toString()).toBe(
      "---\nid: x\n---\nplain body\n",
    );
  });
});

describe("errors", () => {
  it("reports missing frontmatter with file and line", () => {
    expect.assertions(4);
    try {
      FrontmatterDocument.parse("# no header\n", { file: "x.md" });
    } catch (error) {
      expect(error).toBeInstanceOf(FrontmatterError);
      const parse = error as FrontmatterError;
      expect(parse.file).toBe("x.md");
      expect(parse.line).toBe(1);
      expect(parse.message).toContain("x.md:1");
    }
  });

  it("reports an unterminated header at the opening line", () => {
    expect.assertions(2);
    try {
      FrontmatterDocument.parse("---\nid: a\nno end\n", { file: "x.md" });
    } catch (error) {
      expect((error as FrontmatterError).line).toBe(1);
      expect((error as FrontmatterError).file).toBe("x.md");
    }
  });

  it("reports YAML syntax errors with the file line", () => {
    expect.assertions(3);
    try {
      FrontmatterDocument.parse("---\nid: a\nbad: [unclosed\nz: 1\n---\nb\n", {
        file: "y.md",
      });
    } catch (error) {
      expect(error).toBeInstanceOf(FrontmatterError);
      const line = (error as FrontmatterError).line;
      expect(line).toBeGreaterThanOrEqual(3);
      expect(line).toBeLessThanOrEqual(5);
    }
  });

  it("reports duplicate keys", () => {
    expect(() =>
      FrontmatterDocument.parse("---\nid: a\nid: b\n---\n", { file: "d.md" }),
    ).toThrow(FrontmatterError);
  });

  it("rejects a header that is not a mapping", () => {
    expect.assertions(2);
    try {
      FrontmatterDocument.parse("---\n- a\n- b\n---\n", { file: "l.md" });
    } catch (error) {
      expect(error).toBeInstanceOf(FrontmatterError);
      expect((error as FrontmatterError).line).toBe(2);
    }
  });

  it("reports an encoding error for bytes that are not UTF-8", () => {
    const bad = Buffer.concat([
      Buffer.from("---\nid: a\n---\nbody "),
      Buffer.from([0xff, 0xfe, 0xfd]),
      Buffer.from("\n"),
    ]);
    expect.assertions(2);
    try {
      FrontmatterDocument.parse(bad, { file: "bin.md" });
    } catch (error) {
      expect(error).toBeInstanceOf(EncodingError);
      expect((error as EncodingError).file).toBe("bin.md");
    }
  });
});

describe("file helpers", () => {
  it("reads and writes back identical bytes", async () => {
    const file = join(dir, "bolt.md");
    writeFileSync(file, SAMPLE);
    const doc = await readFrontmatter(file);
    await writeFrontmatter(file, doc);
    expect(readFileSync(file, "utf8")).toBe(SAMPLE);
  });

  it("reports the path in parse errors", async () => {
    const file = join(dir, "broken.md");
    writeFileSync(file, "no header\n");
    await expect(readFrontmatter(file)).rejects.toMatchObject({
      file,
      line: 1,
    });
  });

  it("persists updates", async () => {
    const file = join(dir, "bolt.md");
    writeFileSync(file, SAMPLE);
    const doc = await readFrontmatter(file);
    doc.set("status", "complete");
    await writeFrontmatter(file, doc);
    expect((await readFrontmatter(file)).get("status")).toBe("complete");
  });
});
