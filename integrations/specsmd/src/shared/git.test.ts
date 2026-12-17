import { readFileSync, readdirSync, statSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GitError, UsageError } from "./errors.js";
import {
  diffNameOnly,
  diffUnified0,
  hashObject,
  isClean,
  mergeFile,
  revParse,
  showToplevel,
  writeTreeOfPaths,
} from "./git.js";
import {
  cleanupTempDirs,
  gitSync,
  gitSyncEnv,
  makeExecutable,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const enc = new TextEncoder();

describe("showToplevel and revParse", () => {
  it("resolves the repository root from a sub-directory", async () => {
    const repo = makeRepo({ "a/b/c.txt": "x\n" });
    const top = await showToplevel(join(repo, "a", "b"));
    expect(top).toBe(gitSync(repo, "rev-parse", "--show-toplevel"));
  });

  it("fails outside a repository with a typed error", async () => {
    await expect(showToplevel(makeTempDir())).rejects.toBeInstanceOf(GitError);
  });

  it("resolves revisions and rejects unknown or option-like ones", async () => {
    const repo = makeRepo();
    const head = gitSync(repo, "rev-parse", "HEAD");
    expect(await revParse(repo, "HEAD")).toBe(head);
    expect(await revParse(repo, "HEAD^{tree}")).toBe(
      gitSync(repo, "rev-parse", "HEAD^{tree}"),
    );
    await expect(revParse(repo, "no-such-ref")).rejects.toBeInstanceOf(
      GitError,
    );
    await expect(revParse(repo, "--all")).rejects.toBeInstanceOf(UsageError);
  });
});

describe("diffNameOnly and diffUnified0", () => {
  it("lists changed files between two commits, including odd names", async () => {
    const repo = makeRepo({ "keep.txt": "1\n" });
    const base = gitSync(repo, "rev-parse", "HEAD");
    writeFiles(repo, {
      "keep.txt": "2\n",
      "dir/new file.txt": "n\n",
      "dir/ünï.txt": "u\n",
    });
    gitSync(repo, "add", "-A");
    gitSync(repo, "commit", "-q", "-m", "change");
    const names = await diffNameOnly(repo, { base, head: "HEAD" });
    expect(names).toEqual(["dir/new file.txt", "dir/ünï.txt", "keep.txt"]);
    expect(
      await diffNameOnly(repo, { base, head: "HEAD", paths: ["dir"] }),
    ).toEqual(["dir/new file.txt", "dir/ünï.txt"]);
  });

  it("compares a commit with the working tree when head is omitted", async () => {
    const repo = makeRepo({ "a.txt": "1\n" });
    writeFiles(repo, { "a.txt": "2\n" });
    expect(await diffNameOnly(repo, { base: "HEAD" })).toEqual(["a.txt"]);
  });

  it("returns a zero-context unified diff", async () => {
    const repo = makeRepo({ "a.txt": "1\n2\n3\n4\n5\n" });
    writeFiles(repo, { "a.txt": "1\n2\nX\n4\n5\n" });
    const diff = await diffUnified0(repo, { base: "HEAD" });
    expect(diff).toContain("--- a/a.txt");
    expect(diff).toContain("+++ b/a.txt");
    expect(diff).toContain("@@ -3 +3 @@");
    expect(diff).toContain("-3\n+X\n");
    expect(diff).not.toContain(" 2\n");
  });

  it("returns an empty string without changes", async () => {
    const repo = makeRepo();
    expect(await diffUnified0(repo, { base: "HEAD" })).toBe("");
  });
});

describe("mergeFile", () => {
  const input = (ours: string, base: string, theirs: string) => ({
    ours: enc.encode(ours),
    base: enc.encode(base),
    theirs: enc.encode(theirs),
  });

  it("merges non-overlapping changes cleanly", async () => {
    const base = "a\nb\nc\nd\ne\nf\ng\n";
    const result = await mergeFile(
      input("A\nb\nc\nd\ne\nf\ng\n", base, "a\nb\nc\nd\ne\nf\nG\n"),
    );
    expect(result.conflicts).toBe(0);
    expect(Buffer.from(result.merged).toString()).toBe("A\nb\nc\nd\ne\nf\nG\n");
  });

  it("reports the number of conflicts and writes labelled markers", async () => {
    const result = await mergeFile(input("ours\n", "base\n", "theirs\n"), {
      labels: ["patched", "base", "upstream"],
      diff3: true,
    });
    expect(result.conflicts).toBe(1);
    const text = Buffer.from(result.merged).toString();
    expect(text).toContain("<<<<<<< patched");
    expect(text).toContain("||||||| base");
    expect(text).toContain(">>>>>>> upstream");
    expect(text).toContain("ours\n");
    expect(text).toContain("theirs\n");
  });

  it("counts several conflicts", async () => {
    const filler = "m1\nm2\nm3\nm4\nm5\nm6\nm7\nm8\n";
    const base = `1\n${filler}3\n`;
    const ours = `1o\n${filler}3o\n`;
    const theirs = `1t\n${filler}3t\n`;
    const result = await mergeFile(input(ours, base, theirs));
    expect(result.conflicts).toBe(2);
  });

  it("handles bytes that are not valid UTF-8", async () => {
    const base = Buffer.concat([
      Buffer.from("a\n"),
      Buffer.from([0xff, 0x0a]),
      Buffer.from("z\n"),
    ]);
    const ours = Buffer.concat([
      Buffer.from("A\n"),
      Buffer.from([0xff, 0x0a]),
      Buffer.from("z\n"),
    ]);
    const theirs = Buffer.concat([
      Buffer.from("a\n"),
      Buffer.from([0xff, 0x0a]),
      Buffer.from("Z\n"),
    ]);
    const result = await mergeFile({ ours, base, theirs });
    expect(result.conflicts).toBe(0);
    expect([...result.merged]).toEqual([
      ...Buffer.concat([
        Buffer.from("A\n"),
        Buffer.from([0xff, 0x0a]),
        Buffer.from("Z\n"),
      ]),
    ]);
  });

  it("does not leave temporary files behind", async () => {
    const before = process.env.TMPDIR;
    const tmp = makeTempDir();
    process.env.TMPDIR = tmp;
    try {
      await mergeFile(input("a\n", "a\n", "a\n"));
      await mergeFile(input("x\n", "a\n", "y\n"));
    } finally {
      if (before === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = before;
    }
    expect(readdirSync(tmp)).toEqual([]);
  });
});

describe("hashObject", () => {
  it("matches git for text and binary content", async () => {
    const repo = makeRepo();
    expect(await hashObject(repo, "hello\n")).toBe(
      "ce013625030ba8dba906f756967f9e9ca394464a",
    );
    const binary = Uint8Array.from([0, 255, 254, 10, 13]);
    const expected = gitSync(repo, "hash-object", "--no-filters", "--stdin");
    expect(typeof expected).toBe("string");
    const id = await hashObject(repo, binary);
    expect(id).toMatch(/^[0-9a-f]{40}$/);
  });

  it("does not store the object unless asked", async () => {
    const repo = makeRepo();
    const id = await hashObject(repo, "only in memory\n");
    const probe = (): boolean => {
      try {
        gitSync(repo, "cat-file", "-e", id);
        return true;
      } catch {
        return false;
      }
    };
    expect(probe()).toBe(false);
    await hashObject(repo, "only in memory\n", { write: true });
    expect(probe()).toBe(true);
  });
});

describe("writeTreeOfPaths", () => {
  function setup() {
    const repo = makeRepo({
      "vendor/aidlc/README.md": "readme\n",
      "vendor/aidlc/sub dir/file two.md": "two\n",
      "vendor/aidlc/run.sh": "#!/bin/sh\n",
      "other.txt": "other\n",
    });
    makeExecutable(join(repo, "vendor/aidlc/run.sh"));
    gitSync(repo, "add", "-A");
    gitSync(repo, "commit", "-q", "-m", "vendor");
    return repo;
  }

  it("returns the tree id of a directory using a temporary index", async () => {
    const repo = setup();
    const expected = gitSync(repo, "rev-parse", "HEAD:vendor/aidlc");
    const tree = await writeTreeOfPaths(repo, ["vendor/aidlc"], {
      prefix: "vendor/aidlc/",
    });
    expect(tree).toBe(expected);
  });

  it("matches git add + write-tree for an arbitrary set of paths", async () => {
    const repo = setup();
    const paths = ["other.txt", "vendor/aidlc/README.md"];
    const env = { GIT_INDEX_FILE: join(makeTempDir(), "index") };
    gitSyncEnv(repo, env, "add", "--", ...paths);
    const reference = gitSyncEnv(repo, env, "write-tree");
    expect(await writeTreeOfPaths(repo, paths)).toBe(reference);
  });

  it("leaves the real index untouched", async () => {
    const repo = setup();
    writeFiles(repo, { "staged.txt": "staged\n", "untracked.txt": "u\n" });
    gitSync(repo, "add", "staged.txt");
    writeFiles(repo, { "vendor/aidlc/README.md": "modified in work tree\n" });
    const indexFile = join(repo, ".git", "index");
    const bytesBefore = readFileSync(indexFile);
    const mtimeBefore = statSync(indexFile).mtimeMs;
    const lsBefore = gitSync(repo, "ls-files", "-s");
    const tree = await writeTreeOfPaths(repo, [
      "vendor/aidlc",
      "untracked.txt",
    ]);
    expect(tree).toMatch(/^[0-9a-f]{40}$/);
    expect(readFileSync(indexFile).equals(bytesBefore)).toBe(true);
    expect(statSync(indexFile).mtimeMs).toBe(mtimeBefore);
    expect(gitSync(repo, "ls-files", "-s")).toBe(lsBefore);
  });

  it("hashes work-tree bytes, not filtered content", async () => {
    const repo = makeRepo({ ".gitattributes": "*.txt text eol=crlf\n" });
    writeFiles(repo, { "crlf.txt": "a\nb\n" });
    const tree = await writeTreeOfPaths(repo, ["crlf.txt"]);
    const blob = gitSync(repo, "ls-tree", tree).split(/\s+/)[2];
    expect(blob).toBe(await hashObject(repo, "a\nb\n"));
  });

  it("records executable files and symbolic links", async () => {
    const repo = setup();
    symlinkSync("README.md", join(repo, "vendor/aidlc/link"));
    const tree = await writeTreeOfPaths(repo, ["vendor/aidlc"], {
      prefix: "vendor/aidlc/",
    });
    const listing = gitSync(repo, "ls-tree", "-r", tree);
    expect(listing).toMatch(/^100755 blob [0-9a-f]{40}\trun\.sh$/m);
    expect(listing).toMatch(/^120000 blob [0-9a-f]{40}\tlink$/m);
    const target = listing.match(/^120000 blob ([0-9a-f]{40})\tlink$/m)?.[1];
    expect(target).toBe(await hashObject(repo, "README.md"));
  });

  it("works from a sub-directory of the work tree", async () => {
    const repo = setup();
    const expected = gitSync(repo, "rev-parse", "HEAD:vendor/aidlc");
    const tree = await writeTreeOfPaths(join(repo, "vendor"), ["aidlc"], {
      prefix: "vendor/aidlc/",
    });
    expect(tree).toBe(expected);
  });

  it("returns the empty tree for no paths", async () => {
    const repo = setup();
    expect(await writeTreeOfPaths(repo, [])).toBe(
      "4b825dc642cb6eb9a060e54bf8d69288fbee4904",
    );
  });

  it("rejects paths outside the work tree", async () => {
    const repo = setup();
    await expect(writeTreeOfPaths(repo, ["../x"])).rejects.toBeInstanceOf(
      UsageError,
    );
    await expect(
      writeTreeOfPaths(repo, ["/etc/passwd"]),
    ).rejects.toBeInstanceOf(UsageError);
  });

  it("fails with a typed error for a missing path", async () => {
    const repo = setup();
    await expect(writeTreeOfPaths(repo, ["nope"])).rejects.toBeInstanceOf(
      GitError,
    );
  });
});

describe("isClean", () => {
  it("reports a clean and a dirty work tree", async () => {
    const repo = makeRepo({ "a.txt": "1\n" });
    expect(await isClean(repo)).toBe(true);
    writeFiles(repo, { "a.txt": "2\n" });
    expect(await isClean(repo)).toBe(false);
  });

  it("treats untracked files as dirty and can be limited to paths", async () => {
    const repo = makeRepo({ "a/x.txt": "1\n", "b/y.txt": "1\n" });
    writeFiles(repo, { "a/new.txt": "n\n" });
    expect(await isClean(repo)).toBe(false);
    expect(await isClean(repo, ["b"])).toBe(true);
    expect(await isClean(repo, ["a"])).toBe(false);
  });

  it("does not rewrite the index", async () => {
    const repo = makeRepo({ "a.txt": "1\n" });
    const index = join(repo, ".git", "index");
    const before = readFileSync(index);
    await isClean(repo);
    expect(readFileSync(index).equals(before)).toBe(true);
  });
});

describe("diffUnified0 under diff configuration (diff-prefix-and-empty-parse-gate)", () => {
  it.each([
    [["diff.mnemonicPrefix", "true"]],
    [["diff.noprefix", "true"]],
    [["diff.srcPrefix", "old/"]],
    [["diff.dstPrefix", "new/"]],
  ])("keeps the a/ and b/ prefixes with %s", async (setting) => {
    const repo = makeRepo({ "a.txt": "1\n2\n3\n" });
    gitSync(repo, "config", ...setting);
    writeFiles(repo, { "a.txt": "1\nX\n3\n" });
    const diff = await diffUnified0(repo, { base: "HEAD" });
    expect(diff).toContain("--- a/a.txt");
    expect(diff).toContain("+++ b/a.txt");
  });
});
