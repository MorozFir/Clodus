// EN: Tests of writeTreeOfWorkTree: the tree of the whole work tree that `git diff <base> <tree>` can be run against.
// RU: Тесты writeTreeOfWorkTree: дерево всего рабочего каталога, с которым можно выполнять `git diff <base> <tree>`.
import { readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writeTreeOfWorkTree } from "./git.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  writeFiles,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

function setup() {
  const repo = makeRepo({
    "src/a.ts": "export const a = 1;\n",
    "src/b.ts": "export const b = 2;\n",
    "docs/guide.md": "guide\n",
    "memory-bank/log.md": "base log\n",
    ".gitignore": "ignored.txt\n",
  });
  return { repo, base: gitSync(repo, "rev-parse", "HEAD") };
}

const nameStatus = (repo: string, base: string, tree: string): string[] =>
  gitSync(repo, "diff", "--name-status", "--no-renames", base, tree)
    .split("\n")
    .filter((line) => line !== "");

describe("writeTreeOfWorkTree", () => {
  it("equals the base tree when the work tree is unchanged", async () => {
    const { repo, base } = setup();
    const tree = await writeTreeOfWorkTree(repo, base);
    expect(tree).toBe(gitSync(repo, "rev-parse", `${base}^{tree}`));
  });

  it("makes git diff show only real changes: modified, added (untracked) and deleted files", async () => {
    const { repo, base } = setup();
    writeFiles(repo, {
      "src/a.ts": "export const a = 10;\n",
      "src/new.ts": "export const n = 1;\n",
    });
    rmSync(join(repo, "docs/guide.md"));
    const tree = await writeTreeOfWorkTree(repo, base);
    expect(nameStatus(repo, base, tree)).toEqual([
      "D\tdocs/guide.md",
      "M\tsrc/a.ts",
      "A\tsrc/new.ts",
    ]);
  });

  it("does not list files outside the scope as deleted", async () => {
    const { repo, base } = setup();
    writeFiles(repo, { "src/a.ts": "export const a = 3;\n" });
    const tree = await writeTreeOfWorkTree(repo, base);
    expect(nameStatus(repo, base, tree)).toEqual(["M\tsrc/a.ts"]);
  });

  it("skips ignored files", async () => {
    const { repo, base } = setup();
    writeFiles(repo, {
      "ignored.txt": "x\n",
      "src/a.ts": "export const a = 4;\n",
    });
    const tree = await writeTreeOfWorkTree(repo, base);
    expect(gitSync(repo, "ls-tree", "-r", "--name-only", tree)).not.toContain(
      "ignored.txt",
    );
  });

  it("keeps the base content of excluded paths, whether they changed, appeared or vanished", async () => {
    const { repo, base } = setup();
    writeFiles(repo, {
      "memory-bank/log.md": "changed log\n",
      "memory-bank/bolts/x/vc-01.md": "new\n",
      "src/a.ts": "export const a = 5;\n",
    });
    const tree = await writeTreeOfWorkTree(repo, base, {
      exclude: ["memory-bank"],
    });
    expect(nameStatus(repo, base, tree)).toEqual(["M\tsrc/a.ts"]);
    rmSync(join(repo, "memory-bank/log.md"));
    const again = await writeTreeOfWorkTree(repo, base, {
      exclude: ["memory-bank"],
    });
    expect(again).toBe(tree);
  });

  it("is deterministic for identical work tree content", async () => {
    const { repo, base } = setup();
    writeFiles(repo, { "src/a.ts": "export const a = 6;\n" });
    expect(await writeTreeOfWorkTree(repo, base)).toBe(
      await writeTreeOfWorkTree(repo, base),
    );
  });

  it("leaves the real index and the work tree status untouched", async () => {
    const { repo, base } = setup();
    writeFiles(repo, { "src/staged.ts": "s\n", "src/untracked.ts": "u\n" });
    gitSync(repo, "add", "src/staged.ts");
    // EN: `git status` refreshes the index itself, so it runs before the index is measured.
    // RU: `git status` сам обновляет индекс, поэтому он выполняется до измерения индекса.
    const status = gitSync(repo, "status", "--porcelain");
    const indexFile = join(repo, ".git", "index");
    const bytes = readFileSync(indexFile);
    const mtime = statSync(indexFile).mtimeMs;
    await writeTreeOfWorkTree(repo, base, { exclude: ["memory-bank"] });
    expect(readFileSync(indexFile).equals(bytes)).toBe(true);
    expect(statSync(indexFile).mtimeMs).toBe(mtime);
    expect(gitSync(repo, "status", "--porcelain")).toBe(status);
  });

  it("works from a sub-directory of the repository", async () => {
    const { repo, base } = setup();
    writeFiles(repo, { "src/a.ts": "export const a = 7;\n" });
    const expected = await writeTreeOfWorkTree(repo, base);
    expect(await writeTreeOfWorkTree(join(repo, "src"), base)).toBe(expected);
  });

  it("rejects a base that is not a revision", async () => {
    const { repo } = setup();
    await expect(writeTreeOfWorkTree(repo, "-bad")).rejects.toThrow();
    await expect(writeTreeOfWorkTree(repo, "f".repeat(40))).rejects.toThrow();
  });
});
