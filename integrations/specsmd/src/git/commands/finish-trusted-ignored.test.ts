import { existsSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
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
  makeRealTempDir,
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

function fixture(paths?: readonly string[]) {
  const probe = makeSuiteProbe();
  const env = makeDeliveryEnv({
    configExtra: [
      ...suiteConfigLines([probe.command("trusted-input-check")]),
      ...(paths === undefined
        ? []
        : [`  trusted_ignored_paths: ${JSON.stringify(paths)}`]),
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

describe("finish explicit trusted ignored inputs", () => {
  it("permits committed dependency output and local file declarations", async () => {
    const { env, probe } = fixture([
      "node_modules/",
      "dist/",
      ".local/settings.json",
    ]);
    writeAndCommit(env.topicDir, {
      ".gitignore": "node_modules/\ndist/\n.local/\n",
    });
    writeFiles(env.topicDir, {
      "node_modules/dependency/index.js": "module.exports = 1;\n",
      "dist/output.js": "export const built = 1;\n",
      ".local/settings.json": "{}\n",
    });
    const tip = headOf(env.topicDir);
    const run = await finish(env);
    expect(run.code, run.err).toBe(0);
    expect(probe.calls().map((call) => call.head)).toEqual([tip]);
    expect(
      JSON.parse(readFileSync(resultFileOf(env.topicDir, tip), "utf8")),
    ).toMatchObject({ commit: tip, status: "passed" });
    expect(existsSync(join(env.topicDir, MERGE_REQUEST_PATH))).toBe(true);
  });
  it.each(["absent", "empty", "unknown"])(
    "refuses ignored content with %s trust",
    async (state) => {
      const { env, probe } = fixture(
        state === "absent" ? undefined : state === "empty" ? [] : ["known/"],
      );
      writeAndCommit(env.topicDir, { ".gitignore": "unknown/\n" });
      writeFiles(env.topicDir, { "unknown/input.json": "{}\n" });
      const tip = headOf(env.topicDir);
      const run = await finish(env);
      expect(run.code, run.err).toBe(3);
      expect(run.err + run.out).toContain("unknown/input.json");
      expect(probe.calls()).toEqual([]);
      expect(existsSync(resultFileOf(env.topicDir, tip))).toBe(false);
    },
  );
  it.each([
    {
      name: "exact file",
      trusted: "cache/settings.json",
      path: "cache/settings.json",
      allowed: true,
    },
    {
      name: "file descendant",
      trusted: "cache/settings.json",
      path: "cache/settings.json/child",
      allowed: false,
    },
    {
      name: "file suffix",
      trusted: "cache/settings.json",
      path: "cache/settings.json.extra",
      allowed: false,
    },
    {
      name: "directory child",
      trusted: "cache/",
      path: "cache/deep/input",
      allowed: true,
    },
    {
      name: "directory collision",
      trusted: "cache/",
      path: "cache-other/input",
      allowed: false,
    },
  ])(
    "matches complete literal segments for $name",
    async ({ trusted, path, allowed }) => {
      const { env, probe } = fixture([trusted]);
      writeAndCommit(env.topicDir, { ".gitignore": "cache/\ncache-other/\n" });
      writeFiles(env.topicDir, { [path]: "local input\n" });
      const run = await finish(env);
      expect(run.code, run.err).toBe(allowed ? 0 : 3);
      expect(probe.calls()).toHaveLength(allowed ? 1 : 0);
      if (!allowed) expect(run.err + run.out).toContain(path);
    },
  );
  it("refuses trust escaping through a directory symlink", async () => {
    const { env, probe } = fixture(["cache/"]);
    writeAndCommit(env.topicDir, { ".gitignore": "cache\n" });
    const outside = makeRealTempDir("trusted-input-outside-");
    writeFileSync(join(outside, "input.json"), "{}\n");
    symlinkSync(outside, join(env.topicDir, "cache"), "dir");
    const run = await finish(env);
    expect(run.code, run.err).toBe(3);
    expect(run.err + run.out).toContain("cache");
    expect(probe.calls()).toEqual([]);
  });
  it("refuses an exact ignored file symlink escaping the repository", async () => {
    const { env, probe } = fixture(["local-settings.json"]);
    writeAndCommit(env.topicDir, { ".gitignore": "local-settings.json\n" });
    const outside = makeRealTempDir("trusted-file-outside-");
    writeFileSync(join(outside, "settings.json"), "{}\n");
    symlinkSync(
      join(outside, "settings.json"),
      join(env.topicDir, "local-settings.json"),
    );
    const run = await finish(env);
    expect(run.code, run.err).toBe(3);
    expect(probe.calls()).toEqual([]);
  });
  it.each(["visible", "skip-worktree", "assume-unchanged"])(
    "cannot broaden committed trust through a %s policy edit",
    async (visibility) => {
      const { env, probe } = fixture(["known/"]);
      writeAndCommit(env.topicDir, { ".gitignore": "unknown/\n" });
      const config = join(env.topicDir, "memory-bank/git.yaml");
      if (visibility !== "visible")
        gitSync(
          env.topicDir,
          "update-index",
          `--${visibility}`,
          "memory-bank/git.yaml",
        );
      writeFileSync(
        config,
        readFileSync(config, "utf8").replace(
          '["known/"]',
          '["known/","unknown/"]',
        ),
      );
      writeFiles(env.topicDir, { "unknown/input.json": "{}\n" });
      const run = await finish(env);
      expect(run.code, run.err).toBe(3);
      expect(probe.calls()).toEqual([]);
      expect(run.err + run.out).toMatch(
        /memory-bank\/git.yaml|unknown\/input.json/,
      );
    },
  );
  it("never exempts ordinary untracked content under a trusted prefix", async () => {
    const { env, probe } = fixture(["cache/"]);
    writeFiles(env.topicDir, { "cache/untracked.txt": "untracked input\n" });
    const run = await finish(env);
    expect(run.code, run.err).toBe(3);
    expect(run.err + run.out).toContain("cache/untracked.txt");
    expect(probe.calls()).toEqual([]);
  });
  it.each(["tracked", "staged", "skip-worktree", "assume-unchanged"])(
    "never exempts %s content under trusted prefix",
    async (kind) => {
      const { env, probe } = fixture(["cache/"]);
      writeAndCommit(env.topicDir, {
        "cache/tracked.ts": "export const value = 1;\n",
      });
      writeAndCommit(env.topicDir, { ".gitignore": "cache/\n" });
      const path = "cache/tracked.ts";
      if (kind === "skip-worktree" || kind === "assume-unchanged")
        gitSync(env.topicDir, "update-index", `--${kind}`, path);
      writeFiles(env.topicDir, { [path]: "export const value = 2;\n" });
      if (kind === "staged") gitSync(env.topicDir, "add", "-f", path);
      const run = await finish(env);
      expect(run.code, run.err).toBe(3);
      expect(run.err + run.out).toContain(path);
      expect(probe.calls()).toEqual([]);
    },
  );
});
