// EN: Story check-config-protected (AC-3, AC-2): `aidlc-git integrate` refuses a bolt branch that changes check
// EN: configuration outside the `owned_paths` recorded in the topic worktree.
// RU: История check-config-protected (AC-3, AC-2): `aidlc-git integrate` отклоняет ветку болта, меняющую конфигурацию
// RU: проверок вне `owned_paths`, записанных в рабочем дереве topic.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  BOLT_PATH,
  INTENT_ID,
  boltMd,
  commitAll,
  headOf,
  makeWorkEnv,
  runGitCli,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

function integrate(env: WorkEnv): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID],
    {},
    env.deps,
  );
}

async function expectRefused(env: WorkEnv, path: string): Promise<CliRun> {
  const tip = headOf(env.topicDir);
  const run = await integrate(env);
  expect(run.code, run.err).toBe(3);
  expect(run.out + run.err).toContain(path);
  expect(headOf(env.topicDir)).toBe(tip);
  expect(existsSync(env.workDir)).toBe(true);
  return run;
}

describe("integrate and check configuration", () => {
  it.each([
    ["adds", "web/tsconfig.json"],
    ["modifies", ".golangci.yml"],
    ["deletes", "eslint.config.js"],
  ])(
    "AC-3 refuses a bolt branch that %s %s outside owned_paths",
    async (change, path) => {
      const files: Record<string, string> = {};
      if (change !== "adds") {
        files[path] = "base\n";
      }
      const env = makeWorkEnv({ files });
      if (change === "deletes") {
        rmSync(join(env.workDir, path));
      } else {
        writeFiles(env.workDir, { [path]: "changed\n" });
      }
      commitAll(env.workDir, "configuration change");
      await expectRefused(env, path);
    },
  );

  it("AC-3 does not accept owned_paths widened on the bolt branch", async () => {
    const env = makeWorkEnv();
    const record = join(env.workDir, BOLT_PATH);
    writeFileSync(
      record,
      readFileSync(record, "utf8").replace(
        "owned_paths:\n",
        'owned_paths:\n  - "tsconfig.json"\n',
      ),
    );
    writeFiles(env.workDir, { "tsconfig.json": "{}\n" });
    commitAll(env.workDir, "widen and change");
    await expectRefused(env, "tsconfig.json");
  });

  it("AC-2 AC-3 refuses only the uncovered file and merges once the rest is owned", async () => {
    const env = makeWorkEnv({
      files: {
        [BOLT_PATH]: boltMd(undefined, {
          ownedPaths: ["integrations/x/src/**", "tsconfig*.json"],
        }),
      },
    });
    writeFiles(env.workDir, {
      "tsconfig.json": "{}\n",
      ".golangci.yml": "run: {}\n",
    });
    commitAll(env.workDir, "configuration change");
    const refused = await expectRefused(env, ".golangci.yml");
    expect(refused.out + refused.err).not.toContain("tsconfig.json");

    gitSync(env.workDir, "rm", "-q", ".golangci.yml");
    commitAll(env.workDir, "drop the unowned change");
    const merged = await integrate(env);
    expect(merged.code, merged.err).toBe(0);
    expect(readFileSync(join(env.topicDir, "tsconfig.json"), "utf8")).toBe(
      "{}\n",
    );
  });
});
