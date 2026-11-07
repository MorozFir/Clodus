import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  MERGE_REQUEST_PATH,
  completeTopic,
  headOf,
  makeDeliveryEnv,
  runGitCli,
  writeAndCommit,
} from "../test-helpers.js";
import {
  TERMINAL_ENV,
  makeSuiteProbe,
  resultFileOf,
  suiteConfigLines,
} from "../suite/test-helpers.js";

afterEach(cleanupTempDirs);

describe("finish committed content boundary", () => {
  it.each(["ignored", "skip-worktree", "assume-unchanged", "staged-only"])(
    "refuses %s content without running or recording suite",
    async (kind) => {
      const probe = makeSuiteProbe();
      const env = makeDeliveryEnv({
        configExtra: suiteConfigLines([probe.command("must-not-execute")]),
      });
      completeTopic(env);
      if (kind === "ignored")
        writeAndCommit(env.topicDir, { ".gitignore": "hidden-config.json\n" });
      const path = kind === "ignored" ? "hidden-config.json" : "src/feature.ts";
      if (kind === "skip-worktree" || kind === "assume-unchanged")
        gitSync(env.topicDir, "update-index", `--${kind}`, path);
      writeFiles(env.topicDir, {
        [path]:
          kind === "ignored"
            ? '{"enabled":false}\n'
            : "export const feature = 2;\n",
      });
      if (kind === "staged-only") gitSync(env.topicDir, "add", path);
      const tip = headOf(env.topicDir);
      const result = await runGitCli(
        env.topicDir,
        ["intent", "finish", INTENT_ID],
        TERMINAL_ENV,
        env.deps,
      );
      expect(probe.calls(), result.err).toEqual([]);
      expect(result.code).toBe(3);
      expect(result.err + result.out).toContain(path);
      expect(existsSync(resultFileOf(env.topicDir, tip))).toBe(false);
      expect(existsSync(join(env.topicDir, MERGE_REQUEST_PATH))).toBe(false);
      expect(headOf(env.topicDir)).toBe(tip);
    },
  );
  it("accepts genuinely clean committed content", async () => {
    const probe = makeSuiteProbe();
    const env = makeDeliveryEnv({
      configExtra: suiteConfigLines([probe.command("clean")]),
    });
    completeTopic(env);
    const tip = headOf(env.topicDir);
    const result = await runGitCli(
      env.topicDir,
      ["intent", "finish", INTENT_ID],
      TERMINAL_ENV,
      env.deps,
    );
    expect(result.code, result.err).toBe(0);
    expect(probe.calls().map((call) => call.head)).toEqual([tip]);
    expect(existsSync(resultFileOf(env.topicDir, tip))).toBe(true);
  });
});
