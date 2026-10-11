// EN: Tests of the hardening bolt for `aidlc-git config init` (deferred-findings-git-cli EC-4, EC-7): the warning when
// EN: a custom `--commit-type` list lacks `merge`, and the exclusive creation of the file.
// RU: Тесты bolt hardening для `aidlc-git config init` (deferred-findings-git-cli EC-4, EC-7): предупреждение, когда в
// RU: пользовательском списке `--commit-type` нет `merge`, и эксклюзивное создание файла.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeRepo } from "../../shared/test-helpers.js";
import { parseSingleJson, runGitCli, type CliRun } from "../test-helpers.js";

afterEach(cleanupTempDirs);

function runInit(repo: string, args: readonly string[]): Promise<CliRun> {
  return runGitCli(repo, ["config", "init", ...args]);
}

function warningsOf(run: CliRun): unknown {
  return (parseSingleJson(run.out)["result"] as Record<string, unknown>)[
    "warnings"
  ];
}

describe("config init warns when merge is missing from the commit types", () => {
  it("deferred-findings-git-cli#EC-4 a list without merge is written as given and reported on stderr naming merge and the exemption of generated titles", async () => {
    const repo = makeRepo();
    const run = await runInit(repo, [
      "--commit-type",
      "feat",
      "--commit-type",
      "fix",
    ]);
    expect(run.code, run.err).toBe(0);
    const written = parseYaml(
      readFileSync(join(repo, "memory-bank/git.yaml"), "utf8"),
    ) as { commit: { types: string[] } };
    expect(written.commit.types).toEqual(["feat", "fix"]);
    expect(run.err).toContain("merge");
    expect(run.err).toMatch(/exempt/i);
  });

  it("deferred-findings-git-cli#EC-4 the json result lists the warning in warnings", async () => {
    const repo = makeRepo();
    const run = await runInit(repo, [
      "--commit-type",
      "feat",
      "--commit-type",
      "fix",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const warnings = warningsOf(run) as string[];
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("merge");
    expect(warnings[0]).toMatch(/exempt/i);
  });

  it("deferred-findings-git-cli#EC-4 a list with merge gives an empty warnings array and no warning line", async () => {
    const repo = makeRepo();
    const run = await runInit(repo, [
      "--commit-type",
      "feat",
      "--commit-type",
      "merge",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(warningsOf(run)).toEqual([]);
    expect(run.err).not.toMatch(/exempt/i);
  });

  it("deferred-findings-git-cli#EC-4 without --commit-type the warnings array is empty", async () => {
    const repo = makeRepo();
    const run = await runInit(repo, ["--json"]);
    expect(run.code, run.err).toBe(0);
    expect(warningsOf(run)).toEqual([]);
  });
});

describe("the exclusive creation of the file", () => {
  it("deferred-findings-git-cli#EC-7 createExclusive is exported, refuses an existing path with exit 3 and keeps its content", async () => {
    const module = (await import("./config-init.js")) as {
      createExclusive?: (file: string, text: string) => Promise<void>;
    };
    const createExclusive = module.createExclusive;
    expect(createExclusive).toBeTypeOf("function");
    const repo = makeRepo();
    mkdirSync(join(repo, "memory-bank"));
    const file = join(repo, "memory-bank/git.yaml");
    writeFileSync(file, "concurrent\n");
    await expect(
      Promise.resolve().then(() => createExclusive?.(file, "new\n")),
    ).rejects.toMatchObject({ exitCode: 3 });
    expect(readFileSync(file, "utf8")).toBe("concurrent\n");
  });
});
