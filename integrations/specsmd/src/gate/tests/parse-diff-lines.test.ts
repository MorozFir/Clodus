// EN: Tests of the `git diff -U0` parser (story green-gate-changed-line-coverage, AC-4, EC-3).
// RU: Тесты разбора `git diff -U0` (история green-gate-changed-line-coverage, AC-4, EC-3).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { diffUnified0 } from "../../shared/git.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { parseAddedLines } from "./parse-diff-lines.js";
import { fixture } from "./test-helpers.js";

afterEach(cleanupTempDirs);

describe("parseAddedLines (fixture)", () => {
  const added = parseAddedLines(fixture("diff-u0.patch"));

  it("lists added and replaced lines per file", () => {
    expect(added.get("internal/verify/ledger.go")).toEqual([11, 12, 13, 24]);
  });

  it("reads a hunk header without a count as one line", () => {
    expect(added.get("internal/verify/ledger.go")).toContain(24);
  });

  it("ignores pure deletions", () => {
    expect(added.get("internal/verify/ledger.go")).not.toContain(33);
  });

  it("lists the lines of a new file", () => {
    expect(added.get("internal/verify/fresh.go")).toEqual([1, 2]);
  });

  it("excludes deleted files and binary files", () => {
    expect(added.has("internal/verify/gone.go")).toBe(false);
    expect(added.has("assets/logo.png")).toBe(false);
  });

  it("returns an empty map for an empty diff", () => {
    expect(parseAddedLines("").size).toBe(0);
  });
});

describe("parseAddedLines (paths)", () => {
  it("handles paths with spaces and quoted non-ASCII paths", () => {
    const diff = [
      "diff --git a/dir/a b.ts b/dir/a b.ts",
      "--- a/dir/a b.ts",
      "+++ b/dir/a b.ts\t",
      "@@ -0,0 +1 @@",
      "+x",
      'diff --git "a/\\321\\204.ts" "b/\\321\\204.ts"',
      '--- "a/\\321\\204.ts"',
      '+++ "b/\\321\\204.ts"',
      "@@ -1 +1,2 @@",
      "+y",
      "+z",
    ].join("\n");
    const added = parseAddedLines(diff);
    expect(added.get("dir/a b.ts")).toEqual([1]);
    expect(added.get("ф.ts")).toEqual([1, 2]);
  });
});

describe("parseAddedLines (escapes)", () => {
  it("decodes backslash escapes in quoted paths", () => {
    const diff = [
      '+++ "b/tab\\there \\"q\\" back\\\\slash\\x"',
      "@@ -0,0 +1 @@",
      "+x",
    ].join("\n");
    expect([...parseAddedLines(diff).keys()]).toEqual([
      'tab\there "q" back\\slashx',
    ]);
  });
});

describe("parseAddedLines (real git output)", () => {
  it("matches the added lines of a real repository diff", async () => {
    const repo = makeRepo({
      "src/a.ts": "one\ntwo\nthree\nfour\n",
      "src/gone.ts": "bye\n",
    });
    writeFileSync(join(repo, "src/a.ts"), "one\nTWO\nthree\nfour\nfive\nsix\n");
    gitSync(repo, "rm", "-q", "src/gone.ts");
    writeFiles(repo, { "src/new.ts": "n1\nn2\nn3\n" });
    gitSync(repo, "add", "-A");
    const diff = await diffUnified0(repo, { base: "HEAD" });
    const added = parseAddedLines(diff);
    expect(added.get("src/a.ts")).toEqual([2, 5, 6]);
    expect(added.get("src/new.ts")).toEqual([1, 2, 3]);
    expect(added.has("src/gone.ts")).toBe(false);
  });
});
