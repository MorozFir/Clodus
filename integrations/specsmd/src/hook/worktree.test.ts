import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../shared/test-helpers.js";
import { link } from "./test-helpers.js";
import { findWorktreeRoot, relativeToRoot, resolveReal } from "./worktree.js";

afterEach(cleanupTempDirs);

function dir(): string {
  return realpathSync(makeTempDir("aidlc-wt-"));
}

describe("findWorktreeRoot", () => {
  it("finds the nearest directory that holds .git", () => {
    const root = dir();
    mkdirSync(join(root, ".git"));
    mkdirSync(join(root, "a", "b"), { recursive: true });
    expect(findWorktreeRoot(join(root, "a", "b"))).toBe(root);
  });

  it("accepts a .git file, the form used by linked work trees", () => {
    const root = dir();
    writeFileSync(join(root, ".git"), "gitdir: /elsewhere\n");
    mkdirSync(join(root, "sub"));
    expect(findWorktreeRoot(join(root, "sub"))).toBe(root);
  });

  it("falls back to the nearest memory-bank directory without git", () => {
    const root = dir();
    mkdirSync(join(root, "memory-bank"));
    mkdirSync(join(root, "x", "y"), { recursive: true });
    expect(findWorktreeRoot(join(root, "x", "y"))).toBe(root);
  });

  it("returns null outside any work tree", () => {
    expect(findWorktreeRoot(dir())).toBeNull();
  });

  it("returns null for a directory that does not exist", () => {
    expect(findWorktreeRoot(join(dir(), "missing", "deeper"))).toBeNull();
  });

  it("returns the real path of a root reached through a symlink", () => {
    const root = dir();
    mkdirSync(join(root, "real", ".git"), { recursive: true });
    link(root, "alias", join(root, "real"));
    expect(findWorktreeRoot(join(root, "alias"))).toBe(join(root, "real"));
  });
});

describe("resolveReal", () => {
  it("keeps a plain existing path", () => {
    const root = dir();
    mkdirSync(join(root, "a"));
    expect(resolveReal(join(root, "a"))).toBe(join(root, "a"));
  });

  it("resolves a symlink to its target", () => {
    const root = dir();
    mkdirSync(join(root, "src"));
    link(root, "alias", join(root, "src"));
    expect(resolveReal(join(root, "alias", "x.ts"))).toBe(
      join(root, "src", "x.ts"),
    );
  });

  it("follows a link before a '..' segment, as the kernel does", () => {
    const root = dir();
    mkdirSync(join(root, "deep", "inner"), { recursive: true });
    link(root, "hop", join(root, "deep", "inner"));
    // EN: hop/.. is deep, not the parent of hop. RU: hop/.. это deep, а не родитель hop.
    // EN: `join` would collapse the segments, so the raw path is built by concatenation.
    // RU: `join` схлопнул бы сегменты, поэтому сырой путь собирается конкатенацией.
    expect(resolveReal(`${root}/hop/../f.txt`)).toBe(
      join(root, "deep", "f.txt"),
    );
  });

  it("keeps a missing tail lexically and normalizes '..' inside it", () => {
    const root = dir();
    expect(resolveReal(`${root}/new/dir/../file.ts`)).toBe(
      join(root, "new", "file.ts"),
    );
  });

  it("resolves a relative link target against the link directory", () => {
    const root = dir();
    mkdirSync(join(root, "a"));
    mkdirSync(join(root, "b"));
    link(root, "a/to-b", "../b");
    expect(resolveReal(join(root, "a", "to-b", "f"))).toBe(
      join(root, "b", "f"),
    );
  });

  it("does not hang or throw on a symlink loop", () => {
    const root = dir();
    link(root, "one", join(root, "two"));
    link(root, "two", join(root, "one"));
    expect(() => resolveReal(join(root, "one", "x"))).not.toThrow();
  });

  it("never throws for arbitrary relative segments", () => {
    const root = dir();
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom("a", "..", ".", "b c", "", "é"), {
          maxLength: 8,
        }),
        (parts) => {
          expect(() => resolveReal(join(root, ...parts))).not.toThrow();
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("relativeToRoot", () => {
  it("resolves a relative path against the input cwd", () => {
    const root = dir();
    mkdirSync(join(root, "pkg"));
    expect(relativeToRoot(root, join(root, "pkg"), "src/x.ts")).toBe(
      "pkg/src/x.ts",
    );
  });

  it("accepts an absolute path inside the root", () => {
    const root = dir();
    expect(relativeToRoot(root, root, join(root, "src", "x.ts"))).toBe(
      "src/x.ts",
    );
  });

  it("canonicalizes '..' segments before matching", () => {
    const root = dir();
    expect(relativeToRoot(root, root, "docs/../src/x.test.ts")).toBe(
      "src/x.test.ts",
    );
  });

  it("follows a symlink into a guarded directory", () => {
    const root = dir();
    mkdirSync(join(root, "src"));
    link(root, "docs/innocent", join(root, "src"));
    expect(relativeToRoot(root, root, "docs/innocent/x.test.ts")).toBe(
      "src/x.test.ts",
    );
  });

  it("follows a symlink to a single file", () => {
    const root = dir();
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "x.test.ts"), "");
    link(root, "alias.ts", join(root, "src", "x.test.ts"));
    expect(relativeToRoot(root, root, "alias.ts")).toBe("src/x.test.ts");
  });

  it("returns null for a path outside the root", () => {
    const root = dir();
    expect(relativeToRoot(root, root, "../elsewhere/x.ts")).toBeNull();
    expect(relativeToRoot(root, root, "/etc/passwd")).toBeNull();
  });

  it("returns null for a symlink that leaves the root", () => {
    const root = dir();
    const outside = dir();
    link(root, "exit", outside);
    expect(relativeToRoot(root, root, "exit/x.ts")).toBeNull();
  });

  it("does not treat a sibling with the same prefix as inside", () => {
    const base = dir();
    mkdirSync(join(base, "repo"));
    mkdirSync(join(base, "repo-other"));
    expect(
      relativeToRoot(
        join(base, "repo"),
        join(base, "repo"),
        "../repo-other/x.ts",
      ),
    ).toBeNull();
  });

  it("maps the root itself to the empty path", () => {
    const root = dir();
    expect(relativeToRoot(root, root, ".")).toBe("");
  });

  it("uses POSIX separators and drops a trailing slash", () => {
    const root = dir();
    expect(relativeToRoot(root, root, "src/dir/")).toBe("src/dir");
  });
});
