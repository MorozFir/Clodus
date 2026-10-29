// EN: Tests of story configurable-target-branch (AC-8): `aidlc-git config init` writes `target_branch` and no
// EN: `base_branch`. Temporary repositories; the written file is read back by `loadGitConfig`.
// RU: Тесты истории configurable-target-branch (AC-8): `aidlc-git config init` записывает `target_branch` и не
// RU: записывает `base_branch`. Временные репозитории; записанный файл перечитывается через `loadGitConfig`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeRepo } from "../../shared/test-helpers.js";
import { loadGitConfig } from "../config/config.js";
import { runGitCli } from "../test-helpers.js";

afterEach(cleanupTempDirs);

describe("config init and the target branch", () => {
  it("configurable-target-branch#AC-8 a new git.yaml holds target_branch dev and no base_branch", async () => {
    const repo = makeRepo();
    const run = await runGitCli(repo, ["config", "init"]);
    expect(run.code, run.err).toBe(0);
    const text = readFileSync(join(repo, "memory-bank/git.yaml"), "utf8");
    const file = parseYaml(text) as Record<string, unknown>;
    expect(file["target_branch"]).toBe("dev");
    expect(Object.keys(file)).not.toContain("base_branch");
    expect(text).not.toMatch(/^base_branch:/m);
    const config = (await loadGitConfig(repo)) as unknown as Record<
      string,
      unknown
    >;
    expect(config["target_branch"]).toBe("dev");
  });
});
