import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { DEFAULT_GIT_CONFIG, GitConfigError } from "../config/config.js";
import type { GitRun } from "../worktree/types.js";
import { suiteCommandsAt } from "./topic-suite.js";

const root = join(dirname(tmpdir()), "suite-repository", "repo");
const commands = [["node", "topic-check.js"]];

function committedConfig(text: string): GitRun {
  return (args) =>
    Promise.resolve({
      status: 0,
      stdout: args[0] === "ls-tree" ? "memory-bank/git.yaml\n" : text,
      stderr: "",
    });
}

describe("topic suite validation root", () => {
  it("accepts an absolute worktree root beside the repository outside temporary extraction", async () => {
    const text = [
      "schema: aidlc-git/v1",
      `worktree_root: ${JSON.stringify(dirname(root))}`,
      `suite: { commands: ${JSON.stringify(commands)} }`,
    ].join("\n");
    const outcome = await suiteCommandsAt(
      committedConfig(text),
      root,
      "topic-tip",
    ).then(
      (value) => ({ value, error: undefined }),
      (error: unknown) => ({ value: undefined, error }),
    );
    expect(outcome.error).toBeUndefined();
    expect(outcome.value).toEqual(commands);
  });

  it("rejects an absolute worktree root outside the repository parent even inside the temporary parent", async () => {
    const text = [
      "schema: aidlc-git/v1",
      `worktree_root: ${JSON.stringify(join(tmpdir(), "unrelated-worktrees"))}`,
      `suite: { commands: ${JSON.stringify(commands)} }`,
    ].join("\n");
    const error: unknown = await suiteCommandsAt(
      committedConfig(text),
      root,
      "topic-tip",
    ).then(
      () => undefined,
      (failure: unknown) => failure,
    );
    expect(error).toBeInstanceOf(GitConfigError);
    expect((error as GitConfigError).message).toContain(
      "outside the parent directory",
    );
  });
});
describe("topic suite loader contract", () => {
  it("uses default commands for a commit without a configuration file", async () => {
    const run: GitRun = () =>
      Promise.resolve({ status: 0, stdout: "", stderr: "" });
    await expect(suiteCommandsAt(run, root, "topic-tip")).resolves.toEqual(
      DEFAULT_GIT_CONFIG.suite.commands,
    );
  });

  it.each([
    ["invalid YAML", "suite: ["],
    ["suite.commands", "suite: { commands: [] }"],
    ["unknown key", "unexpected: true"],
    ["git check-ref-format", "target_branch: de..v"],
  ])("rejects %s in the committed configuration", async (message, text) => {
    await expect(
      suiteCommandsAt(committedConfig(text), root, "topic-tip"),
    ).rejects.toThrow(message);
  });

  it("retains the commit and failed git operation in read errors", async () => {
    const run: GitRun = (args) =>
      Promise.resolve({
        status: args[0] === "ls-tree" ? 0 : 1,
        stdout: "memory-bank/git.yaml\n",
        stderr: "missing object",
      });
    await expect(suiteCommandsAt(run, root, "topic-tip")).rejects.toThrow(
      "read memory-bank/git.yaml of topic-tip",
    );
  });
});
