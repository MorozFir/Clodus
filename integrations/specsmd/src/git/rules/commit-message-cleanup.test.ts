// EN: Tests of story commit-message-cleanup-modes (AC-1..AC-5): cleanup modes `message` and `strip`, `commentChar`,
// EN: the scissors line and forbidden patterns applied per line.
// RU: Тесты истории commit-message-cleanup-modes (AC-1..AC-5): режимы очистки `message` и `strip`, `commentChar`,
// RU: линия ножниц и запрещенные шаблоны, применяемые построчно.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_GIT_CONFIG,
  type CommitRules,
  type GitConfig,
} from "../config/config.js";
import { validateCommitMessage } from "./commit-message.js";
import { CO_AUTHORED, GENERATED } from "../test-helpers.js";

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

const PATTERNS = ["Co-[Aa]uthored-[Bb]y:", "[Gg]enerated (with|by)"];

const SCISSORS = "# ------------------------ >8 ------------------------";
const SCISSORS_SEMICOLON =
  "; ------------------------ >8 ------------------------";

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
const BODY_REQUIRED = configWith({ body_required: true });

const OK = { ok: true, problems: [] };

describe("mode message keeps comment lines (commit-message-cleanup-modes AC-1)", () => {
  it("commit-message-cleanup-modes AC-1 a # body line satisfies commit.body_required in mode message", () => {
    const text = "feat(cli): add id new\n\n# detail of the change\n";
    expect(
      validateCommitMessage(text, BODY_REQUIRED, { cleanup: "message" }),
    ).toEqual(OK);
  });

  it("commit-message-cleanup-modes AC-1 a body made of # lines only is a body in mode message", () => {
    const text = "feat(cli): add id new\n\n# one\n# two\n";
    expect(
      validateCommitMessage(text, BODY_REQUIRED, { cleanup: "message" }),
    ).toEqual(OK);
  });

  it("commit-message-cleanup-modes AC-1 a forbidden pattern on a # body line fails and the line still counts as a body", () => {
    const text =
      "feat(cli): add id new\n\n# " + CO_AUTHORED + ": Bot <b@example.com>\n";
    const result = validateCommitMessage(text, BODY_REQUIRED, {
      cleanup: "message",
    });
    expect(result.ok).toBe(false);
    expect(result.problems.filter((p) => /forbidden/.test(p))).toHaveLength(1);
    expect(result.problems.filter((p) => /body/i.test(p))).toEqual([]);
  });

  it("commit-message-cleanup-modes AC-1 regression: a # line as the first line is the subject in mode message and fails the convention", () => {
    const text = "# note\nfeat(cli): add id new\n";
    const result = validateCommitMessage(text, CONFIG, { cleanup: "message" });
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toMatch(/subject|type/i);
  });

  it("commit-message-cleanup-modes AC-1 regression: a forbidden pattern on a # body line fails in mode message", () => {
    const text =
      "feat(cli): add id new\n\nbody\n# reviewed: " + GENERATED + " by tool\n";
    const result = validateCommitMessage(text, CONFIG, { cleanup: "message" });
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("[Gg]enerated (with|by)");
  });
});

describe("mode strip removes comment lines (commit-message-cleanup-modes AC-2)", () => {
  it("commit-message-cleanup-modes AC-2 comment lines before the subject are removed and the first remaining line is the subject", () => {
    const text = "# first comment\n# second comment\nfeat(cli): add id new\n";
    expect(validateCommitMessage(text, CONFIG, { cleanup: "strip" })).toEqual(
      OK,
    );
  });

  it("commit-message-cleanup-modes AC-2 blank lines left after the comments are skipped", () => {
    const text = "# comment\n\n   \nfeat(cli): add id new\n\nbody\n";
    expect(validateCommitMessage(text, CONFIG, { cleanup: "strip" })).toEqual(
      OK,
    );
  });

  it("commit-message-cleanup-modes AC-2 comment lines in the body are removed before forbidden patterns apply", () => {
    const text =
      "feat(cli): add id new\n\n- A src/a.ts\n# " +
      CO_AUTHORED +
      ": Bot <b@example.com>\n";
    expect(validateCommitMessage(text, CONFIG, { cleanup: "strip" })).toEqual(
      OK,
    );
  });

  it("commit-message-cleanup-modes AC-2 a body of comment lines only does not satisfy commit.body_required in mode strip", () => {
    const text = "# editor hint\nfeat(cli): add id new\n\n# one\n# two\n";
    const result = validateCommitMessage(text, BODY_REQUIRED, {
      cleanup: "strip",
    });
    expect(result.ok).toBe(false);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatch(/body/i);
  });

  it("commit-message-cleanup-modes AC-2 only lines that start with the comment character are removed", () => {
    const text =
      "feat(cli): add id new\n\n# hidden comment\nuse # inside text\n  # indented is text\n";
    const result = validateCommitMessage(
      text,
      configWith({ forbidden_patterns: ["hidden", "indented"] }),
      { cleanup: "strip" },
    );
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("indented");
    expect(result.problems.join("\n")).not.toContain("hidden");
  });

  it("commit-message-cleanup-modes AC-2 a configured commentChar replaces # for removal", () => {
    const text =
      "; note from the editor\nfeat(cli): add id new\n\n; " +
      CO_AUTHORED +
      ": Bot\n";
    expect(
      validateCommitMessage(text, CONFIG, {
        cleanup: "strip",
        commentChar: ";",
      }),
    ).toEqual(OK);
  });

  it("commit-message-cleanup-modes AC-2 regression: with another commentChar the # lines are text", () => {
    const text = "feat(cli): add id new\n\n# " + CO_AUTHORED + ": Bot\n";
    const result = validateCommitMessage(text, CONFIG, {
      cleanup: "strip",
      commentChar: ";",
    });
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("Co-[Aa]uthored-[Bb]y:");
  });
});

describe("scissors line (commit-message-cleanup-modes AC-3)", () => {
  const DIFF = [
    "diff --git a/gen.go b/gen.go",
    "+// " + CO_AUTHORED + ": Bot <b@example.com>",
    "",
  ];

  it("commit-message-cleanup-modes AC-3 regression: mode strip ignores the text from the scissors line on", () => {
    const text = [
      "feat(gen): add generated sources",
      "",
      "- A gen.go",
      SCISSORS,
      "# Do not modify or remove the line above.",
      ...DIFF,
    ].join("\n");
    expect(validateCommitMessage(text, CONFIG, { cleanup: "strip" })).toEqual(
      OK,
    );
  });

  it("commit-message-cleanup-modes AC-3 mode strip with commentChar ; ignores the scissors line built with that character", () => {
    const text = [
      "feat(gen): add generated sources",
      "",
      "- A gen.go",
      SCISSORS_SEMICOLON,
      "; Do not modify or remove the line above.",
      ...DIFF,
    ].join("\n");
    expect(
      validateCommitMessage(text, CONFIG, {
        cleanup: "strip",
        commentChar: ";",
      }),
    ).toEqual(OK);
  });

  it("commit-message-cleanup-modes AC-3 mode strip does not treat a # scissors line as scissors when commentChar is ;", () => {
    const text = [
      "feat(gen): add generated sources",
      "",
      SCISSORS,
      ...DIFF,
    ].join("\n");
    const result = validateCommitMessage(text, CONFIG, {
      cleanup: "strip",
      commentChar: ";",
    });
    expect(result.ok).toBe(false);
  });

  it("commit-message-cleanup-modes AC-3 mode message validates the text below the scissors line", () => {
    const text = [
      "feat(gen): add generated sources",
      "",
      SCISSORS,
      "# Do not modify or remove the line above.",
      ...DIFF,
    ].join("\n");
    const result = validateCommitMessage(text, CONFIG, { cleanup: "message" });
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("Co-[Aa]uthored-[Bb]y:");
  });

  it("commit-message-cleanup-modes AC-3 mode message counts the scissors tail as body text", () => {
    const text = `feat(gen): add generated sources\n${SCISSORS}\ndiff --git a/gen.go b/gen.go\n`;
    expect(
      validateCommitMessage(text, BODY_REQUIRED, { cleanup: "message" }),
    ).toEqual(OK);
  });

  it("commit-message-cleanup-modes AC-3 regression: mode strip with body_required does not take the scissors tail as a body", () => {
    const text = `feat(gen): add generated sources\n${SCISSORS}\ndiff --git a/gen.go b/gen.go\n`;
    const result = validateCommitMessage(text, BODY_REQUIRED, {
      cleanup: "strip",
    });
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toMatch(/body/i);
  });
});

describe("anchored forbidden patterns apply per line (commit-message-cleanup-modes AC-4)", () => {
  const ANCHORED = configWith({
    forbidden_patterns: ["^" + CO_AUTHORED + ":"],
  });

  it("commit-message-cleanup-modes AC-4 a ^ pattern finds a trailer on any body line", () => {
    const text =
      "feat(cli): add id new\n\n- A src/a.ts\n- M src/b.ts\n" +
      CO_AUTHORED +
      ": Bot <b@example.com>\n";
    const result = validateCommitMessage(text, ANCHORED);
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("^" + CO_AUTHORED + ":");
  });

  it("commit-message-cleanup-modes AC-4 a $ pattern finds the end of any line", () => {
    const text = "feat(cli): add id new\n\nthe trailer\nmore text follows\n";
    const result = validateCommitMessage(
      text,
      configWith({ forbidden_patterns: ["trailer$"] }),
    );
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("trailer$");
  });

  it("commit-message-cleanup-modes AC-4 a ^ pattern finds the subject line and a line in mode strip", () => {
    const strip = { cleanup: "strip" } as const;
    expect(
      validateCommitMessage(
        "feat(cli): add id new\n\nbody\n" + CO_AUTHORED + ": Bot\n",
        ANCHORED,
        strip,
      ).ok,
    ).toBe(false);
    expect(
      validateCommitMessage(
        "feat(cli): add id new\n\nbody\n",
        configWith({ forbidden_patterns: ["^feat"] }),
      ).ok,
    ).toBe(false);
  });

  it("commit-message-cleanup-modes AC-4 regression: an anchored pattern does not match in the middle of a line", () => {
    const text =
      "feat(cli): add id new\n\nthanks to " + CO_AUTHORED + ": nobody here\n";
    expect(validateCommitMessage(text, ANCHORED)).toEqual(OK);
  });

  it("commit-message-cleanup-modes AC-4 regression: unanchored patterns keep working", () => {
    const text =
      "feat(cli): add id new\n\nbody\nsome " + CO_AUTHORED + ": Bot\n";
    expect(validateCommitMessage(text, CONFIG).ok).toBe(false);
  });

  it("commit-message-cleanup-modes AC-4 property: a body line that matches a ^ pattern fails the message wherever it stands", () => {
    // EN: A plain example first, so a stub failure is reported as itself and not wrapped by the property runner.
    // RU: Сначала простой пример, чтобы отказ заглушки сообщался как есть, а не оборачивался запуском свойства.
    const plain = "feat(cli): add id new\n\none\nZq-Mark: x\ntwo\n";
    const rules = configWith({ forbidden_patterns: ["^Zq-Mark:"] });
    expect(validateCommitMessage(plain, rules).ok).toBe(false);
    const safe = "abcdefghijklmnoprstuvwxy0123456789 ./_-".split("");
    const lineArb = fc
      .array(fc.constantFrom(...safe), { maxLength: 30 })
      .map((chars) => chars.join(""));
    fc.assert(
      fc.property(
        fc.array(lineArb, { maxLength: 8 }),
        fc.array(lineArb, { maxLength: 8 }),
        fc.constantFrom("message", "strip"),
        (before, after, cleanup) => {
          const text = [
            "feat(cli): add id new",
            "",
            ...before,
            "Zq-Mark: value",
            ...after,
          ].join("\n");
          const result = validateCommitMessage(text, rules, { cleanup });
          expect(result.ok).toBe(false);
          expect(result.problems.join("\n")).toContain("^Zq-Mark:");
        },
      ),
      { numRuns: 100, includeErrorInReport: true },
    );
  });
});

describe("default mode (commit-message-cleanup-modes AC-5)", () => {
  const TAIL = [
    "feat(gen): add generated sources",
    "",
    SCISSORS,
    "+// " + CO_AUTHORED + ": Bot <b@example.com>",
    "",
  ].join("\n");

  it("commit-message-cleanup-modes AC-5 without a mode nothing is removed: the scissors tail is validated", () => {
    const result = validateCommitMessage(TAIL, CONFIG);
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("Co-[Aa]uthored-[Bb]y:");
  });

  it("commit-message-cleanup-modes AC-5 without a mode a # body line satisfies commit.body_required", () => {
    const text = "feat(cli): add id new\n\n# detail\n";
    expect(validateCommitMessage(text, BODY_REQUIRED)).toEqual(OK);
  });

  it("commit-message-cleanup-modes AC-5 an options object without cleanup uses the default mode", () => {
    expect(validateCommitMessage(TAIL, CONFIG, {})).toEqual(
      validateCommitMessage(TAIL, CONFIG, { cleanup: "message" }),
    );
    expect(validateCommitMessage(TAIL, CONFIG, {}).ok).toBe(false);
  });

  it("commit-message-cleanup-modes AC-5 property: the result without a mode equals the result of mode message", () => {
    // EN: A plain example first, so a stub failure is reported as itself and not wrapped by the property runner.
    // RU: Сначала простой пример, чтобы отказ заглушки сообщался как есть, а не оборачивался запуском свойства.
    expect(validateCommitMessage(TAIL, CONFIG)).toEqual(
      validateCommitMessage(TAIL, CONFIG, { cleanup: "message" }),
    );
    expect(validateCommitMessage(TAIL, CONFIG).ok).toBe(false);
    const pool = fc.constantFrom(
      "",
      "body line",
      "# comment line",
      SCISSORS,
      "; comment line",
      CO_AUTHORED + ": Bot",
      GENERATED + " by tool",
      "- M src/a.ts",
    );
    fc.assert(
      fc.property(
        fc.array(pool, { maxLength: 10 }),
        fc.boolean(),
        fc.boolean(),
        (lines, bodyRequired, withForbiddenAfter) => {
          const text = [
            "feat(cli): add id new",
            "",
            ...lines,
            ...(withForbiddenAfter ? [SCISSORS, CO_AUTHORED + ": Bot"] : []),
          ].join("\n");
          const config = configWith({ body_required: bodyRequired });
          const implicit = validateCommitMessage(text, config);
          expect(implicit).toEqual(
            validateCommitMessage(text, config, { cleanup: "message" }),
          );
          if (withForbiddenAfter) {
            expect(implicit.ok).toBe(false);
          }
        },
      ),
      { numRuns: 100, includeErrorInReport: true },
    );
  });
});
