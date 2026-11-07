import { existsSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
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
const token = fc.integer({ min: 1, max: 999999 });
function fixture(trusted: string[]) {
  const probe = makeSuiteProbe();
  const env = makeDeliveryEnv({
    configExtra: [
      ...suiteConfigLines([probe.command("boundary-check")]),
      `  trusted_ignored_paths: ${JSON.stringify(trusted)}`,
    ],
  });
  completeTopic(env);
  return { env, probe };
}
const finish = (env: ReturnType<typeof makeDeliveryEnv>) =>
  runGitCli(
    env.topicDir,
    ["intent", "finish", INTENT_ID],
    TERMINAL_ENV,
    env.deps,
  );

describe("finish literal boundary properties", () => {
  it("refuses leading whitespace alias before suite execution", async () => {
    const { env, probe } = fixture(["cache/input.json"]);
    writeAndCommit(env.topicDir, { ".gitignore": "*cache/\n" });
    writeFiles(env.topicDir, {
      "cache/input.json": "trusted\n",
      " cache/input.json": "untrusted\n",
    });
    const tip = headOf(env.topicDir);
    const run = await finish(env);
    expect(run.code, run.err).toBe(3);
    expect(probe.calls()).toEqual([]);
    expect(existsSync(resultFileOf(env.topicDir, tip))).toBe(false);
  });
  it("preserves generated NUL record pathname characters in public refusal", async () => {
    const checked = await fc.check(
      fc.asyncProperty(
        token,
        fc.constantFrom(" ", "  ", "\t"),
        fc.constantFrom(
          "plain",
          "quote'",
          'double"',
          "line\nbreak",
          "back\\slash",
        ),
        async (id, whitespace, suffix) => {
          const path = `${whitespace}cache/item-${String(id)}-${suffix}.json`;
          const { env, probe } = fixture(["cache/"]);
          writeAndCommit(env.topicDir, { ".gitignore": "*cache/\n" });
          writeFiles(env.topicDir, { [path]: "untrusted\n" });
          const tip = headOf(env.topicDir);
          const run = await runGitCli(
            env.topicDir,
            ["intent", "finish", INTENT_ID, "--json"],
            TERMINAL_ENV,
            env.deps,
          );
          expect(run.code, run.err).toBe(3);
          expect(JSON.parse(run.out) as unknown).toMatchObject({
            result: { files: [path] },
          });
          const displayedPath =
            whitespace === "\t" || suffix === "line\nbreak"
              ? JSON.stringify(path)
              : path;
          expect(run.err).toContain(displayedPath);
          expect(probe.calls()).toEqual([]);
          expect(existsSync(resultFileOf(env.topicDir, tip))).toBe(false);
        },
      ),
      { seed: 60171, numRuns: 15, endOnFailure: true },
    );
    if (
      checked.failed &&
      (!(checked.errorInstance instanceof Error) ||
        checked.errorInstance.name !== "AssertionError")
    )
      throw checked.errorInstance;
    expect(
      checked.failed,
      JSON.stringify({
        seed: checked.seed,
        counterexample: checked.counterexample,
        cause: String(checked.errorInstance),
      }),
    ).toBe(false);
  }, 120_000);
  it("refuses generated tracked content across trust and index states", async () => {
    const checked = await fc.check(
      fc.asyncProperty(
        token,
        fc.integer({ min: 1, max: 10000 }),
        fc.constantFrom("exact", "prefix", "collision", "absent"),
        fc.constantFrom(
          "tracked",
          "staged",
          "skip-worktree",
          "assume-unchanged",
        ),
        async (id, value, trust, index) => {
          const directory = `cache-${String(id)}`;
          const path = `${directory}/file-${String(value)}.txt`;
          const trusted =
            trust === "exact"
              ? [path]
              : trust === "prefix"
                ? [`${directory}/`]
                : trust === "collision"
                  ? [`${directory}-other/`]
                  : [];
          const { env, probe } = fixture(trusted);
          writeAndCommit(env.topicDir, { [path]: `before-${String(value)}\n` });
          writeAndCommit(env.topicDir, { ".gitignore": `${directory}/\n` });
          if (index === "skip-worktree" || index === "assume-unchanged")
            gitSync(env.topicDir, "update-index", `--${index}`, path);
          writeFiles(env.topicDir, { [path]: `after-${String(value)}\n` });
          if (index === "staged") gitSync(env.topicDir, "add", "-f", path);
          const tip = headOf(env.topicDir);
          const run = await finish(env);
          expect(run.code, run.err).toBe(3);
          expect(run.out + run.err).toContain(path);
          expect(probe.calls()).toEqual([]);
          expect(existsSync(resultFileOf(env.topicDir, tip))).toBe(false);
        },
      ),
      { seed: 60173, numRuns: 24, endOnFailure: true },
    );
    if (
      checked.failed &&
      (!(checked.errorInstance instanceof Error) ||
        checked.errorInstance.name !== "AssertionError")
    )
      throw checked.errorInstance;
    expect(
      checked.failed,
      JSON.stringify({
        seed: checked.seed,
        counterexample: checked.counterexample,
        cause: String(checked.errorInstance),
      }),
    ).toBe(false);
  }, 120_000);
});
