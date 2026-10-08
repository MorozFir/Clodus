import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { UsageError } from "../shared/errors.js";
import {
  applyFilePatch,
  diffFile,
  formatPatch,
  parsePatch,
  type FilePatch,
} from "./patch.js";
import { PatchApplyError, PatchFormatError } from "./sync-errors.js";

const bytes = (text: string): Buffer => Buffer.from(text, "utf8");
const lines = (count: number, prefix = "line"): string =>
  Array.from({ length: count }, (_, i) => `${prefix} ${String(i + 1)}\n`).join(
    "",
  );

function diff(before: string, after: string, path = "dir/file.md"): FilePatch {
  const patch = diffFile(path, bytes(before), bytes(after));
  if (patch === undefined) {
    throw new Error("expected a difference");
  }
  return patch;
}

describe("diffFile", () => {
  it("returns undefined when the contents are identical", () => {
    expect(diffFile("a.md", bytes("x\ny\n"), bytes("x\ny\n"))).toBeUndefined();
  });

  it("emits a, b paths, 3 lines of context, LF endings and no index lines", () => {
    const before = lines(20);
    const after = before.replace("line 10\n", "changed 10\n");
    const text = formatPatch([diff(before, after)]);
    expect(text).toBe(
      [
        "diff --git a/dir/file.md b/dir/file.md",
        "--- a/dir/file.md",
        "+++ b/dir/file.md",
        "@@ -7,7 +7,7 @@",
        " line 7",
        " line 8",
        " line 9",
        "-line 10",
        "+changed 10",
        " line 11",
        " line 12",
        " line 13",
        "",
      ].join("\n"),
    );
    expect(text).not.toContain("\r");
    expect(text).not.toMatch(/^index /m);
  });

  it("merges changes separated by at most six unchanged lines into one hunk", () => {
    const before = lines(30);
    const near = before
      .replace("line 5\n", "x5\n")
      .replace("line 12\n", "x12\n");
    expect(diff(before, near).hunks).toHaveLength(1);
    const far = before
      .replace("line 5\n", "x5\n")
      .replace("line 13\n", "x13\n");
    expect(diff(before, far).hunks).toHaveLength(2);
  });

  it("uses the line before the change as start for a zero-length old range", () => {
    const patch = diff("", "one\ntwo\n");
    const text = formatPatch([patch]);
    expect(text).toContain("@@ -0,0 +1,2 @@");
    expect(text).toContain("+one\n+two\n");
  });

  it("encodes a missing final newline on both sides", () => {
    const text = formatPatch([diff("a\nb", "a\nc")]);
    expect(text).toContain(
      "-b\n\\ No newline at end of file\n+c\n\\ No newline at end of file\n",
    );
  });

  it("treats a changed final newline as a change of the last line", () => {
    const patch = diff("a\nb", "a\nb\n");
    expect(applyFilePatch(bytes("a\nb"), patch).toString()).toBe("a\nb\n");
    const back = diff("a\nb\n", "a\nb");
    expect(applyFilePatch(bytes("a\nb\n"), back).toString()).toBe("a\nb");
  });

  it("keeps CR characters as part of the line", () => {
    const patch = diff("a\r\nb\r\n", "a\r\nc\r\n");
    expect(applyFilePatch(bytes("a\r\nb\r\n"), patch).toString()).toBe(
      "a\r\nc\r\n",
    );
  });

  it("refuses binary content with a usage error", () => {
    expect(() =>
      diffFile("b.bin", Buffer.from([0x61, 0x00, 0x62]), bytes("x\n")),
    ).toThrow(UsageError);
    expect(() =>
      diffFile("b.bin", bytes("x\n"), Buffer.from([0xff, 0xfe, 0x0a])),
    ).toThrow(UsageError);
  });
});

describe("parsePatch", () => {
  it("round-trips formatted text", () => {
    const patches = [
      diff(lines(12), lines(12).replace("line 3\n", "")),
      diff("p\nq\n", "p\nq\nr\n", "other/b.md"),
    ];
    const text = formatPatch(patches);
    expect(parsePatch(text)).toEqual(patches);
    expect(formatPatch(parsePatch(text))).toBe(text);
  });

  it("accepts headers with index lines and counts omitted for a single line", () => {
    const text = [
      "diff --git a/x.md b/x.md",
      "index 1111111..2222222 100644",
      "--- a/x.md",
      "+++ b/x.md",
      "@@ -1 +1 @@",
      "-old",
      "+new",
      "",
    ].join("\n");
    const [patch] = parsePatch(text);
    expect(patch?.path).toBe("x.md");
    expect(applyFilePatch(bytes("old\n"), patch as FilePatch).toString()).toBe(
      "new\n",
    );
  });

  it("rejects hunks whose counts do not match their lines", () => {
    const text = "--- a/x.md\n+++ b/x.md\n@@ -1,3 +1,3 @@\n-a\n+b\n";
    expect(() => parsePatch(text)).toThrow(PatchFormatError);
  });

  it("rejects creation and deletion headers", () => {
    const text = "--- /dev/null\n+++ b/x.md\n@@ -0,0 +1 @@\n+a\n";
    expect(() => parsePatch(text)).toThrow(PatchFormatError);
  });

  it("rejects mismatching old and new paths", () => {
    const text = "--- a/x.md\n+++ b/y.md\n@@ -1 +1 @@\n-a\n+b\n";
    expect(() => parsePatch(text)).toThrow(PatchFormatError);
  });

  it("returns an empty list for an empty patch text", () => {
    expect(parsePatch("")).toEqual([]);
  });
});

describe("applyFilePatch", () => {
  it("applies exactly", () => {
    const before = lines(10);
    const after = before.replace("line 5\n", "five\nfive-b\n");
    expect(applyFilePatch(bytes(before), diff(before, after)).toString()).toBe(
      after,
    );
  });

  it("fails when the context differs (no fuzz)", () => {
    const before = lines(10);
    const patch = diff(before, before.replace("line 5\n", "five\n"));
    const drifted = before.replace("line 6\n", "line six\n");
    expect(() => applyFilePatch(bytes(drifted), patch)).toThrow(
      PatchApplyError,
    );
  });

  it("fails when lines were inserted above (no offset search)", () => {
    const before = lines(10);
    const patch = diff(before, before.replace("line 5\n", "five\n"));
    expect(() => applyFilePatch(bytes(`extra\n${before}`), patch)).toThrow(
      PatchApplyError,
    );
  });

  it("fails when a hunk lies beyond the end of the file", () => {
    const before = lines(10);
    const patch = diff(before, before.replace("line 9\n", "nine\n"));
    expect(() => applyFilePatch(bytes(lines(3)), patch)).toThrow(
      PatchApplyError,
    );
  });

  it("fails on binary content", () => {
    const patch = diff("a\n", "b\n");
    expect(() => applyFilePatch(Buffer.from([0x61, 0x00]), patch)).toThrow(
      PatchApplyError,
    );
  });

  it("applies several hunks and a final-newline change", () => {
    const before = lines(40).slice(0, -1);
    const after = `${lines(40).replace("line 2\n", "two\n").replace("line 35\n", "thirty-five\n")}more\n`;
    const patch = diff(before, after);
    expect(patch.hunks.length).toBeGreaterThan(1);
    expect(applyFilePatch(bytes(before), patch).toString()).toBe(after);
  });
});

describe("round trip property", () => {
  const lineArb = fc.constantFrom("a", "b", "c", "", "d d", "\r", "x\ty");
  const docArb = fc
    .tuple(fc.array(lineArb, { maxLength: 25 }), fc.boolean())
    .map(([items, finalNewline]) => {
      const text = items.join("\n");
      return items.length === 0 || !finalNewline ? text : `${text}\n`;
    });

  it("apply(diff(a, b), a) == b", () => {
    fc.assert(
      fc.property(docArb, docArb, (a, b) => {
        const patch = diffFile("f.md", bytes(a), bytes(b));
        if (patch === undefined) {
          expect(a).toBe(b);
          return;
        }
        expect(applyFilePatch(bytes(a), patch).toString()).toBe(b);
        const reparsed = parsePatch(formatPatch([patch]));
        expect(
          applyFilePatch(bytes(a), reparsed[0] as FilePatch).toString(),
        ).toBe(b);
      }),
      { numRuns: 300 },
    );
  });
});
