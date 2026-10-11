// EN: Repro and regression tests of validate-commit-messages: the scissors line of `git commit -v`, commented body
// EN: lines kept by `git commit -m`, leading blank lines before the subject, and subjects and bodies of any length.
// RU: Тесты воспроизведения и регрессии validate-commit-messages: линия ножниц `git commit -v`, строки тела с `#`,
// RU: которые сохраняет `git commit -m`, пустые строки перед темой, тема и тело любой длины.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_GIT_CONFIG,
  type CommitRules,
  type GitConfig,
} from "../config/config.js";
import { validateCommitMessage } from "./commit-message.js";
import { CO_AUTHORED, GENERATED_LOWER } from "../test-helpers.js";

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

const SCISSORS = "# ------------------------ >8 ------------------------";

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

describe("validateCommitMessage with the scissors line", () => {
  it("validate-commit-messages AC-3 the verbose diff below the scissors line is not matched against forbidden patterns", () => {
    const text = [
      "feat(gen): add generated sources",
      "",
      "# Please enter the commit message for your changes.",
      SCISSORS,
      "# Do not modify or remove the line above.",
      "diff --git a/gen.go b/gen.go",
      "+// Code " + GENERATED_LOWER + " by tool. DO NOT EDIT.",
      "+// " + CO_AUTHORED + ": AcmeBot <bot@example.com>",
      "",
    ].join("\n");
    expect(validateCommitMessage(text, CONFIG, { cleanup: "strip" })).toEqual({
      ok: true,
      problems: [],
    });
  });

  it("validate-commit-messages AC-6 with commit.body_required a diff below the scissors line is not a body", () => {
    const text = `feat(gen): add generated sources\n${SCISSORS}\ndiff --git a/gen.go b/gen.go\n+package gen\n`;
    const result = validateCommitMessage(
      text,
      configWith({ body_required: true }),
      { cleanup: "strip" },
    );
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toMatch(/body/i);
  });
});

describe("validateCommitMessage with commented body lines", () => {
  it.each([
    {
      label: "a # co-author line",
      line: "# " + CO_AUTHORED + ": Bot <bot@example.com>",
      pattern: "Co-[Aa]uthored-[Bb]y:",
    },
    {
      label: "a # line with a configured name",
      line: "# reviewed with AcmeBot",
      pattern: "\\bAcmeBot\\b",
    },
  ])(
    "validate-commit-messages AC-3 $label in the body fails because git commit -m keeps it",
    ({ line, pattern }) => {
      const text = `feat(cli): add id new\n\n- A src/git/ids/ids.ts\n${line}\n`;
      expect(problemsOf(text)).toContain(pattern);
    },
  );
});

describe("validateCommitMessage with leading blank lines", () => {
  it.each([
    {
      label: "one blank line",
      text: "\nfeat(cli): add id new\n",
    },
    {
      label: "three blank lines and a body",
      text: "\n\n\nfeat(cli): add id new\n\n- A src/git/ids/ids.ts\n",
    },
    {
      label: "a whitespace-only line",
      text: "   \nfeat(cli): add id new\n",
    },
  ])(
    "validate-commit-messages AC-1 $label before the subject: the first non-blank line is the subject",
    ({ text }) => {
      expectPass(text);
    },
  );
});

// EN: Characters that cannot spell any of PATTERNS: no upper case, no colon, none of the letters g, n, r, t, y.
// RU: Символы, из которых нельзя составить ни один из PATTERNS: без заглавных, двоеточия и букв g, n, r, t, y.
const SAFE = "abcdefhijklmopqsuvwxz0123456789./_-";
const wordArb = fc
  .array(fc.constantFrom(...SAFE.split("")), { minLength: 1, maxLength: 40 })
  .map((chars) => chars.join(""));
const lineArb = fc
  .array(fc.constantFrom(...`${SAFE} `.split("")), { maxLength: 200 })
  .map((chars) => chars.join(""));

describe("validateCommitMessage over any length", () => {
  it("validate-commit-messages AC-7 property: a valid subject and body of any length pass", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...TYPES),
        fc.stringMatching(/^[a-z0-9]+(-[a-z0-9]+)*$/),
        fc.array(wordArb, { minLength: 1, maxLength: 50 }),
        fc.integer({ min: 1, max: 400 }),
        fc.array(lineArb, { minLength: 1, maxLength: 20 }),
        fc.integer({ min: 0, max: 1000 }),
        fc.integer({ min: 1, max: 20 }),
        (type, scope, words, wordRepeat, sample, lineCount, widen) => {
          const summary = Array.from(
            { length: words.length * wordRepeat },
            (_, index) => words[index % words.length] ?? "w",
          ).join(" ");
          const body = Array.from({ length: lineCount }, (_, index) =>
            (sample[index % sample.length] ?? "").repeat(widen),
          ).join("\n");
          const text =
            `${type}(${scope}): ${summary}` +
            (lineCount === 0 ? "" : `\n\n${body}\n`);
          expect(validateCommitMessage(text, CONFIG)).toEqual({
            ok: true,
            problems: [],
          });
        },
      ),
      { numRuns: 100, includeErrorInReport: true },
    );
  });
});
