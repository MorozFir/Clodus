import { describe, expect, it } from "vitest";
import type { GitRun } from "../worktree/types.js";
import { suiteCommandsAt } from "./topic-suite.js";

const root = "/work/repository";
const commit = "committed-config-tip";

describe("committed suite failure context", () => {
  it.each(["list", "read"])(
    "preserves %s operation path commit and EACCES diagnostic",
    async (operation) => {
      const run: GitRun = (args) =>
        Promise.resolve(
          args[0] === "ls-tree" && operation === "read"
            ? { status: 0, stdout: "memory-bank/git.yaml\n", stderr: "" }
            : { status: 1, stdout: "", stderr: "EACCES permission denied" },
        );
      const error: unknown = await suiteCommandsAt(run, root, commit).then(
        () => undefined,
        (failure: unknown) => failure,
      );
      expect(error).toBeInstanceOf(Error);
      const message = (error as Error).message;
      expect(message).toContain(operation);
      expect(message).toContain("memory-bank/git.yaml");
      expect(message).toContain(commit);
      expect(message).toContain("EACCES");
    },
  );
  it("retains validation path commit and primary problem", async () => {
    const run: GitRun = (args) =>
      Promise.resolve({
        status: 0,
        stdout:
          args[0] === "ls-tree"
            ? "memory-bank/git.yaml\n"
            : "suite: { commands: [] }",
        stderr: "",
      });
    const error: unknown = await suiteCommandsAt(run, root, commit).then(
      () => undefined,
      (failure: unknown) => failure,
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("memory-bank/git.yaml");
    expect((error as Error).message).toContain(commit);
    expect((error as Error).message).toContain("suite.commands");
  });
  it("preserves primary parse error without temporary extraction cleanup", async () => {
    const calls: string[][] = [];
    const run: GitRun = (args) => {
      calls.push([...args]);
      return Promise.resolve({
        status: 0,
        stdout: args[0] === "ls-tree" ? "memory-bank/git.yaml\n" : "suite: [",
        stderr: "",
      });
    };
    const error: unknown = await suiteCommandsAt(run, root, commit).then(
      () => undefined,
      (failure: unknown) => failure,
    );
    expect((error as Error).message).toContain("invalid YAML");
    expect((error as Error).message).toContain(commit);
    expect(calls.map((args) => args[0])).toEqual(["ls-tree", "cat-file"]);
  });
});
