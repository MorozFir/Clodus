import {
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { applyChanges, type Change } from "./fs-ops.js";
import { readTree } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const file = (path: string, text: string, mode = "100644"): Change => ({
  kind: "write",
  path,
  content: Buffer.from(text),
  mode,
});

describe("applyChanges", () => {
  it("writes new and existing files, creating directories, with the requested mode", async () => {
    const root = makeTempDir();
    writeFiles(root, { "a/old.txt": "old\n" });
    await applyChanges(root, [
      file("a/old.txt", "new\n"),
      file("b/c/new.txt", "created\n"),
      file("run.sh", "#!/bin/sh\n", "100755"),
    ]);
    expect(readFileSync(join(root, "a/old.txt"), "utf8")).toBe("new\n");
    expect(readFileSync(join(root, "b/c/new.txt"), "utf8")).toBe("created\n");
    expect(statSync(join(root, "run.sh")).mode & 0o111).not.toBe(0);
    expect(statSync(join(root, "a/old.txt")).mode & 0o111).toBe(0);
  });

  it("deletes files and replaces a directory as a whole", async () => {
    const root = makeTempDir();
    writeFiles(root, {
      "gone.txt": "x\n",
      "dir/a.txt": "a\n",
      "dir/sub/b.txt": "b\n",
    });
    await applyChanges(root, [
      { kind: "delete", path: "gone.txt" },
      {
        kind: "replaceDir",
        path: "dir",
        files: new Map([
          ["c.txt", { content: Buffer.from("c\n"), mode: "100644" }],
        ]),
      },
    ]);
    expect(existsSync(join(root, "gone.txt"))).toBe(false);
    expect(readTree(join(root, "dir"))).toEqual({ "c.txt": "c\n" });
  });

  it("removes its staging and rollback directories after success", async () => {
    const root = makeTempDir();
    await applyChanges(root, [file("x.txt", "x\n")]);
    expect(existsSync(join(root, ".aidlc-sync/stage"))).toBe(false);
    expect(existsSync(join(root, ".aidlc-sync/rollback"))).toBe(false);
  });

  it("leaves the work tree untouched and removes staging when staging fails", async () => {
    const root = makeTempDir();
    writeFiles(root, { "a.txt": "a\n", "b.txt": "b\n" });
    const before = readTree(root);
    let staged = 0;
    await expect(
      applyChanges(
        root,
        [file("a.txt", "A\n"), file("b.txt", "B\n"), file("c.txt", "C\n")],
        {
          onStaged: () => {
            staged += 1;
            if (staged === 2) {
              throw new Error("no space left on device");
            }
          },
        },
      ),
    ).rejects.toThrow("no space left on device");
    expect(readTree(root)).toEqual(before);
    expect(existsSync(join(root, ".aidlc-sync"))).toBe(false);
  });

  it("restores every original when placing fails midway", async () => {
    const root = makeTempDir();
    writeFiles(root, { "a.txt": "a\n", "b.txt": "b\n", "dir/x.txt": "x\n" });
    const before = readTree(root);
    let placed = 0;
    await expect(
      applyChanges(
        root,
        [
          file("a.txt", "A\n"),
          { kind: "delete", path: "b.txt" },
          file("new/n.txt", "N\n"),
          {
            kind: "replaceDir",
            path: "dir",
            files: new Map([
              ["y.txt", { content: Buffer.from("y\n"), mode: "100644" }],
            ]),
          },
        ],
        {
          onPlaced: () => {
            placed += 1;
            if (placed === 4) {
              throw new Error("interrupted");
            }
          },
        },
      ),
    ).rejects.toThrow("interrupted");
    const after = readTree(root);
    expect(after).toEqual(before);
    expect(existsSync(join(root, "new/n.txt"))).toBe(false);
    expect(existsSync(join(root, ".aidlc-sync/stage"))).toBe(false);
    expect(existsSync(join(root, ".aidlc-sync/rollback"))).toBe(false);
  });

  it("refuses paths that leave the root", async () => {
    const root = makeTempDir();
    mkdirSync(join(root, "inner"));
    writeFileSync(join(root, "keep.txt"), "k\n");
    await expect(
      applyChanges(join(root, "inner"), [file("../keep.txt", "x\n")]),
    ).rejects.toThrow(/outside/);
    await expect(applyChanges(root, [file("/etc/x", "x\n")])).rejects.toThrow(
      /outside/,
    );
    expect(readFileSync(join(root, "keep.txt"), "utf8")).toBe("k\n");
  });

  it("is a no-op for an empty change list", async () => {
    const root = makeTempDir();
    await applyChanges(root, []);
    expect(existsSync(join(root, ".aidlc-sync"))).toBe(false);
  });
});
