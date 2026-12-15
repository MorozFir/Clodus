// EN: Parity of the hook and `aidlc-run decide-allowed` for push-mr lines whose command path, action or `--confirm` word
// EN: comes from an expansion (story expanded-push-mr-words-denied): the hook denies and decide-allowed answers `human`
// EN: with kind push-mr. The caller environment is passed explicitly to both, never read from the process.
// RU: Согласованность хука и `aidlc-run decide-allowed` для строк push-mr, путь команды, действие или слово `--confirm`
// RU: которых получаются подстановкой (история expanded-push-mr-words-denied): хук запрещает, а decide-allowed отвечает
// RU: `human` с видом push-mr. Окружение вызывающего передается обоим явно и никогда не читается из процесса.
import { realpathSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import { preToolUse } from "../hook/pre-tool-use.js";
import { NOW, bashTool } from "../hook/test-helpers.js";
import { cleanupTempDirs, gitSync, makeRepo } from "../shared/test-helpers.js";
import { runDecideAllowedCommand } from "./commands.js";
import {
  classifyPublishInvocation,
  decidePublish,
  invocationOfWords,
} from "./publish-policy.js";
import type { AutonomyLevel } from "./rules.js";

afterEach(cleanupTempDirs);

const INTENT = "demo-publish-1a2b3c4d";
const LEVELS: readonly AutonomyLevel[] = [
  "supervised",
  "assisted",
  "autonomous",
];
const UNREADABLE = "unreadable push-mr command";

type Vars = Readonly<Record<string, string | undefined>>;

interface CallerSetup {
  readonly name: "main" | "worker";
  readonly vars: Vars;
}

const CALLERS: readonly CallerSetup[] = [
  { name: "main", vars: {} },
  { name: "worker", vars: { AIDLC_ROLE: "implementer" } },
];

// EN: The four examples of the story and further expansion forms in the three tools.
// RU: Четыре примера из истории и другие формы подстановки в трех инструментах.
const LINES: readonly string[] = [
  `M=merge; aidlc-git pr "$M" --intent ${INTENT} --confirm`,
  `aidlc-git publish --intent ${INTENT} "$C"`,
  `gh pr "$A" 12`,
  `glab mr $A`,
  `aidlc-git "$P" merge --intent ${INTENT} --confirm`,
  `aidlc-git pr merge --intent ${INTENT} \`printf -- --confirm\``,
  `aidlc-git pub* --intent ${INTENT} --confirm`,
  `gh pr $(printf merge) 12`,
  `gh "\${G}" merge 12`,
  `glab mr mer[g]e 12`,
];

// EN: Expansion forms of one word and line templates placing it in the command path, the action or the confirm word.
// RU: Формы подстановки одного слова и шаблоны строк, ставящие его в путь команды, действие или слово подтверждения.
const EXPANSIONS: readonly string[] = [
  '"$W"',
  "$W",
  '"${W}"',
  "$(printf merge)",
  "`printf merge`",
  "mer*e",
  "m?rge",
  "mer[g]e",
  "{merge,view}",
];
const TEMPLATES: readonly ((word: string) => string)[] = [
  (word) => `gh pr ${word} 12`,
  (word) => `gh ${word} merge 12`,
  (word) => `glab mr ${word} 12`,
  (word) => `glab ${word} merge 12`,
  (word) => `aidlc-git pr ${word} --intent ${INTENT} --confirm`,
  (word) => `aidlc-git ${word} --intent ${INTENT} --confirm`,
  (word) => `aidlc-git publish --intent ${INTENT} ${word}`,
  (word) => `aidlc-git pr merge --intent ${INTENT} ${word}`,
];

function requirements(level: AutonomyLevel): string {
  return [
    "---",
    "git:",
    "  schema: aidlc-git-state/v2",
    "  topic_branch: feature/x",
    "  target_branch: dev",
    `intent: ${INTENT}`,
    "phase: construction",
    `autonomy: ${level}`,
    "---",
    "",
    "# Requirements",
    "",
  ].join("\n");
}

function makeProject(level: AutonomyLevel): string {
  const root = realpathSync(
    makeRepo({
      [`memory-bank/intents/${INTENT}/requirements.md`]: requirements(level),
    }),
  );
  gitSync(root, "checkout", "-q", "-b", "feature/x");
  return root;
}

async function hookKind(
  root: string,
  setup: CallerSetup,
  line: string,
): Promise<string> {
  const decision = await preToolUse(bashTool(root, line), {
    stderr: () => undefined,
    now: () => NOW,
    lockTimeoutMs: 400,
    vars: setup.vars,
  });
  return decision.kind;
}

async function decideAllowed(
  root: string,
  setup: CallerSetup,
  line: string,
): Promise<{ exitCode: number; kind: unknown; decision: unknown }> {
  const result = await runDecideAllowedCommand(
    ["--intent", INTENT, "--command", line, "--json"],
    { root, env: setup.vars, now: () => "2026-12-16T09:00:00Z" },
  );
  if (result.exitCode !== 0) {
    return { exitCode: result.exitCode, kind: null, decision: null };
  }
  const json = JSON.parse(result.stdout) as Record<string, unknown>;
  return {
    exitCode: result.exitCode,
    kind: json["kind"],
    decision: json["decision"],
  };
}

describe("push-mr parity of the hook and decide-allowed for expanded words", () => {
  it("expanded-push-mr-words-denied AC-3 decide-allowed answers human with kind push-mr for every listed line where the hook denies", async () => {
    for (const level of LEVELS) {
      // EN: Arrange: one repository per level, shared by the hook and decide-allowed.
      // RU: Подготовка: один репозиторий на уровень, общий для хука и decide-allowed.
      const root = makeProject(level);
      for (const setup of CALLERS) {
        for (const line of LINES) {
          const label = `${level} ${setup.name}: ${line}`;

          // EN: Act: the hook and decide-allowed for the same line.
          // RU: Действие: хук и decide-allowed для одной и той же строки.
          const kind = await hookKind(root, setup, line);
          const answer = await decideAllowed(root, setup, line);

          // EN: Assert: deny and `human` with kind push-mr.
          // RU: Проверка: запрет и `human` с видом push-mr.
          expect(kind, `hook ${label}`).toBe("deny");
          expect(answer, `decide-allowed ${label}`).toEqual({
            exitCode: 0,
            kind: "push-mr",
            decision: "human",
          });
        }
      }
    }
  }, 180_000);

  it("expanded-push-mr-words-denied AC-3 property: for any level, caller and expanded push-mr word the hook denies and decide-allowed answers human", async () => {
    // EN: Arrange: one repository per level, created once for all runs.
    // RU: Подготовка: один репозиторий на уровень, создается один раз для всех прогонов.
    const roots = new Map<AutonomyLevel, string>(
      LEVELS.map((level) => [level, makeProject(level)]),
    );
    await assertProperty(
      fc.asyncProperty(
        fc.constantFrom(...LEVELS),
        fc.constantFrom(...CALLERS),
        fc.constantFrom(...TEMPLATES),
        fc.constantFrom(...EXPANSIONS),
        async (level, setup, template, word) => {
          const root = roots.get(level) ?? "";
          const line = template(word);
          const label = `${level} ${setup.name}: ${line}`;

          const kind = await hookKind(root, setup, line);
          const answer = await decideAllowed(root, setup, line);

          expect(kind, `hook ${label}`).toBe("deny");
          expect(answer, `decide-allowed ${label}`).toEqual({
            exitCode: 0,
            kind: "push-mr",
            decision: "human",
          });
        },
      ),
      { numRuns: 60 },
    );
  }, 180_000);

  it("expanded-push-mr-words-denied AC-1 classifyPublishInvocation names an expanded command path, action or confirm word unreadable push-mr command and keeps literal names", () => {
    // EN: Arrange: expanded words as the parser leaves them and literal invocations with their current names.
    // RU: Подготовка: подставляемые слова в том виде, в каком их оставляет разбор, и литеральные вызовы с текущими именами.
    const expanded: readonly (readonly string[])[] = [
      ["aidlc-git", "pr", "$M", "--intent", INTENT, "--confirm"],
      ["aidlc-git", "$P", "merge", "--intent", INTENT, "--confirm"],
      ["aidlc-git", "publish", "--intent", INTENT, "$C"],
      ["aidlc-git", "pub*", "--intent", INTENT, "--confirm"],
      ["gh", "pr", "$A", "12"],
      ["gh", "${G}", "merge", "12"],
      ["glab", "mr", "$A"],
      ["glab", "mr", "mer[g]e", "12"],
    ];
    const literal: readonly { words: readonly string[]; name: string | null }[] =
      [
        {
          words: ["aidlc-git", "publish", "--intent", INTENT, "--confirm"],
          name: "aidlc-git publish --confirm",
        },
        {
          words: ["aidlc-git", "pr", "merge", "--intent", INTENT, "--confirm"],
          name: "aidlc-git pr merge --confirm",
        },
        { words: ["aidlc-git", "publish", "--intent", INTENT], name: null },
        { words: ["gh", "pr", "merge", "12"], name: "gh pr merge" },
        { words: ["gh", "pr", "view", "$N"], name: null },
        { words: ["gh", "api", "repos/$R"], name: null },
        { words: ["glab", "mr", "create"], name: "glab mr create" },
        { words: ["git", "push", "origin", "feature/x"], name: "git push" },
      ];

    for (const words of expanded) {
      // EN: Act and assert: an expanded word gives the unreadable result.
      // RU: Действие и проверка: подставляемое слово дает результат unreadable.
      const invocation = invocationOfWords(words);
      expect(invocation, words.join(" ")).not.toBeNull();
      if (invocation !== null) {
        expect(classifyPublishInvocation(invocation), words.join(" ")).toBe(
          UNREADABLE,
        );
      }
    }
    for (const item of literal) {
      const invocation = invocationOfWords(item.words);
      expect(invocation, item.words.join(" ")).not.toBeNull();
      if (invocation !== null) {
        expect(classifyPublishInvocation(invocation), item.words.join(" ")).toBe(
          item.name,
        );
      }
    }
  });

  it("expanded-push-mr-words-denied AC-1 decidePublish keeps an unreadable push-mr command with the human for the main session at level autonomous", async () => {
    // EN: Arrange: an intent at level autonomous with an allowed target.
    // RU: Подготовка: намерение на уровне autonomous с допустимой целью.
    const root = makeProject("autonomous");
    const words = ["aidlc-git", "pr", "$M", "--intent", INTENT, "--confirm"];
    const invocation = invocationOfWords(words);
    expect(invocation).not.toBeNull();
    if (invocation === null) {
      return;
    }

    // EN: Act: the decision for the main session.
    // RU: Действие: решение для основной сессии.
    const decision = await decidePublish({
      root,
      caller: "main",
      invocation,
      intent: INTENT,
    });

    // EN: Assert: not allowed, rule of the human, the classification of the invocation is unreadable.
    // RU: Проверка: не разрешено, правило человека, классификация вызова - unreadable.
    expect(decision.allowed).toBe(false);
    expect(decision.rule).toBe("always-human.push-mr");
    expect(classifyPublishInvocation(invocation)).toBe(UNREADABLE);
  });
});
