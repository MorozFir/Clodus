// EN: Tests of story render-message-templates (AC-1..AC-5, AC-7, EC-3..EC-5): subjects, bodies, MR/PR sections, validation
// EN: against the `commit:` rules and the refusal of an invalid message. Pure functions, no repository.
// RU: Тесты истории render-message-templates (AC-1..AC-5, AC-7, EC-3..EC-5): темы, тела, разделы MR/PR, проверка по
// RU: правилам `commit:` и отказ для некорректного сообщения. Чистые функции, без репозитория.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_GIT_CONFIG, type GitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import { validateCommitMessage } from "../rules/commit-message.js";
import type { Change, ChangeKind } from "./changes.js";
import {
  assertValidMessage,
  renderBoltCompletionMessage,
  renderBoltStageMessage,
  renderIntegrationMessage,
  renderIntegrationRecordMessage,
  renderIntentStageMessage,
  renderPullRequest,
} from "./templates.js";
import { CO_AUTHORED, GENERATED } from "../test-helpers.js";

const change = (kind: ChangeKind, path: string): Change => ({ kind, path });

const INTENT = "git-workflow-87d7fac1";
const BOLT = "git-cli-naming-87d7fac1";
const TOPIC = "feature/git-workflow";
const BRANCH = `${TOPIC}--construction--git-cli-naming--${INTENT}`;

const CHANGES: Change[] = [
  change("A", "docs/en/a.md"),
  change("M", "README.md"),
  change("D", "docs/en/old.md"),
  change("T", "src/link.ts"),
];

// EN: The change list of `CHANGES` as the body renders it.
// RU: Список изменений `CHANGES` в том виде, в каком его выводит тело сообщения.
const LIST = [
  ".:",
  "  M README.md",
  "docs/en:",
  "  A docs/en/a.md",
  "  D docs/en/old.md",
  "src:",
  "  T src/link.ts",
].join("\n");

const FORBIDDEN = /Co-[Aa]uthored-[Bb]y:|[Gg]enerated (with|by)/m;

function withCommit(patch: Partial<GitConfig["commit"]>): GitConfig {
  return {
    ...DEFAULT_GIT_CONFIG,
    commit: { ...DEFAULT_GIT_CONFIG.commit, ...patch },
  };
}

function subjectOf(text: string): string {
  return text.split("\n")[0] ?? "";
}

describe("renderBoltStageMessage", () => {
  it("render-message-templates AC-1 the subject names the stage, the unit and the bolt and the body lists every path with its kind grouped by module", () => {
    const text = renderBoltStageMessage({
      unit: "git-cli",
      bolt: BOLT,
      stage: "implement",
      summary: "Added the renderer.",
      changes: CHANGES,
    });
    expect(text).toBe(
      `docs(git-cli): record stage implement of bolt ${BOLT}\n\nAdded the renderer.\n\n${LIST}\n`,
    );
  });

  it("render-message-templates AC-1 without a summary the body is the change list", () => {
    const text = renderBoltStageMessage({
      unit: "git-cli",
      bolt: BOLT,
      stage: "test",
      changes: CHANGES,
    });
    expect(text).toBe(
      `docs(git-cli): record stage test of bolt ${BOLT}\n\n${LIST}\n`,
    );
  });

  it("render-message-templates AC-1 property: the body contains every path of the list exactly once under its module and no other path", () => {
    const segment = fc.stringMatching(/^[a-z0-9][a-z0-9._-]{0,5}$/);
    const path = fc
      .array(segment, { minLength: 1, maxLength: 4 })
      .map((parts) => parts.join("/"));
    const sample = renderBoltStageMessage({
      unit: "u",
      bolt: "b-00000000",
      stage: "plan",
      changes: [change("A", "a/b/c.txt")],
    });
    expect(sample).toContain("a/b:\n  A a/b/c.txt");
    fc.assert(
      fc.property(
        fc.uniqueArray(
          fc.record({
            kind: fc.constantFrom<ChangeKind>("A", "M", "D", "T"),
            path,
          }),
          { selector: (item) => item.path, maxLength: 10 },
        ),
        (changes) => {
          const text = renderBoltStageMessage({
            unit: "u",
            bolt: "b-00000000",
            stage: "plan",
            changes,
          });
          const body = text.split("\n").slice(1);
          const entries = body.filter((line) => line.startsWith("  "));
          expect(entries).toHaveLength(changes.length);
          for (const item of changes) {
            const module =
              item.path.split("/").slice(0, -1).slice(0, 2).join("/") || ".";
            const header = body.indexOf(`${module}:`);
            expect(header).toBeGreaterThanOrEqual(0);
            const own = body.filter(
              (line) => line === `  ${item.kind} ${item.path}`,
            );
            expect(own).toHaveLength(1);
            expect(body.indexOf(`  ${item.kind} ${item.path}`)).toBeGreaterThan(
              header,
            );
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("renderBoltCompletionMessage", () => {
  it("render-message-templates AC-2 the subject is docs(<unit>): complete bolt <bolt-id> and the body holds the summary and the list", () => {
    const text = renderBoltCompletionMessage({
      unit: "git-cli",
      bolt: BOLT,
      summary: "All stories pass.",
      changes: CHANGES,
    });
    expect(text).toBe(
      `docs(git-cli): complete bolt ${BOLT}\n\nAll stories pass.\n\n${LIST}\n`,
    );
  });
});

describe("renderIntentStageMessage", () => {
  it.each([
    { label: "inception", stage: "inception" },
    { label: "operations", stage: "operations" },
  ])(
    "render-message-templates EC-4 the $label stage commit has the subject docs(<intent-id>): record stage <stage>",
    ({ stage }) => {
      const text = renderIntentStageMessage({
        intent: INTENT,
        stage,
        summary: "Stage artifacts.",
        changes: CHANGES,
      });
      expect(text).toBe(
        `docs(${INTENT}): record stage ${stage}\n\nStage artifacts.\n\n${LIST}\n`,
      );
    },
  );

  it("render-message-templates EC-4 the change kinds A, M, D and T are listed as given", () => {
    const text = renderIntentStageMessage({
      intent: INTENT,
      stage: "inception",
      changes: CHANGES,
    });
    for (const line of [
      "  A docs/en/a.md",
      "  M README.md",
      "  D docs/en/old.md",
      "  T src/link.ts",
    ]) {
      expect(text.split("\n")).toContain(line);
    }
  });
});

describe("renderIntegrationMessage", () => {
  it("render-message-templates AC-3 a bolt integration has the subject merge(<intent-id>): integrate bolt <bolt-id> and the paths grouped by module", () => {
    const text = renderIntegrationMessage({
      intent: INTENT,
      target: { kind: "bolt", id: BOLT },
      topic: TOPIC,
      branch: BRANCH,
      changes: CHANGES,
    });
    expect(subjectOf(text)).toBe(`merge(${INTENT}): integrate bolt ${BOLT}`);
    expect(text).toContain(`Merge ${BRANCH} into ${TOPIC}.`);
    expect(text).toContain(LIST);
    expect(text.endsWith("\n")).toBe(true);
  });

  it("render-message-templates AC-3 a stage integration has the subject merge(<intent-id>): integrate stage <stage>", () => {
    const text = renderIntegrationMessage({
      intent: INTENT,
      target: { kind: "stage", id: "inception" },
      topic: TOPIC,
      branch: `${TOPIC}--inception--${INTENT}`,
      changes: CHANGES,
    });
    expect(subjectOf(text)).toBe(`merge(${INTENT}): integrate stage inception`);
    expect(text).toContain(LIST);
  });

  it("render-message-templates EC-4 the integration record has the subject docs(<unit>): record integration of bolt <bolt-id>", () => {
    const text = renderIntegrationRecordMessage({
      intent: INTENT,
      unit: "git-cli",
      target: { kind: "bolt", id: BOLT },
      changes: [
        change("M", "memory-bank/bolts/x/bolt.md"),
        change("M", "memory-bank/intents/a/units/git-cli/construction-log.md"),
      ],
    });
    expect(subjectOf(text)).toBe(
      `docs(git-cli): record integration of bolt ${BOLT}`,
    );
    expect(text.split("\n")).toContain("  M memory-bank/bolts/x/bolt.md");
  });

  it("render-message-templates EC-4 the integration record of a stage has the subject docs(<intent-id>): record integration of stage <stage>", () => {
    const text = renderIntegrationRecordMessage({
      intent: INTENT,
      target: { kind: "stage", id: "operations" },
      changes: [change("M", "memory-bank/intents/a/requirements.md")],
    });
    expect(subjectOf(text)).toBe(
      `docs(${INTENT}): record integration of stage operations`,
    );
  });
});

describe("renderPullRequest", () => {
  it("render-message-templates AC-4 the title is the integration subject and the body has the sections Summary, Changes per module, Breaking changes and Verification", () => {
    const { title, body } = renderPullRequest({
      intent: INTENT,
      target: { kind: "bolt", id: BOLT },
      topic: TOPIC,
      branch: BRANCH,
      summary: "Adds the renderer.",
      breaking: ["The result of the template changed."],
      verification: ["npm test", "npm run lint"],
      changes: CHANGES,
    });
    expect(title).toBe(`merge(${INTENT}): integrate bolt ${BOLT}`);
    expect(body.trimEnd()).toBe(
      [
        "## Summary",
        "",
        "Adds the renderer.",
        "",
        "## Changes per module",
        "",
        LIST,
        "",
        "## Breaking changes",
        "",
        "- The result of the template changed.",
        "",
        "## Verification",
        "",
        "- npm test",
        "- npm run lint",
      ].join("\n"),
    );
  });

  it("render-message-templates EC-5 a pull request without breaking changes or verification steps has the sections with None.", () => {
    const { body } = renderPullRequest({
      intent: INTENT,
      target: { kind: "stage", id: "inception" },
      topic: TOPIC,
      branch: `${TOPIC}--inception--${INTENT}`,
      summary: "Adds stories.",
      breaking: [],
      verification: [],
      changes: CHANGES,
    });
    expect(body).toMatch(/## Breaking changes\n\nNone\.(\n|$)/);
    expect(body).toMatch(/## Verification\n\nNone\.(\n|$)/);
    expect(body).toContain("## Summary");
    expect(body).toContain("## Changes per module");
  });

  it("render-message-templates EC-5 the sections with entries do not contain None.", () => {
    const { body } = renderPullRequest({
      intent: INTENT,
      target: { kind: "bolt", id: BOLT },
      topic: TOPIC,
      branch: BRANCH,
      summary: "Adds the renderer.",
      breaking: ["Changed output."],
      verification: ["npm test"],
      changes: CHANGES,
    });
    expect(body).not.toContain("None.");
    expect(body).toMatch(/## Breaking changes\n\n- Changed output\./);
    expect(body).toMatch(/## Verification\n\n- npm test/);
  });
});

describe("validation of rendered messages", () => {
  const sampleMessages = (summary: string, changes: Change[]): string[] => [
    renderBoltStageMessage({
      unit: "git-cli",
      bolt: BOLT,
      stage: "implement",
      summary,
      changes,
    }),
    renderBoltCompletionMessage({
      unit: "git-cli",
      bolt: BOLT,
      summary,
      changes,
    }),
    renderIntentStageMessage({
      intent: INTENT,
      stage: "inception",
      summary,
      changes,
    }),
    renderIntegrationMessage({
      intent: INTENT,
      target: { kind: "bolt", id: BOLT },
      topic: TOPIC,
      branch: BRANCH,
      summary,
      changes,
    }),
    renderIntegrationMessage({
      intent: INTENT,
      target: { kind: "stage", id: "operations" },
      topic: TOPIC,
      branch: `${TOPIC}--operations--${INTENT}`,
      summary,
      changes,
    }),
    renderIntegrationRecordMessage({
      intent: INTENT,
      unit: "git-cli",
      target: { kind: "bolt", id: BOLT },
      summary,
      changes,
    }),
    renderIntegrationRecordMessage({
      intent: INTENT,
      target: { kind: "stage", id: "inception" },
      summary,
      changes,
    }),
  ];

  it("render-message-templates AC-5 every message of the templates passes validateCommitMessage with the default rules", () => {
    for (const text of sampleMessages("Short summary.", CHANGES)) {
      expect(validateCommitMessage(text, DEFAULT_GIT_CONFIG)).toEqual({
        ok: true,
        problems: [],
      });
      expect(assertValidMessage(text, DEFAULT_GIT_CONFIG)).toBe(text);
    }
    const { title } = renderPullRequest({
      intent: INTENT,
      target: { kind: "bolt", id: BOLT },
      topic: TOPIC,
      branch: BRANCH,
      summary: "Short summary.",
      breaking: [],
      verification: [],
      changes: CHANGES,
    });
    expect(validateCommitMessage(title, DEFAULT_GIT_CONFIG).ok).toBe(true);
  });

  it("render-message-templates AC-5 property: any summary and path list without a forbidden pattern gives messages that pass the default rules", () => {
    const concrete = sampleMessages("x", [change("A", "a b\nc")]);
    expect(
      validateCommitMessage(concrete[0] ?? "", DEFAULT_GIT_CONFIG).ok,
    ).toBe(true);
    fc.assert(
      fc.property(
        fc.string({ maxLength: 60 }).filter((text) => !FORBIDDEN.test(text)),
        fc.array(
          fc.record({
            kind: fc.constantFrom<ChangeKind>("A", "M", "D", "T"),
            path: fc
              .string({ minLength: 1, maxLength: 20 })
              .filter((text) => !text.includes("\0") && !FORBIDDEN.test(text)),
          }),
          { maxLength: 6 },
        ),
        (summary, changes) => {
          for (const text of sampleMessages(summary, changes)) {
            const result = validateCommitMessage(text, DEFAULT_GIT_CONFIG);
            expect(result.problems).toEqual([]);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("render-message-templates AC-7 a long multi-line summary is contained unchanged in every message", () => {
    const summary = `${"first line of a long summary ".repeat(400)}\n\nsecond paragraph\n# line with a hash\n${"x".repeat(20_000)}`;
    for (const text of sampleMessages(`  ${summary}\n\n`, CHANGES)) {
      expect(text).toContain(summary);
    }
  });

  it("render-message-templates AC-7 property: the trimmed summary is contained in every message", () => {
    const concrete = sampleMessages("  kept  ", CHANGES);
    expect(concrete[0]).toContain("kept");
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 300 }), (summary) => {
        for (const text of sampleMessages(summary, CHANGES)) {
          expect(text).toContain(summary.trim());
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe("assertValidMessage", () => {
  const problemsOf = (text: string, config: GitConfig): string[] =>
    validateCommitMessage(text, config).problems;

  it.each([
    {
      label: "a summary that matches a forbidden pattern",
      text: "docs(x): record stage plan\n\n" + CO_AUTHORED + ": someone\n",
      config: DEFAULT_GIT_CONFIG,
    },
    {
      label: "a type that is missing from commit.types",
      text: "docs(x): record stage plan\n\nbody\n",
      config: withCommit({ types: ["feat", "fix"] }),
    },
    {
      label: "an empty body with commit.body_required",
      text: "docs(x): record stage plan\n",
      config: withCommit({ body_required: true }),
    },
    {
      label: "several problems at once",
      text: "docs(x): " + GENERATED + " by a tool\n",
      config: withCommit({ types: ["feat"], body_required: true }),
    },
  ])(
    "render-message-templates EC-3 $label is refused with exit 3 and every problem of validateCommitMessage",
    ({ text, config }) => {
      const problems = problemsOf(text, config);
      expect(problems.length).toBeGreaterThan(0);
      let thrown: unknown;
      try {
        assertValidMessage(text, config);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(RefusalError);
      expect((thrown as RefusalError).exitCode).toBe(3);
      for (const problem of problems) {
        expect((thrown as RefusalError).message).toContain(problem);
      }
    },
  );

  it("render-message-templates EC-3 a valid message is returned unchanged", () => {
    const text = "docs(x): record stage plan\n\nbody\n";
    expect(assertValidMessage(text, DEFAULT_GIT_CONFIG)).toBe(text);
  });
});
