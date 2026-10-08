// EN: Tests of story diff-prefix-and-empty-parse-gate: changed lines do not depend on the user's diff configuration.
// RU: Тесты истории diff-prefix-and-empty-parse-gate: измененные строки не зависят от настроек diff пользователя.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  analyzeChangedLines,
  changedProductionLines,
} from "./changed-lines.js";

afterEach(cleanupTempDirs);

const BEFORE =
  "export const a = 1;\nexport const b = 2;\nexport const c = 3;\n";
const AFTER =
  "export const a = 1;\nexport const B = 20;\nexport const C = 30;\n";

function repoWithChange(config: readonly (readonly string[])[]): string {
  const repo = makeRepo({ "src/x.ts": BEFORE, "src/x.test.ts": "t\n" });
  for (const args of config) {
    gitSync(repo, "config", ...args);
  }
  writeFiles(repo, { "src/x.ts": AFTER });
  return repo;
}

const GLOBS = ["src/**/*.ts"];
const TESTS = ["**/*.test.ts"];

describe("changedProductionLines under diff configuration", () => {
  it("returns the changed lines with the default configuration", async () => {
    const repo = repoWithChange([]);
    const changed = await changedProductionLines(repo, "HEAD", GLOBS, TESTS);
    expect([...changed]).toEqual([["src/x.ts", [2, 3]]]);
  });

  it.each([
    ["diff.mnemonicPrefix", ["diff.mnemonicPrefix", "true"]],
    ["diff.noprefix", ["diff.noprefix", "true"]],
    ["diff.srcPrefix and diff.dstPrefix", ["diff.srcPrefix", "old/"]],
  ])("returns the same lines with %s", async (_name, setting) => {
    const config = [setting];
    if (setting[0] === "diff.srcPrefix") {
      config.push(["diff.dstPrefix", "new/"]);
    }
    const repo = repoWithChange(config);
    const changed = await changedProductionLines(repo, "HEAD", GLOBS, TESTS);
    expect([...changed]).toEqual([["src/x.ts", [2, 3]]]);
  });

  it("is not affected by color, external diff or rename detection settings", async () => {
    const repo = repoWithChange([
      ["color.diff", "always"],
      ["diff.renames", "copies"],
      ["diff.external", "false"],
    ]);
    const changed = await changedProductionLines(repo, "HEAD", GLOBS, TESTS);
    expect([...changed]).toEqual([["src/x.ts", [2, 3]]]);
  });

  it("includes untracked production files and skips test files and deleted files", async () => {
    const repo = repoWithChange([["diff.mnemonicPrefix", "true"]]);
    writeFiles(repo, { "src/new.ts": "n1\nn2\n", "src/y.test.ts": "t\n" });
    const changed = await changedProductionLines(repo, "HEAD", GLOBS, TESTS);
    expect([...changed.keys()]).toEqual(["src/new.ts", "src/x.ts"]);
  });
});

describe("analyzeChangedLines", () => {
  it("reports no problem for a normal change", async () => {
    const repo = repoWithChange([["diff.mnemonicPrefix", "true"]]);
    const result = await analyzeChangedLines(repo, "HEAD", GLOBS, TESTS);
    expect(result.problems).toEqual([]);
    expect([...result.changed]).toEqual([["src/x.ts", [2, 3]]]);
  });

  it("reports no problem for a change in test files only or no change", async () => {
    const repo = makeRepo({ "src/x.ts": BEFORE, "src/x.test.ts": "t\n" });
    expect(
      (await analyzeChangedLines(repo, "HEAD", GLOBS, TESTS)).problems,
    ).toEqual([]);
    writeFiles(repo, { "src/x.test.ts": "t2\n" });
    const result = await analyzeChangedLines(repo, "HEAD", GLOBS, TESTS);
    expect(result.problems).toEqual([]);
    expect(result.changed.size).toBe(0);
  });

  it("reports no problem for a binary file, a mode-only change and a deletion", async () => {
    const repo = makeRepo({
      "src/x.ts": BEFORE,
      "src/gone.ts": "bye\n",
      "src/mode.ts": "m\n",
    });
    writeFiles(repo, { "src/blob.bin": "\u0000\u0001\u0002binary\u0000" });
    gitSync(repo, "add", "-A");
    gitSync(repo, "commit", "-q", "-m", "blob");
    writeFiles(repo, { "src/blob.bin": "\u0000\u0003\u0004other\u0000" });
    gitSync(repo, "rm", "-q", "src/gone.ts");
    gitSync(repo, "update-index", "--chmod=+x", "src/mode.ts");
    const result = await analyzeChangedLines(repo, "HEAD", GLOBS, TESTS);
    expect(result.problems).toEqual([]);
  });
});
