// EN: Tests of story init-git-config (AC-1..AC-4, EC-1..EC-3): `aidlc-git config init` on temporary repositories; the
// EN: written file is read back by `loadGitConfig`.
// RU: Тесты истории init-git-config (AC-1..AC-4, EC-1..EC-3): `aidlc-git config init` во временных репозиториях;
// RU: записанный файл перечитывается через `loadGitConfig`.
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { parse as parseYaml } from "yaml";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  makeTempDir,
} from "../../shared/test-helpers.js";
import { DEFAULT_GIT_CONFIG, loadGitConfig } from "../config/config.js";
import {
  assertProperty,
  parseSingleJson,
  porcelain,
  runGitCli,
  type CliRun,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const CONFIG = "memory-bank/git.yaml";

function runInit(
  repo: string,
  args: readonly string[] = [],
  env: NodeJS.ProcessEnv = {},
): Promise<CliRun> {
  return runGitCli(repo, ["config", "init", ...args], env);
}

function written(repo: string): Record<string, unknown> {
  return parseYaml(readFileSync(join(repo, CONFIG), "utf8")) as Record<
    string,
    unknown
  >;
}

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

describe("config init without options", () => {
  it("init-git-config AC-1 writes memory-bank/git.yaml with every default, including the commit section", async () => {
    const repo = makeRepo();
    const run = await runInit(repo);
    expect(run.code, run.err).toBe(0);
    // EN: `bolt_branches` may be written with its default; `base_branch` is replaced by `target_branch`.
    // RU: `bolt_branches` может быть записан со значением по умолчанию; `base_branch` заменен на `target_branch`.
    const { bolt_branches: boltBranches, ...file } = written(repo);
    expect([undefined, "when-isolated"]).toContain(boltBranches);
    expect(file).toEqual({
      schema: "aidlc-git/v1",
      target_branch: "dev",
      protected_branches: DEFAULT_GIT_CONFIG.protected_branches,
      remote: DEFAULT_GIT_CONFIG.remote,
      worktree_provider: DEFAULT_GIT_CONFIG.worktree_provider,
      worktree_root: null,
      bolt_integration: DEFAULT_GIT_CONFIG.bolt_integration,
      merge_strategy: DEFAULT_GIT_CONFIG.merge_strategy,
      pr_tool: DEFAULT_GIT_CONFIG.pr_tool,
      name_max_length: DEFAULT_GIT_CONFIG.name_max_length,
      commit: DEFAULT_GIT_CONFIG.commit,
    });
  });

  it("init-git-config AC-1 the file loads through loadGitConfig to the defaults", async () => {
    const repo = makeRepo();
    const run = await runInit(repo);
    expect(run.code, run.err).toBe(0);
    expect(await loadGitConfig(repo)).toEqual({
      ...DEFAULT_GIT_CONFIG,
      worktree_root: dirname(repo),
    });
  });

  it("init-git-config AC-1 the file starts with a bilingual header comment, English line first", async () => {
    const repo = makeRepo();
    const run = await runInit(repo);
    expect(run.code, run.err).toBe(0);
    const lines = readFileSync(join(repo, CONFIG), "utf8").split("\n");
    expect(lines[0]).toMatch(/^# EN: \S/);
    expect(lines[1]).toMatch(/^# RU: \S/);
  });

  it("init-git-config EC-1 every EN comment line is followed by its RU line and the commit section has its own pair", async () => {
    const repo = makeRepo();
    const run = await runInit(repo);
    expect(run.code, run.err).toBe(0);
    const lines = readFileSync(join(repo, CONFIG), "utf8").split("\n");
    const english = lines.flatMap((line, index) =>
      line.startsWith("# EN:") ? [index] : [],
    );
    expect(english.length).toBeGreaterThanOrEqual(2);
    for (const index of english) {
      expect(lines[index + 1]).toMatch(/^# RU: \S/);
    }
    const commit = lines.indexOf("commit:");
    expect(commit).toBeGreaterThan(1);
    expect(lines[commit - 2]).toMatch(/^# EN: \S/);
    expect(lines[commit - 1]).toMatch(/^# RU: \S/);
  });

  it("init-git-config EC-3 --json reports the file and the effective configuration", async () => {
    const repo = makeRepo();
    const run = await runInit(repo, ["--json"]);
    expect(run.code, run.err).toBe(0);
    expect(parseSingleJson(run.out)).toMatchObject({
      command: "config init",
      ok: true,
      exit_code: 0,
    });
    const result = resultOf(run);
    expect(result["file"]).toBe(join(repo, CONFIG));
    expect(result["config"]).toEqual(await loadGitConfig(repo));
  });

  it("init-git-config EC-2 the missing memory-bank directory is created and no temporary file is left", async () => {
    const repo = makeRepo();
    expect(existsSync(join(repo, "memory-bank"))).toBe(false);
    const run = await runInit(repo);
    expect(run.code, run.err).toBe(0);
    expect(readdirSync(join(repo, "memory-bank"))).toEqual(["git.yaml"]);
  });

  it("init-git-config EC-2 an existing memory-bank directory with other files is kept", async () => {
    const repo = makeRepo({ "memory-bank/other.md": "keep\n" });
    const run = await runInit(repo);
    expect(run.code, run.err).toBe(0);
    expect(readdirSync(join(repo, "memory-bank")).sort()).toEqual([
      "git.yaml",
      "other.md",
    ]);
    expect(readFileSync(join(repo, "memory-bank/other.md"), "utf8")).toBe(
      "keep\n",
    );
  });

  it("init-git-config EC-3 run from a subdirectory the file is written at the root of the repository", async () => {
    const repo = makeRepo({ "sub/dir/file.txt": "x\n" });
    const run = await runGitCli(join(repo, "sub", "dir"), ["config", "init"]);
    expect(run.code, run.err).toBe(0);
    expect(existsSync(join(repo, CONFIG))).toBe(true);
    expect(existsSync(join(repo, "sub", "dir", "memory-bank"))).toBe(false);
  });

  it("init-git-config EC-3 outside a git repository the command exits 3 and writes nothing", async () => {
    const cwd = makeTempDir("aidlc-nogit-");
    const run = await runInit(cwd, [], {
      GIT_CEILING_DIRECTORIES: dirname(cwd),
    });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/git repository/i);
    expect(existsSync(join(cwd, "memory-bank"))).toBe(false);
  });
});

describe("config init with options", () => {
  it("init-git-config AC-2 the written values equal the options and the file passes loadGitConfig", async () => {
    const repo = makeRepo();
    const run = await runInit(repo, [
      "--commit-type",
      "feat",
      "--commit-type",
      "fix",
      "--scope",
      "optional",
      "--body-required",
      "--forbidden-pattern",
      "TODO",
      "--forbidden-pattern",
      "FIXME-\\d+",
      "--language",
      "ru",
      "--style",
      "Short and dry.",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const expected = {
      convention: "conventional-commits",
      types: ["feat", "fix"],
      scope: "optional",
      body_required: true,
      forbidden_patterns: ["TODO", "FIXME-\\d+"],
      language: "ru",
      style: "Short and dry.",
    };
    expect(written(repo)["commit"]).toEqual(expected);
    const config = await loadGitConfig(repo);
    expect(config.commit).toEqual(expected);
    expect(resultOf(run)["config"]).toEqual(config);
  });

  it("init-git-config EC-1 an option replaces the whole default of its key: the lists are not merged with the defaults", async () => {
    const repo = makeRepo();
    const run = await runInit(repo, [
      "--commit-type",
      "feat",
      "--forbidden-pattern",
      "TODO",
    ]);
    expect(run.code, run.err).toBe(0);
    const commit = (await loadGitConfig(repo)).commit;
    expect(commit.types).toEqual(["feat"]);
    expect(commit.forbidden_patterns).toEqual(["TODO"]);
  });

  it("init-git-config EC-1 keys that are not given keep their defaults, and the keys outside commit are the defaults with worktree_root null", async () => {
    const repo = makeRepo();
    const run = await runInit(repo, ["--language", "any"]);
    expect(run.code, run.err).toBe(0);
    const file = written(repo);
    expect(file["worktree_root"]).toBeNull();
    expect(file["target_branch"]).toBe("dev");
    expect(file["protected_branches"]).toEqual(["main", "dev"]);
    expect(file["pr_tool"]).toBe("gh");
    const config = await loadGitConfig(repo);
    expect(config.commit).toEqual({
      ...DEFAULT_GIT_CONFIG.commit,
      language: "any",
    });
    expect(config.worktree_root).toBe(dirname(repo));
  });

  it("init-git-config AC-2 a multi-line style with YAML special characters is written and read back unchanged", async () => {
    const repo = makeRepo();
    const style =
      "First: line # not a comment\n- second 'line' \"quoted\"\nthird";
    const run = await runInit(repo, ["--style", style]);
    expect(run.code, run.err).toBe(0);
    expect((await loadGitConfig(repo)).commit.style).toBe(style);
  });

  it("init-git-config AC-2 property: for any valid combination of options the file loads to the values of the options", async () => {
    const type = fc.stringMatching(/^[a-z][a-z0-9-]{0,8}[a-z0-9]$/);
    const pattern = fc.constantFrom(
      "TODO",
      "FIXME-\\d+",
      "^wip:",
      "a|b",
      "(?:ab)+",
      "[Ss]ecret",
    );
    const style = fc
      .array(
        fc.stringMatching(
          /^[A-Za-z]([A-Za-z0-9 ,.:;'"#-]{0,28}[A-Za-z0-9.])?$/,
        ),
        {
          minLength: 1,
          maxLength: 3,
        },
      )
      .map((lines) => lines.join("\n"));
    await assertProperty(
      fc.asyncProperty(
        fc.uniqueArray(type, { minLength: 1, maxLength: 4 }),
        fc.constantFrom("required", "optional"),
        fc.boolean(),
        fc.uniqueArray(pattern, { minLength: 1, maxLength: 3 }),
        fc.constantFrom("en", "ru", "any"),
        style,
        async (types, scope, bodyRequired, patterns, language, text) => {
          const repo = makeRepo();
          const run = await runInit(repo, [
            ...types.flatMap((item) => ["--commit-type", item]),
            "--scope",
            scope,
            ...(bodyRequired ? ["--body-required"] : []),
            ...patterns.flatMap((item) => ["--forbidden-pattern", item]),
            "--language",
            language,
            "--style",
            text,
          ]);
          expect(run.code, run.err).toBe(0);
          expect((await loadGitConfig(repo)).commit).toEqual({
            convention: "conventional-commits",
            types,
            scope,
            body_required: bodyRequired,
            forbidden_patterns: patterns,
            language,
            style: text,
          });
        },
      ),
      { numRuns: 15 },
    );
  });
});

describe("config init refusals", () => {
  it.each([
    {
      label: "an unknown scope",
      args: ["--scope", "sometimes"],
      option: "--scope",
      value: "sometimes",
    },
    {
      label: "an unknown language",
      args: ["--language", "fr"],
      option: "--language",
      value: "fr",
    },
    {
      label: "a regular expression that does not compile",
      args: ["--forbidden-pattern", "("],
      option: "--forbidden-pattern",
      value: "(",
    },
    {
      label: "a second regular expression that does not compile",
      args: ["--forbidden-pattern", "TODO", "--forbidden-pattern", "[a-"],
      option: "--forbidden-pattern",
      value: "[a-",
    },
    {
      label: "a commit type with a digit first",
      args: ["--commit-type", "1bad"],
      option: "--commit-type",
      value: "1bad",
    },
    {
      label: "a commit type with a space",
      args: ["--commit-type", "two words"],
      option: "--commit-type",
      value: "two words",
    },
    {
      label: "an empty commit type",
      args: ["--commit-type="],
      option: "--commit-type",
      value: "",
    },
    {
      label: "an empty forbidden pattern",
      args: ["--forbidden-pattern="],
      option: "--forbidden-pattern",
      value: "",
    },
    {
      label: "an empty style",
      args: ["--style="],
      option: "--style",
      value: "",
    },
  ])(
    "init-git-config AC-3 $label exits 2 naming the option and writes nothing",
    async ({ args, option, value }) => {
      const repo = makeRepo();
      const run = await runInit(repo, args);
      expect(run.code, run.err).toBe(2);
      expect(run.err).toContain(option);
      expect(run.err).toContain(value);
      expect(existsSync(join(repo, "memory-bank"))).toBe(false);
      expect(porcelain(repo)).toBe("");
    },
  );

  it("init-git-config AC-4 an existing memory-bank/git.yaml exits 3 and stays unchanged", async () => {
    const repo = makeRepo();
    mkdirSync(join(repo, "memory-bank"));
    const file = join(repo, CONFIG);
    writeFileSync(file, "schema: aidlc-git/v1\nbase_branch: develop\n");
    const run = await runInit(repo, ["--commit-type", "feat"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(CONFIG);
    expect(readFileSync(file, "utf8")).toBe(
      "schema: aidlc-git/v1\nbase_branch: develop\n",
    );
    expect(readdirSync(join(repo, "memory-bank"))).toEqual(["git.yaml"]);
  });

  it("init-git-config AC-4 a file that loadGitConfig would refuse is not replaced either", async () => {
    const repo = makeRepo();
    mkdirSync(join(repo, "memory-bank"));
    const file = join(repo, CONFIG);
    writeFileSync(file, "this: is: not: valid: yaml: [\n");
    const run = await runInit(repo);
    expect(run.code, run.err).toBe(3);
    expect(readFileSync(file, "utf8")).toBe("this: is: not: valid: yaml: [\n");
  });

  it("init-git-config AC-4 the refusal is reported under problems with --json", async () => {
    const repo = makeRepo({ [CONFIG]: "schema: aidlc-git/v1\n" });
    const run = await runInit(repo, ["--json"]);
    expect(run.code, run.err).toBe(3);
    const json = parseSingleJson(run.out);
    expect(json).toMatchObject({ ok: false, exit_code: 3 });
    expect(JSON.stringify(json["problems"])).toContain(CONFIG);
  });

  it("init-git-config EC-2 a dangling symbolic link at the path is never replaced: exit 3 and the link stays", async () => {
    const repo = makeRepo();
    mkdirSync(join(repo, "memory-bank"));
    const file = join(repo, CONFIG);
    symlinkSync("missing-target.yaml", file);
    const run = await runInit(repo);
    expect(run.code, run.err).toBe(3);
    expect(lstatSync(file).isSymbolicLink()).toBe(true);
    expect(existsSync(join(repo, "memory-bank", "missing-target.yaml"))).toBe(
      false,
    );
  });
});
