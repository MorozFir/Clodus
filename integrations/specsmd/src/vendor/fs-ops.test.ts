import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { UsageError } from "../shared/errors.js";
import { applyChanges, resolveInsideReal, type Change } from "./fs-ops.js";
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

// EN: Story sync-symlink-refusal: no write goes through a symbolic link.
// RU: История sync-symlink-refusal: ни одна запись не идет через символическую ссылку.
describe("applyChanges and symbolic links (sync-symlink-refusal)", () => {
  it("refuses a target below a symlink that points outside and writes nothing there", async () => {
    const root = makeTempDir();
    const outside = makeTempDir();
    symlinkSync(outside, join(root, ".specsmd"));
    await expect(
      applyChanges(root, [file(".specsmd/aidlc/a.md", "x\n")]),
    ).rejects.toThrow(/symbolic link/);
    expect(readdirSync(outside)).toEqual([]);
  });

  it("refuses a target below a symlink that points inside the repository", async () => {
    const root = makeTempDir();
    mkdirSync(join(root, "real"));
    symlinkSync(join(root, "real"), join(root, "alias"));
    await expect(
      applyChanges(root, [file("alias/f.txt", "x\n")]),
    ).rejects.toThrow(UsageError);
    expect(readdirSync(join(root, "real"))).toEqual([]);
  });

  it("refuses to write or delete a target that is itself a symlink", async () => {
    const root = makeTempDir();
    writeFiles(root, { "f.txt": "keep\n" });
    symlinkSync(join(root, "f.txt"), join(root, "link"));
    await expect(applyChanges(root, [file("link", "x\n")])).rejects.toThrow(
      /symbolic link/,
    );
    await expect(
      applyChanges(root, [{ kind: "delete", path: "link" }]),
    ).rejects.toThrow(/symbolic link/);
    expect(readFileSync(join(root, "f.txt"), "utf8")).toBe("keep\n");
  });

  it("refuses a dangling symlink as a target", async () => {
    const root = makeTempDir();
    symlinkSync(join(root, "missing"), join(root, "dangling"));
    await expect(applyChanges(root, [file("dangling", "x\n")])).rejects.toThrow(
      /symbolic link/,
    );
    expect(existsSync(join(root, "missing"))).toBe(false);
  });

  it("refuses when the working directory is a symlink and creates no stage directory", async () => {
    const root = makeTempDir();
    const outside = makeTempDir();
    symlinkSync(outside, join(root, ".aidlc-sync"));
    await expect(applyChanges(root, [file("a.txt", "x\n")])).rejects.toThrow(
      /symbolic link/,
    );
    expect(readdirSync(outside)).toEqual([]);
    expect(existsSync(join(root, "a.txt"))).toBe(false);
  });

  it("applies nothing when only a later change goes through a symlink", async () => {
    const root = makeTempDir();
    const outside = makeTempDir();
    symlinkSync(outside, join(root, "bad"));
    await expect(
      applyChanges(root, [file("ok.txt", "x\n"), file("bad/f.txt", "y\n")]),
    ).rejects.toThrow(/symbolic link/);
    expect(existsSync(join(root, "ok.txt"))).toBe(false);
    expect(readdirSync(outside)).toEqual([]);
  });

  it("accepts a root that is reached through a symlink", async () => {
    const real = makeTempDir();
    const holder = makeTempDir();
    symlinkSync(real, join(holder, "alias"));
    await applyChanges(join(holder, "alias"), [file("a.txt", "x\n")]);
    expect(readFileSync(join(real, "a.txt"), "utf8")).toBe("x\n");
  });
});

describe("resolveInsideReal", () => {
  it("returns the absolute path of a plain path, existing or not", async () => {
    const root = makeTempDir();
    writeFiles(root, { "a/b.txt": "x\n" });
    expect(await resolveInsideReal(root, "a/b.txt")).toBe(
      join(root, "a/b.txt"),
    );
    expect(await resolveInsideReal(root, "new/deep/file.txt")).toBe(
      join(root, "new/deep/file.txt"),
    );
  });

  it.each(["/etc/passwd", "../x", "a/../../x", "", ".", "a/../.."])(
    "rejects %j lexically",
    async (path) => {
      await expect(resolveInsideReal(makeTempDir(), path)).rejects.toThrow(
        UsageError,
      );
    },
  );

  it("rejects a path through a symlink", async () => {
    const root = makeTempDir();
    mkdirSync(join(root, "real"));
    symlinkSync(join(root, "real"), join(root, "alias"));
    await expect(resolveInsideReal(root, "alias/x")).rejects.toThrow(
      /symbolic link/,
    );
  });
});
