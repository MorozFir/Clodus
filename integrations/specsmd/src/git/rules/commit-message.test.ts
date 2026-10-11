// EN: Tests of story validate-commit-messages (AC-1..AC-7): rules come from the `commit:` section of the configuration.
// RU: Тесты истории validate-commit-messages (AC-1..AC-7): правила берутся из секции `commit:` конфигурации.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_GIT_CONFIG,
  type CommitRules,
  type GitConfig,
} from "../config/config.js";
import { validateCommitMessage } from "./commit-message.js";
import {
  CO_AUTHORED,
  CO_AUTHORED_LOWER,
  GENERATED,
  GENERATED_LOWER,
} from "../test-helpers.js";

const TYPES = [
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

const PATTERNS = [
  "Co-[Aa]uthored-[Bb]y:",
  "[Gg]enerated (with|by)",
  "\\bAcmeBot\\b",
];

// EN: Rules spelled out, so these tests do not depend on the default table checked by git-config-schema.
// RU: Правила заданы явно, чтобы тесты не зависели от таблицы значений по умолчанию из git-config-schema.
function configWith(commit: Partial<CommitRules> = {}): GitConfig {
  return {
    ...DEFAULT_GIT_CONFIG,
    commit: {
      convention: "conventional-commits",
      types: TYPES,
      scope: "required",
      body_required: false,
      forbidden_patterns: PATTERNS,
      language: "en",
      style: "Dry, strict and purely technical.",
      ...commit,
    },
  };
}

const CONFIG = configWith();

function problemsOf(text: string, config: GitConfig = CONFIG): string {
  const result = validateCommitMessage(text, config);
  expect(result.ok).toBe(false);
  expect(result.problems.length).toBeGreaterThan(0);
  return result.problems.join("\n");
}

function expectPass(text: string, config: GitConfig = CONFIG): void {
  expect(validateCommitMessage(text, config)).toEqual({
    ok: true,
    problems: [],
  });
}

describe("validateCommitMessage", () => {
  it("validate-commit-messages AC-1 the stage commit subject passes", () => {
    expectPass(
      "docs(git-cli): record stage plan of bolt git-cli-naming-87d7fac1",
    );
  });

  it.each([
    {
      label: "a body listing changed paths",
      text: "docs(git-cli): record stage plan of bolt git-cli-naming-87d7fac1\n\n- M memory-bank/bolts/x/vc-01-plan.md\n- A integrations/specsmd/src/git/cli.ts\n",
    },
    {
      label: "a breaking change marker",
      text: "feat(cli)!: rename option --json-out to --json",
    },
    {
      label: "a merge with the merge type",
      text: "merge(git-workflow-87d7fac1): integrate bolt git-cli-naming-87d7fac1",
    },
  ])("validate-commit-messages AC-1 $label passes", ({ text }) => {
    expectPass(text);
  });

  it.each([
    { label: "no type", text: "record stage plan of bolt x", rule: /type/i },
    {
      label: "the unknown type feature",
      text: "feature(git-cli): add naming",
      rule: /feature/,
    },
    {
      label: "the unknown type Docs in another case",
      text: "Docs(git-cli): add naming",
      rule: /Docs/,
    },
    {
      label: "an empty summary",
      text: "docs(git-cli): ",
      rule: /summary|subject/i,
    },
  ])(
    "validate-commit-messages AC-2 a subject with $label fails naming the rule",
    ({ text, rule }) => {
      expect(problemsOf(text)).toMatch(rule);
    },
  );

  it("validate-commit-messages AC-3 a configured name pattern is case-sensitive and keeps project file names valid", () => {
    expectPass(
      "docs(git-cli): update project instructions\n\n- M ACMEBOT.md\n- A .acmebot/settings.json\n",
    );
  });

  it("validate-commit-messages AC-2 a type outside the configured commit.types fails", () => {
    const config = configWith({ types: ["docs", "merge"] });
    expect(problemsOf("feat(cli): add id new", config)).toMatch(/feat/);
    expectPass("docs(cli): describe id new", config);
  });

  it.each([
    {
      label: "co-author trailer",
      text:
        "feat(cli): add id new\n\n" +
        CO_AUTHORED +
        ": Someone <someone@example.invalid>\n",
      pattern: "Co-[Aa]uthored-[Bb]y:",
    },
    {
      label: "Generated-with footer",
      text: "feat(cli): add id new\n\n" + GENERATED + " with some tool\n",
      pattern: "[Gg]enerated (with|by)",
    },
    {
      label: "generated-by footer",
      text: "feat(cli): add id new\n\n" + GENERATED_LOWER + " by some tool\n",
      pattern: "[Gg]enerated (with|by)",
    },
    {
      label: "a configured name in the body",
      text: "feat(cli): add id new\n\nWritten with AcmeBot.\n",
      pattern: "\\bAcmeBot\\b",
    },
    {
      label: "a configured name in the subject",
      text: "feat(cli): add AcmeBot hints",
      pattern: "\\bAcmeBot\\b",
    },
  ])(
    "validate-commit-messages AC-3 a message with $label fails naming the pattern",
    ({ text, pattern }) => {
      expect(problemsOf(text)).toContain(pattern);
    },
  );

  it.each([
    {
      label: "a co-author trailer",
      text:
        "feat(cli): add id new\n\n" +
        CO_AUTHORED +
        ": Someone <someone@example.invalid>\n",
      pattern: "Co-[Aa]uthored-[Bb]y:",
    },
    {
      label: "a co-author (lowercase) trailer",
      text:
        "feat(cli): add id new\n\n" +
        CO_AUTHORED_LOWER +
        ": Someone <someone@example.invalid>\n",
      pattern: "Co-[Aa]uthored-[Bb]y:",
    },
    {
      label: "a Generated-with line",
      text: "feat(cli): add id new\n\n" + GENERATED + " with some tool\n",
      pattern: "[Gg]enerated (with|by)",
    },
    {
      label: "a Generated-by line",
      text: "feat(cli): add id new\n\n" + GENERATED + " by some tool\n",
      pattern: "[Gg]enerated (with|by)",
    },
  ])(
    "validate-commit-messages AC-3 the default forbidden patterns reject $label",
    ({ text, pattern }) => {
      expect(problemsOf(text, DEFAULT_GIT_CONFIG)).toContain(pattern);
    },
  );

  it("validate-commit-messages AC-3 the default forbidden patterns accept a message without signatures", () => {
    expectPass(
      "docs(git-cli): update project instructions\n\n- M ACMEBOT.md\n- A .acmebot/settings.json\n",
      DEFAULT_GIT_CONFIG,
    );
  });

  it("validate-commit-messages AC-3 a configured pattern is applied and matched case-sensitively", () => {
    const config = configWith({ forbidden_patterns: ["\\bRobot\\d\\b"] });
    expect(
      problemsOf("fix(cli): handle input\n\nReported by Robot9.\n", config),
    ).toContain("\\bRobot\\d\\b");
    expectPass("fix(cli): handle input\n\nReported by robot9.\n", config);
    expectPass("fix(cli): handle input\n\n" + CO_AUTHORED + ": x\n", config);
  });

  it.each([
    { label: "into a branch", text: "Merge branch 'feature/x' into dev" },
    { label: "without a target", text: "Merge branch 'feature/x'" },
    {
      label: "of a remote-tracking branch",
      text: "Merge remote-tracking branch 'origin/dev' into feature/x",
    },
  ])(
    "validate-commit-messages AC-4 a default git merge message $label fails naming the merge form",
    ({ text }) => {
      expect(problemsOf(text)).toMatch(/merge\(/);
    },
  );

  it("validate-commit-messages AC-5 with commit.scope required a subject without scope fails naming the rule", () => {
    expect(problemsOf("docs: record stage plan")).toMatch(/scope/i);
  });

  it("validate-commit-messages AC-5 with commit.scope optional the same subject passes", () => {
    expectPass("docs: record stage plan", configWith({ scope: "optional" }));
    expectPass(
      "docs(git-cli): record stage plan",
      configWith({ scope: "optional" }),
    );
  });

  it.each([
    { label: "only a subject", text: "feat(cli): add id new" },
    { label: "a subject and a blank line", text: "feat(cli): add id new\n\n" },
    {
      label: "a subject and whitespace lines",
      text: "feat(cli): add id new\n\n   \n\t\n",
    },
  ])(
    "validate-commit-messages AC-6 with commit.body_required a message with $label fails naming the rule",
    ({ text }) => {
      expect(problemsOf(text, configWith({ body_required: true }))).toMatch(
        /body/i,
      );
    },
  );

  it("validate-commit-messages AC-6 with commit.body_required a message with a body passes", () => {
    expectPass(
      "feat(cli): add id new\n\n- A integrations/specsmd/src/git/ids/ids.ts\n",
      configWith({ body_required: true }),
    );
  });

  it("validate-commit-messages AC-6 without commit.body_required a subject alone passes", () => {
    expectPass("feat(cli): add id new", configWith({ body_required: false }));
  });

  it("validate-commit-messages AC-7 a 500-character subject passes", () => {
    const subject = `docs(git-cli): ${"word ".repeat(96)}words`;
    expect(subject).toHaveLength(500);
    expectPass(subject);
  });

  it("validate-commit-messages AC-7 a long body with long lines passes", () => {
    const line = `- M ${"integrations/specsmd/src/git/".repeat(20)}file.ts`;
    const body = Array.from({ length: 300 }, () => line).join("\n");
    expectPass(`refactor(git-cli): move modules\n\n${body}\n`);
  });

  it("validate-commit-messages AC-1 language and style of the commit rules are not validated", () => {
    const config = configWith({ language: "ru", style: "Only Russian text." });
    expectPass("docs(git-cli): record stage plan", config);
  });
});
