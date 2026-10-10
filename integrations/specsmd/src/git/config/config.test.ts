// EN: Tests of story git-config-schema (AC-1..AC-4): defaults, validation with JSON paths, merge strategy, commit rules.
// RU: Тесты истории git-config-schema (AC-1..AC-4): значения по умолчанию, проверка с JSON-путями, стратегия слияния,
// RU: правила коммитов.
import { dirname } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { runGitCli } from "../test-helpers.js";
import { DEFAULT_GIT_CONFIG, GitConfigError, loadGitConfig } from "./config.js";

afterEach(cleanupTempDirs);

const COMMIT_TYPES = [
  "feat",
  "fix",
  "docs",
  "style",
  "refactor",
  "perf",
  "test",
  "build",
  "ci",
  "chore",
  "revert",
  "merge",
];

// EN: Built-in defaults are the attribution signature patterns only.
// RU: Встроенные значения по умолчанию - только шаблоны подписей авторства.
const FORBIDDEN_PATTERNS = ["Co-[Aa]uthored-[Bb]y:", "[Gg]enerated (with|by)"];

const EXPECTED_DEFAULTS = {
  base_branch: "dev",
  protected_branches: ["main", "dev"],
  remote: "origin",
  worktree_provider: "orca",
  bolt_integration: "local-merge",
  merge_strategy: "no-ff",
  pr_tool: "gh",
  name_max_length: 120,
  commit: {
    convention: "conventional-commits",
    types: COMMIT_TYPES,
    scope: "required",
    body_required: false,
    forbidden_patterns: FORBIDDEN_PATTERNS,
    language: "en",
  },
};

// EN: Wording of section 2 of the project instructions that the default `commit.style` carries.
// RU: Формулировки раздела 2 инструкций проекта, которые содержит значение по умолчанию `commit.style`.
const STYLE_FRAGMENTS = [
  "dry, strict and purely technical",
  "Conventional Commits",
];

function repoWithConfig(yaml: string): string {
  const root = makeRepo();
  writeFiles(root, { "memory-bank/git.yaml": yaml });
  return root;
}

async function loadError(root: string): Promise<GitConfigError> {
  try {
    await loadGitConfig(root);
  } catch (error) {
    expect(error).toBeInstanceOf(GitConfigError);
    return error as GitConfigError;
  }
  throw new Error("expected GitConfigError");
}

describe("loadGitConfig", () => {
  it("git-config-schema AC-1 without memory-bank/git.yaml the documented defaults apply", async () => {
    const root = makeRepo();
    const config = await loadGitConfig(root);
    expect(config).toMatchObject(EXPECTED_DEFAULTS);
    expect(config.commit.forbidden_patterns).toEqual(FORBIDDEN_PATTERNS);
  });

  it("git-config-schema AC-1 DEFAULT_GIT_CONFIG holds the documented defaults", () => {
    expect(DEFAULT_GIT_CONFIG).toMatchObject(EXPECTED_DEFAULTS);
    expect(DEFAULT_GIT_CONFIG.commit.forbidden_patterns).toEqual(
      FORBIDDEN_PATTERNS,
    );
  });

  it("git-config-schema AC-1 commit.style defaults to the text of section 2 of the project instructions", async () => {
    const root = makeRepo();
    const config = await loadGitConfig(root);
    for (const fragment of STYLE_FRAGMENTS) {
      expect(config.commit.style).toContain(fragment);
    }
    expect(DEFAULT_GIT_CONFIG.commit.style).toBe(config.commit.style);
  });

  it("git-config-schema AC-1 missing keys of a partial commit section take the defaults", async () => {
    const root = repoWithConfig(
      "schema: aidlc-git/v1\ncommit:\n  scope: optional\n  types: [feat, fix]\n",
    );
    const config = await loadGitConfig(root);
    expect(config.commit).toMatchObject({
      ...EXPECTED_DEFAULTS.commit,
      scope: "optional",
      types: ["feat", "fix"],
    });
    expect(config.base_branch).toBe("dev");
  });

  it("git-config-schema AC-1 worktree_root defaults to the parent directory of the work tree", async () => {
    const root = makeRepo();
    const config = await loadGitConfig(root);
    expect(config.worktree_root).toBe(dirname(root));
  });

  it("git-config-schema AC-1 missing keys of a partial file take the defaults", async () => {
    const root = repoWithConfig(
      "schema: aidlc-git/v1\nbase_branch: develop\nname_max_length: 90\n",
    );
    const config = await loadGitConfig(root);
    expect(config).toMatchObject({
      ...EXPECTED_DEFAULTS,
      base_branch: "develop",
      name_max_length: 90,
    });
  });

  it("git-config-schema AC-2 a wrong type and an unknown key exit 7 listing the path of every error", async () => {
    const root = repoWithConfig(
      [
        "schema: aidlc-git/v1",
        "name_max_length: long",
        "protected_branches: [main, 7]",
        "worktree_provider: docker",
        "surprise_key: 1",
        "",
      ].join("\n"),
    );
    const error = await loadError(root);
    expect(error.exitCode).toBe(7);
    expect(error.message).toContain("name_max_length");
    expect(error.message).toContain("protected_branches");
    expect(error.message).toContain("worktree_provider");
    expect(error.message).toContain("surprise_key");
  });

  it("git-config-schema AC-2 errors inside the commit section are listed with their nested paths", async () => {
    const root = repoWithConfig(
      [
        "schema: aidlc-git/v1",
        "commit:",
        "  body_required: maybe",
        "  types: feat",
        "  language: de",
        "  extra_rule: 1",
        "",
      ].join("\n"),
    );
    const error = await loadError(root);
    expect(error.exitCode).toBe(7);
    expect(error.message).toMatch(/commit[./]body_required/);
    expect(error.message).toMatch(/commit[./]types/);
    expect(error.message).toMatch(/commit[./]language/);
    expect(error.message).toMatch(/commit[./]extra_rule/);
  });

  it.each([
    { label: "commit_types", yaml: "commit_types: [feat]" },
    { label: "agent_mention_patterns", yaml: "agent_mention_patterns: [x]" },
  ])(
    "git-config-schema AC-2 the removed top-level key $label is an unknown key",
    async ({ label, yaml }) => {
      const root = repoWithConfig(`schema: aidlc-git/v1\n${yaml}\n`);
      const error = await loadError(root);
      expect(error.exitCode).toBe(7);
      expect(error.message).toContain(label);
    },
  );

  it("git-config-schema AC-2 a command run with an invalid file exits 7 and prints every path", async () => {
    const root = repoWithConfig(
      "schema: aidlc-git/v1\nremote: 5\nunknown_one: x\n",
    );
    const result = await runGitCli(root, [
      "id",
      "check",
      "--kind",
      "intent",
      "--id",
      "alpha-1a2b3c4d",
    ]);
    expect(result.code).toBe(7);
    expect(result.err).toContain("remote");
    expect(result.err).toContain("unknown_one");
  });

  it.each(["squash", "rebase", "ff-only"])(
    "git-config-schema AC-3 merge_strategy %s exits 7",
    async (strategy) => {
      const root = repoWithConfig(
        `schema: aidlc-git/v1\nmerge_strategy: ${strategy}\n`,
      );
      const error = await loadError(root);
      expect(error.exitCode).toBe(7);
      expect(error.message).toContain("merge_strategy");
    },
  );

  it("git-config-schema AC-3 merge_strategy no-ff is accepted", async () => {
    const root = repoWithConfig(
      "schema: aidlc-git/v1\nmerge_strategy: no-ff\n",
    );
    const config = await loadGitConfig(root);
    expect(config.merge_strategy).toBe("no-ff");
  });

  it.each([
    {
      label: "commit.convention angular",
      yaml: "commit:\n  convention: angular\n",
      key: /commit[./]convention/,
    },
    {
      label: "commit.scope forbidden",
      yaml: "commit:\n  scope: forbidden\n",
      key: /commit[./]scope/,
    },
    {
      label: "an invalid regular expression in commit.forbidden_patterns",
      yaml: 'commit:\n  forbidden_patterns: ["ok", "(unclosed"]\n',
      key: /commit[./]forbidden_patterns/,
    },
  ])(
    "git-config-schema AC-4 $label exits 7 naming the key",
    async ({ yaml, key }) => {
      const root = repoWithConfig(`schema: aidlc-git/v1\n${yaml}`);
      const error = await loadError(root);
      expect(error.exitCode).toBe(7);
      expect(error.message).toMatch(key);
    },
  );

  it.each(["required", "optional"])(
    "git-config-schema AC-4 commit.scope %s is accepted",
    async (scope) => {
      const root = repoWithConfig(
        `schema: aidlc-git/v1\ncommit:\n  convention: conventional-commits\n  scope: ${scope}\n  forbidden_patterns: ["\\\\bRobot\\\\d\\\\b"]\n`,
      );
      const config = await loadGitConfig(root);
      expect(config.commit.scope).toBe(scope);
      expect(config.commit.forbidden_patterns).toEqual(["\\bRobot\\d\\b"]);
    },
  );
});
