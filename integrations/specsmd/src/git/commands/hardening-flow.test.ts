// EN: Tests of the hardening bolt for `release finish` and `hotfix finish` (deferred-findings-git-cli EC-10, EC-11):
// EN: a single `main` target when the base branch is `main`, and the report of the tag rollback after a failed file write.
// RU: Тесты bolt hardening для `release finish` и `hotfix finish` (deferred-findings-git-cli EC-10, EC-11): единственная
// RU: цель `main`, когда базовая ветка - `main`, и отчет об откате тега после сбоя записи файла.
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  addBranchWorktree,
  installHook,
  makeDeliveryEnv,
  makeFakePrTool,
  parseSingleJson,
  runGitCli,
  tagInfo,
  type CliRun,
  type DeliveryEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

function run(env: DeliveryEnv, argv: readonly string[]): Promise<CliRun> {
  return runGitCli(env.repo, argv, {}, env.deps);
}

function resultOf(result: CliRun): Record<string, unknown> {
  return parseSingleJson(result.out)["result"] as Record<string, unknown>;
}

describe("base_branch main gives one target", () => {
  it("deferred-findings-git-cli#EC-10 release finish writes only to-main.md and reports one MR/PR", async () => {
    const env = makeDeliveryEnv({ configExtra: ["base_branch: main"] });
    const dir = addBranchWorktree(env, "release/1.2.0", "origin/main", {
      VERSION: "1.2.0\n",
    });
    const result = await run(env, [
      "release",
      "finish",
      "--version",
      "1.2.0",
      "--json",
    ]);
    expect(result.code, result.err).toBe(0);
    expect(existsSync(join(dir, "memory-bank/releases/1.2.0/to-main.md"))).toBe(
      true,
    );
    expect(existsSync(join(dir, "memory-bank/releases/1.2.0/to-dev.md"))).toBe(
      false,
    );
    expect(resultOf(result)["merge_requests"]).toHaveLength(1);
    expect(resultOf(result)["files"]).toHaveLength(1);
  });

  it("deferred-findings-git-cli#EC-10 hotfix finish writes only to-main.md and reports one MR/PR", async () => {
    const env = makeDeliveryEnv({ configExtra: ["base_branch: main"] });
    const dir = addBranchWorktree(env, "hotfix/login-fix", "origin/main", {
      "fix.txt": "f\n",
    });
    const result = await run(env, [
      "hotfix",
      "finish",
      "--version",
      "1.2.1",
      "--name",
      "login-fix",
      "--json",
    ]);
    expect(result.code, result.err).toBe(0);
    expect(
      existsSync(join(dir, "memory-bank/hotfixes/login-fix/to-main.md")),
    ).toBe(true);
    expect(
      existsSync(join(dir, "memory-bank/hotfixes/login-fix/to-dev.md")),
    ).toBe(false);
    expect(resultOf(result)["merge_requests"]).toHaveLength(1);
  });

  it("deferred-findings-git-cli#EC-10 publish of such a release runs one pr_tool call", async () => {
    const tool = makeFakePrTool();
    const env = makeDeliveryEnv({
      configExtra: ["base_branch: main"],
      prTool: tool.path,
    });
    addBranchWorktree(env, "release/1.2.0", "origin/main", {
      VERSION: "1.2.0\n",
    });
    const finished = await run(env, [
      "release",
      "finish",
      "--version",
      "1.2.0",
    ]);
    expect(finished.code, finished.err).toBe(0);
    const published = await run(env, [
      "publish",
      "--release",
      "1.2.0",
      "--confirm",
    ]);
    expect(published.code, published.err).toBe(0);
    expect(tool.calls()).toHaveLength(1);
    expect(tool.calls()[0]?.argv.slice(0, 4)).toEqual([
      "pr",
      "create",
      "--base",
      "main",
    ]);
  });
});

// EN: A hook that refuses the deletion of a tag and lets every other reference update pass.
// RU: Хук, отклоняющий удаление тега и пропускающий любые другие обновления ссылок.
const REFUSE_TAG_DELETION = [
  'if [ "$1" != prepared ]; then cat >/dev/null; exit 0; fi',
  "while read old new ref; do",
  '  case "$ref" in',
  "    refs/tags/*)",
  '      case "$new" in',
  '        0000000*) echo "tag deletion refused by the hook" >&2; exit 1;;',
  "      esac;;",
  "  esac",
  "done",
].join("\n");

describe("the tag rollback after a failed MR/PR file write", () => {
  // EN: The second file cannot be written because its path is an existing directory.
  // RU: Второй файл нельзя записать, потому что его путь - существующий каталог.
  function blockSecondFile(dir: string): void {
    mkdirSync(join(dir, "memory-bank/releases/1.2.0/to-dev.md"), {
      recursive: true,
    });
  }

  it("deferred-findings-git-cli#EC-11 a tag that could not be deleted is reported as present, the write error stays in the message and the exit code is not 0", async () => {
    const env = makeDeliveryEnv();
    const dir = addBranchWorktree(env, "release/1.2.0", "origin/dev", {
      VERSION: "1.2.0\n",
    });
    blockSecondFile(dir);
    installHook(env.repo, "reference-transaction", REFUSE_TAG_DELETION);
    const result = await run(env, ["release", "finish", "--version", "1.2.0"]);
    expect(result.code).not.toBe(0);
    expect(tagInfo(env.repo, "v1.2.0")).toBeDefined();
    expect(result.err).toContain("to-dev.md");
    expect(result.err).not.toContain("was deleted again");
    expect(result.err).toMatch(/still present|was not deleted|not removed/i);
  });

  it("deferred-findings-git-cli#EC-11 a deleted tag is reported as removed", async () => {
    const env = makeDeliveryEnv();
    const dir = addBranchWorktree(env, "release/1.2.0", "origin/dev", {
      VERSION: "1.2.0\n",
    });
    blockSecondFile(dir);
    const result = await run(env, ["release", "finish", "--version", "1.2.0"]);
    expect(result.code).not.toBe(0);
    expect(tagInfo(env.repo, "v1.2.0")).toBeUndefined();
    expect(result.err).toContain("to-dev.md");
    expect(result.err).toContain("v1.2.0");
    expect(gitSync(env.repo, "tag", "--list", "v1.2.0")).toBe("");
  });
});
