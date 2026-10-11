// EN: Tests of story cli-entrypoint-and-exit-codes (AC-1..AC-3, EC-1); the command runs in process.
// RU: Тесты истории cli-entrypoint-and-exit-codes (AC-1..AC-3, EC-1); команда выполняется в процессе.
import { dirname } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../shared/test-helpers.js";
import {
  makeRepoWithRemote,
  parseSingleJson,
  requirementsFor,
  runGitCli,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const LEGACY_FILES = {
  "memory-bank/intents/verification-agents/requirements.md": requirementsFor(
    "verification-agents",
  ),
};

// EN: A directory outside any git repository; the ceiling stops git from searching parent directories.
// RU: Каталог вне любого git-репозитория; ограничитель не дает git искать в родительских каталогах.
function outsideRepo(): { cwd: string; env: NodeJS.ProcessEnv } {
  const cwd = makeTempDir("aidlc-nogit-");
  return { cwd, env: { GIT_CEILING_DIRECTORIES: dirname(cwd) } };
}

describe("aidlc-git", () => {
  it("cli-entrypoint-and-exit-codes AC-1 --help exits 0 and prints the command list", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, ["--help"]);
    expect(result.code).toBe(0);
    expect(result.out).toContain("Usage: aidlc-git");
    expect(result.out).toContain("Commands:");
    expect(result.out).toMatch(/^ {2}id\b/m);
  });

  it("cli-entrypoint-and-exit-codes AC-1 id --help lists the subcommands new and check", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, ["id", "--help"]);
    expect(result.code).toBe(0);
    expect(result.out).toContain("Usage: aidlc-git id");
    expect(result.out).toMatch(/^ {2}new\b/m);
    expect(result.out).toMatch(/^ {2}check\b/m);
  });

  it("cli-entrypoint-and-exit-codes AC-2 an unknown subcommand exits 2 with the usage and the command list", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, ["frobnicate"]);
    expect(result.code).toBe(2);
    expect(result.out).toBe("");
    expect(result.err).toContain('unknown command "frobnicate"');
    expect(result.err).toContain("Usage: aidlc-git");
    expect(result.err).toMatch(/^ {2}id\b/m);
  });

  it.each([
    {
      label: "id new without --kind",
      argv: ["id", "new", "--slug", "x"],
      option: "--kind",
      usage: "Usage: aidlc-git id new",
    },
    {
      label: "id new without --slug",
      argv: ["id", "new", "--kind", "intent"],
      option: "--slug",
      usage: "Usage: aidlc-git id new",
    },
    {
      label: "id check without --id",
      argv: ["id", "check", "--kind", "intent"],
      option: "--id",
      usage: "Usage: aidlc-git id check",
    },
    {
      label: "id check without --kind",
      argv: ["id", "check", "--id", "alpha-1a2b3c4d"],
      option: "--kind",
      usage: "Usage: aidlc-git id check",
    },
  ])(
    "cli-entrypoint-and-exit-codes AC-2 $label exits 2 with the expected form",
    async ({ argv, option, usage }) => {
      const { repo } = makeRepoWithRemote();
      const result = await runGitCli(repo, argv);
      expect(result.code).toBe(2);
      expect(result.err).toContain(option);
      expect(result.err).toContain(usage);
    },
  );

  it("cli-entrypoint-and-exit-codes AC-2 an unknown subcommand of id exits 2", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, ["id", "frobnicate"]);
    expect(result.code).toBe(2);
    expect(result.err).toContain("Usage: aidlc-git id");
    expect(result.err).toMatch(/^ {2}new\b/m);
  });

  it("cli-entrypoint-and-exit-codes AC-3 a completed command prints one JSON object with ok, command and result", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, [
      "id",
      "new",
      "--kind",
      "unit",
      "--slug",
      "git-cli",
      "--json",
    ]);
    expect(result.code).toBe(0);
    const json = parseSingleJson(result.out);
    expect(json).toMatchObject({
      schema: "aidlc-git-result/v1",
      command: "id new",
      ok: true,
      exit_code: 0,
    });
    expect(typeof json["result"]).toBe("object");
    expect(JSON.stringify(json["result"])).toContain('"git-cli"');
  });

  it("cli-entrypoint-and-exit-codes AC-3 id check prints one JSON object whose result holds the status", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "intent",
      "--id",
      "alpha-1a2b3c4d",
      "--json",
    ]);
    expect(result.code).toBe(0);
    const json = parseSingleJson(result.out);
    expect(json).toMatchObject({
      command: "id check",
      ok: true,
      result: { status: "free" },
    });
  });

  it("cli-entrypoint-and-exit-codes AC-3 a refusal prints one JSON object with ok false and problems", async () => {
    const { repo } = makeRepoWithRemote(LEGACY_FILES);
    const result = await runGitCli(repo, [
      "id",
      "new",
      "--kind",
      "bolt",
      "--intent",
      "verification-agents",
      "--unit",
      "verifier-agents",
      "--slug",
      "naming",
      "--json",
    ]);
    expect(result.code).toBe(3);
    const json = parseSingleJson(result.out);
    expect(json).toMatchObject({
      schema: "aidlc-git-result/v1",
      command: "id new",
      ok: false,
      exit_code: 3,
    });
    const problems = json["problems"];
    expect(Array.isArray(problems)).toBe(true);
    expect((problems as unknown[]).length).toBeGreaterThan(0);
    expect(
      (problems as unknown[]).every((item) => typeof item === "string"),
    ).toBe(true);
  });

  it.each([
    {
      label: "id check",
      argv: ["id", "check", "--kind", "intent", "--id", "alpha-1a2b3c4d"],
    },
    {
      label: "id new --kind bolt",
      argv: [
        "id",
        "new",
        "--kind",
        "bolt",
        "--intent",
        "alpha-1a2b3c4d",
        "--unit",
        "core",
        "--slug",
        "naming",
      ],
    },
  ])(
    "cli-entrypoint-and-exit-codes EC-1 $label outside a git repository exits 3 with the reason",
    async ({ argv }) => {
      const { cwd, env } = outsideRepo();
      const result = await runGitCli(cwd, argv, env);
      expect(result.code).toBe(3);
      expect(result.err).toMatch(/git repository/i);
    },
  );

  it("cli-entrypoint-and-exit-codes EC-1 outside a git repository with --json reports the reason under problems", async () => {
    const { cwd, env } = outsideRepo();
    const result = await runGitCli(
      cwd,
      ["id", "check", "--kind", "intent", "--id", "alpha-1a2b3c4d", "--json"],
      env,
    );
    expect(result.code).toBe(3);
    const json = parseSingleJson(result.out);
    expect(json).toMatchObject({
      command: "id check",
      ok: false,
      exit_code: 3,
    });
    expect(JSON.stringify(json["problems"])).toMatch(/git repository/i);
  });
});

// EN: Registration of the commands `commit` and `integrate` of bolt git-cli-commits-87d7fac1 in the command tree.
// RU: Регистрация команд `commit` и `integrate` болта git-cli-commits-87d7fac1 в дереве команд.
describe("aidlc-git commit and integrate registration", () => {
  it("registration the top-level help lists commit and integrate", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, ["--help"]);
    expect(result.code).toBe(0);
    expect(result.out).toMatch(/^ {2}commit\b/m);
    expect(result.out).toMatch(/^ {2}integrate\b/m);
  });

  it("registration commit --help lists --intent, --stage, --bolt and --summary", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, ["commit", "--help"]);
    expect(result.code).toBe(0);
    expect(result.out).toContain("Usage: aidlc-git commit");
    for (const option of ["--intent", "--stage", "--bolt", "--summary"]) {
      expect(result.out).toContain(option);
    }
  });

  it("registration integrate --help lists --stage, --bolt, --summary and the repeatable --breaking and --verification", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, ["integrate", "--help"]);
    expect(result.code).toBe(0);
    expect(result.out).toContain("Usage: aidlc-git integrate");
    for (const option of ["--intent", "--stage", "--bolt", "--summary"]) {
      expect(result.out).toContain(option);
    }
    expect(result.out).toMatch(/--breaking .*\(repeatable\)/);
    expect(result.out).toMatch(/--verification .*\(repeatable\)/);
  });
});

// EN: Registration of the delivery commands of bolt git-cli-delivery-87d7fac1 in the command tree.
// RU: Регистрация команд доставки болта git-cli-delivery-87d7fac1 в дереве команд.
describe("aidlc-git delivery commands registration", () => {
  it("registration the top-level help lists intent, pr, publish, release, hotfix and config", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, ["--help"]);
    expect(result.code).toBe(0);
    for (const name of [
      "intent",
      "pr",
      "publish",
      "release",
      "hotfix",
      "config",
    ]) {
      expect(result.out).toMatch(new RegExp(`^ {2}${name}\\b`, "m"));
    }
  });

  it.each([
    { label: "intent", argv: ["intent", "--help"], names: ["finish"] },
    { label: "pr", argv: ["pr", "--help"], names: ["prepare"] },
    {
      label: "release",
      argv: ["release", "--help"],
      names: ["start", "finish"],
    },
    { label: "hotfix", argv: ["hotfix", "--help"], names: ["start", "finish"] },
    { label: "config", argv: ["config", "--help"], names: ["init"] },
  ])(
    "registration $label --help lists its subcommands",
    async ({ argv, names }) => {
      const { repo } = makeRepoWithRemote();
      const result = await runGitCli(repo, argv);
      expect(result.code).toBe(0);
      for (const name of names) {
        expect(result.out).toMatch(new RegExp(`^ {2}${name}\\b`, "m"));
      }
    },
  );

  it.each([
    {
      label: "intent finish",
      argv: ["intent", "finish", "--help"],
      options: ["--summary", "--breaking", "--verification", "--no-fetch"],
    },
    {
      label: "pr prepare",
      argv: ["pr", "prepare", "--help"],
      options: [
        "--intent",
        "--summary",
        "--breaking",
        "--verification",
        "--no-fetch",
      ],
    },
    {
      label: "publish",
      argv: ["publish", "--help"],
      options: ["--intent", "--release", "--hotfix", "--confirm"],
    },
    {
      label: "release start",
      argv: ["release", "start", "--help"],
      options: ["--version"],
    },
    {
      label: "release finish",
      argv: ["release", "finish", "--help"],
      options: [
        "--version",
        "--summary",
        "--breaking",
        "--verification",
        "--no-fetch",
      ],
    },
    {
      label: "hotfix start",
      argv: ["hotfix", "start", "--help"],
      options: ["--name"],
    },
    {
      label: "hotfix finish",
      argv: ["hotfix", "finish", "--help"],
      options: [
        "--version",
        "--name",
        "--summary",
        "--breaking",
        "--verification",
        "--no-fetch",
      ],
    },
    {
      label: "config init",
      argv: ["config", "init", "--help"],
      options: [
        "--commit-type",
        "--scope",
        "--body-required",
        "--forbidden-pattern",
        "--language",
        "--style",
      ],
    },
  ])(
    "registration $label --help lists its options",
    async ({ argv, options }) => {
      const { repo } = makeRepoWithRemote();
      const result = await runGitCli(repo, argv);
      expect(result.code).toBe(0);
      expect(result.out).toContain(
        `Usage: aidlc-git ${argv.slice(0, -1).join(" ")}`,
      );
      for (const option of options) {
        expect(result.out).toContain(option);
      }
    },
  );

  it("registration the repeatable options are marked as repeatable in the help", async () => {
    const { repo } = makeRepoWithRemote();
    const finish = await runGitCli(repo, ["intent", "finish", "--help"]);
    expect(finish.out).toMatch(/--breaking .*\(repeatable\)/);
    expect(finish.out).toMatch(/--verification .*\(repeatable\)/);
    const init = await runGitCli(repo, ["config", "init", "--help"]);
    expect(init.out).toMatch(/--commit-type .*\(repeatable\)/);
    expect(init.out).toMatch(/--forbidden-pattern .*\(repeatable\)/);
  });
});
