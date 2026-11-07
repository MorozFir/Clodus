import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { GitConfigError, loadGitConfig, validateGitConfig } from "./config.js";

afterEach(cleanupTempDirs);
const commands = [["node", "check.cjs"]];

describe("trusted ignored configuration", () => {
  it("loads literal committed input declarations without changing commands", async () => {
    const root = makeRepo();
    const paths = ["node_modules/", "dist/", ".local/settings.json"];
    writeFiles(root, {
      "memory-bank/git.yaml": `schema: aidlc-git/v1\nsuite:\n  commands: ${JSON.stringify(commands)}\n  trusted_ignored_paths: ${JSON.stringify(paths)}\n`,
    });
    const outcome = await loadGitConfig(root).then(
      (value) => ({ value, error: undefined }),
      (error: unknown) => ({ value: undefined, error }),
    );
    expect(outcome.error).toBeUndefined();
    expect(outcome.value?.suite).toEqual({
      commands,
      trusted_ignored_paths: paths,
    });
  });
  it("defaults absent declarations to no trusted inputs", () => {
    const config = validateGitConfig({ suite: { commands } }, makeRepo());
    expect(
      (config.suite as unknown as { trusted_ignored_paths?: unknown })
        .trusted_ignored_paths ?? [],
    ).toEqual([]);
  });
  it("accepts an explicit empty list", () => {
    let config: unknown, error: unknown;
    try {
      config = validateGitConfig(
        { suite: { commands, trusted_ignored_paths: [] } },
        makeRepo(),
      );
    } catch (failure) {
      error = failure;
    }
    expect(error).toBeUndefined();
    expect((config as { suite?: unknown }).suite).toEqual({
      commands,
      trusted_ignored_paths: [],
    });
  });
  it.each([
    ["absolute", ["/tmp/cache/"]],
    ["drive", ["C:/cache/"]],
    ["root", ["/"]],
    ["dot", ["."]],
    ["dot directory", ["./"]],
    ["parent", ["../cache/"]],
    ["embedded parent", ["cache/../other/"]],
    ["glob", ["cache/**"]],
    ["question wildcard", ["cache/?"]],
    ["bracket wildcard", ["cache/[ab]"]],
    ["brace wildcard", ["cache/{a,b}"]],
    ["git metadata", [".git/"]],
    ["nested git metadata", ["cache/.git/config"]],
    ["empty path", [""]],
    ["double separator", ["cache//files/"]],
    ["dot segment", ["cache/./files/"]],
    ["backslash", ["cache\\files/"]],
    ["scalar", "cache/"],
    ["null", null],
    ["nonstring", [7]],
  ])(
    "rejects unsafe %s declaration with configuration context",
    (_name, paths) => {
      let error: unknown;
      try {
        validateGitConfig(
          { suite: { commands, trusted_ignored_paths: paths } },
          makeRepo(),
        );
      } catch (failure) {
        error = failure;
      }
      expect(error).toBeInstanceOf(GitConfigError);
      expect((error as Error).message).toContain("suite.trusted_ignored_paths");
    },
  );
});
