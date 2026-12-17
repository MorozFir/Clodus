// EN: Repro tests of the fix round for f-f66088d62c97 (tool-generated merge(<scope>) titles under a project commit.types
// EN: list without `merge`) and f-414842fc2ef0 (a relative `pr_tool` path with a separator).
// RU: Репро-тесты раунда исправлений для f-f66088d62c97 (заголовки merge(<scope>), создаваемые инструментом, при списке
// RU: commit.types проекта без `merge`) и f-414842fc2ef0 (относительный путь `pr_tool` с разделителем).
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  MERGE_REQUEST_PATH,
  TOPIC,
  addBranchWorktree,
  completeTopic,
  makeDeliveryEnv,
  mergeRequestText,
  refsOf,
  runGitCli,
  type DeliveryEnv,
} from "../test-helpers.js";
import { GENERATED } from "../test-helpers.js";

afterEach(cleanupTempDirs);

// EN: The commit section that `config init --commit-type feat --commit-type fix` writes: no `merge` type.
// RU: Секция commit, которую пишет `config init --commit-type feat --commit-type fix`: без типа `merge`.
const TYPES = ["commit:", "  types: [feat, fix]"];

function run(env: DeliveryEnv, cwd: string, argv: readonly string[]) {
  return runGitCli(cwd, argv, {}, env.deps);
}

describe("tool-generated MR/PR titles under a commit.types list without merge", () => {
  it("prepare-and-publish-pr EC-1 f-f66088d62c97 intent finish of a complete intent exits 0 and writes the file", async () => {
    const env = makeDeliveryEnv({ configExtra: TYPES });
    completeTopic(env);
    const result = await run(env, env.topicDir, [
      "intent",
      "finish",
      INTENT_ID,
    ]);
    expect(result.code, result.err).toBe(0);
    expect(existsSync(join(env.topicDir, MERGE_REQUEST_PATH))).toBe(true);
  });

  it("prepare-and-publish-pr EC-1 f-f66088d62c97 pr prepare exits 0 and writes the file", async () => {
    const env = makeDeliveryEnv({ configExtra: TYPES });
    completeTopic(env);
    const result = await run(env, env.topicDir, [
      "pr",
      "prepare",
      "--intent",
      INTENT_ID,
    ]);
    expect(result.code, result.err).toBe(0);
    expect(existsSync(join(env.topicDir, MERGE_REQUEST_PATH))).toBe(true);
  });

  it("release-and-hotfix-flow EC-4 f-f66088d62c97 release finish exits 0 and writes both files", async () => {
    const env = makeDeliveryEnv({ configExtra: TYPES });
    const dir = addBranchWorktree(env, "release/1.2.0", "origin/dev", {
      VERSION: "1.2.0\n",
    });
    const result = await run(env, env.repo, [
      "release",
      "finish",
      "--version",
      "1.2.0",
    ]);
    expect(result.code, result.err).toBe(0);
    expect(existsSync(join(dir, "memory-bank/releases/1.2.0/to-main.md"))).toBe(
      true,
    );
  });

  it("release-and-hotfix-flow EC-4 f-f66088d62c97 hotfix finish exits 0 and writes both files", async () => {
    const env = makeDeliveryEnv({ configExtra: TYPES });
    const dir = addBranchWorktree(env, "hotfix/login-fix", "origin/main", {
      "fix.txt": "f\n",
    });
    const result = await run(env, env.repo, [
      "hotfix",
      "finish",
      "--version",
      "1.2.1",
      "--name",
      "login-fix",
    ]);
    expect(result.code, result.err).toBe(0);
    expect(
      existsSync(join(dir, "memory-bank/hotfixes/login-fix/to-dev.md")),
    ).toBe(true);
  });

  it("finish-intent-gate EC-8 f-f66088d62c97 a forbidden pattern in the summary is still refused under that configuration", async () => {
    const env = makeDeliveryEnv({ configExtra: TYPES });
    completeTopic(env);
    const result = await run(env, env.topicDir, [
      "pr",
      "prepare",
      "--intent",
      INTENT_ID,
      "--summary",
      GENERATED + " by a tool",
    ]);
    expect(result.code, result.err).toBe(3);
    expect(existsSync(join(env.topicDir, MERGE_REQUEST_PATH))).toBe(false);
    // EN: The real type refusal prints `"merge" is not in commit.types`; it must be absent, the pattern problem present.
    // RU: Настоящий отказ по типу печатает `"merge" is not in commit.types`; его быть не должно, а проблема шаблона есть.
    expect(result.err).not.toContain('"merge" is not in commit.types');
    expect(result.err).toContain("forbidden pattern");
  });
});

describe("publish refuses a pr_tool path that is relative", () => {
  function prepared(prTool: string): DeliveryEnv {
    const env = makeDeliveryEnv({ prTool });
    completeTopic(env);
    writeFileSync(
      join(env.topicDir, MERGE_REQUEST_PATH),
      mergeRequestText({
        source: TOPIC,
        target: "dev",
        title: `merge(${INTENT_ID}): merge ${TOPIC} into dev`,
        body: "## Summary\n\nText.\n",
      }),
    );
    return env;
  }

  it.each([
    { label: "a path with a directory", tool: "tools/gh" },
    { label: "a dot-slash path", tool: "./gh" },
  ])(
    "prepare-and-publish-pr EC-5 f-414842fc2ef0 $label exits 3 naming pr_tool in the dry run",
    async ({ tool }) => {
      const env = prepared(tool);
      const before = refsOf(env.bare);
      const result = await run(env, env.topicDir, [
        "publish",
        "--intent",
        INTENT_ID,
      ]);
      expect(result.code, result.err).toBe(3);
      expect(result.err).toContain("pr_tool");
      expect(refsOf(env.bare)).toBe(before);
    },
  );

  it.each([
    { label: "a path with a directory", tool: "tools/gh" },
    { label: "a dot-slash path", tool: "./gh" },
  ])(
    "prepare-and-publish-pr EC-5 f-414842fc2ef0 $label exits 3 naming pr_tool with --confirm and nothing is pushed or run",
    async ({ tool }) => {
      const env = prepared(tool);
      const marker = join(env.topicDir, "ran.txt");
      writeFileSync(join(env.topicDir, "gh"), `#!/bin/sh\ntouch ${marker}\n`, {
        mode: 0o755,
      });
      gitSync(env.topicDir, "add", "-A");
      gitSync(env.topicDir, "commit", "-q", "-m", "add a tool");
      const before = refsOf(env.bare);
      const result = await run(env, env.topicDir, [
        "publish",
        "--intent",
        INTENT_ID,
        "--confirm",
      ]);
      expect(result.code, result.err).toBe(3);
      expect(result.err).toContain("pr_tool");
      expect(refsOf(env.bare)).toBe(before);
      expect(existsSync(marker)).toBe(false);
    },
  );
});
