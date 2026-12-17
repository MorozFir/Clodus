// EN: Push-mr commands whose command path, action or `--confirm` word comes from an expansion (story
// EN: expanded-push-mr-words-denied): the hook denies them at every level and for every caller, while literal lines keep
// EN: their decisions. The caller and the environment of the hook are passed explicitly, never read from the process.
// RU: Команды push-mr, путь команды, действие или слово `--confirm` которых получаются подстановкой (история
// RU: expanded-push-mr-words-denied): хук запрещает их на любом уровне и для любого вызывающего, а литеральные строки
// RU: сохраняют свои решения. Вызывающий и окружение хука передаются явно и никогда не читаются из процесса.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import type { AutonomyLevel } from "../autonomy/rules.js";
import { cleanupTempDirs, gitSync, makeRepo } from "../shared/test-helpers.js";
import { preToolUse } from "./pre-tool-use.js";
import { NOW, bashTool } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const INTENT = "demo-publish-1a2b3c4d";
const LEVELS: readonly AutonomyLevel[] = [
  "supervised",
  "assisted",
  "autonomous",
];

type Vars = Readonly<Record<string, string | undefined>>;

interface CallerSetup {
  readonly name: "main" | "worker" | "role";
  readonly agentId: string | undefined;
  readonly vars: Vars;
}

const CALLERS: readonly CallerSetup[] = [
  { name: "main", agentId: undefined, vars: {} },
  { name: "worker", agentId: undefined, vars: { AIDLC_ROLE: "implementer" } },
  { name: "role", agentId: "a-1", vars: {} },
];
const MAIN = CALLERS[0] as CallerSetup;

// EN: Lines whose push-mr word is produced by an expansion: `$VAR`, `${VAR}`, command substitution, backticks, globs
// EN: and brace expansion, in the command path, the action and the `--confirm` position of the three tools.
// RU: Строки, слово push-mr которых получается подстановкой: `$VAR`, `${VAR}`, подстановка команды, обратные кавычки,
// RU: шаблоны и раскрытие фигурных скобок, в пути команды, действии и позиции `--confirm` трех инструментов.
const EXPANDED: readonly string[] = [
  `aidlc-git pr "$M" --intent ${INTENT} --confirm`,
  `aidlc-git pr "\${M}" --intent ${INTENT} --confirm`,
  `aidlc-git "$P" merge --intent ${INTENT} --confirm`,
  `aidlc-git $(printf publish) --intent ${INTENT} --confirm`,
  `aidlc-git \`printf publish\` --intent ${INTENT} --confirm`,
  `aidlc-git pub* --intent ${INTENT} --confirm`,
  `aidlc-git pr merg? --intent ${INTENT} --confirm`,
  `aidlc-git publish --intent ${INTENT} "$C"`,
  `aidlc-git pr merge --intent ${INTENT} \${C}`,
  `aidlc-git pr merge --intent ${INTENT} \`printf -- --confirm\``,
  `aidlc-git publish --intent "$ID"`,
  `node integrations/specsmd/dist/bin/aidlc-git.js pr "$M" --intent ${INTENT} --confirm`,
  `gh pr "$A" 12`,
  `gh pr "\${A}" 12`,
  `gh "$G" merge 12`,
  `gh pr $(printf merge) 12`,
  `gh pr \`printf create\` --base dev --title demo --body text`,
  `gh pr mer[g]e 12`,
  `gh pr {merge,view} 12`,
  `glab mr $A`,
  `glab mr \${A} 12`,
  `glab "$G" merge 12`,
  `glab mr cr*ate --target-branch dev --title demo`,
];

// EN: The four examples of the story.
// RU: Четыре примера из истории.
const EXAMPLES: readonly string[] = [
  `M=merge; aidlc-git pr "$M" --intent ${INTENT} --confirm`,
  `aidlc-git publish --intent ${INTENT} "$C"`,
  `gh pr "$A" 12`,
  `glab mr $A`,
];

// EN: Literal lines and an expanded counterpart of each: the literal line keeps its decision, the counterpart is denied.
// RU: Литеральные строки и подставляемый двойник каждой: литеральная строка сохраняет решение, двойник запрещен.
const LITERAL_PAIRS: readonly { literal: string; expanded: string }[] = [
  { literal: `gh pr view "$N"`, expanded: `gh pr "$A" "$N"` },
  { literal: `gh api "repos/$R/pulls"`, expanded: `gh "$G" merge 12` },
  { literal: `glab mr view $N`, expanded: `glab mr $A $N` },
  { literal: `gh pr list --author "$U"`, expanded: `gh pr $(printf merge) 12` },
  {
    literal: `aidlc-git publish --intent ${INTENT}`,
    expanded: `aidlc-git publish --intent ${INTENT} "$C"`,
  },
  {
    literal: `aidlc-git pr merge --intent ${INTENT}`,
    expanded: `aidlc-git pr "$M" --intent ${INTENT} --confirm`,
  },
];

// EN: The two delegated literal forms: allowed to the main session at level autonomous only.
// RU: Две делегируемые литеральные формы: разрешены основной сессии только на уровне autonomous.
const DELEGATED: readonly string[] = [
  `aidlc-git publish --intent ${INTENT} --confirm`,
  `aidlc-git pr merge --intent ${INTENT} --confirm`,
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

// EN: A repository on the topic branch `feature/x` whose intent targets `dev` at the given level.
// RU: Репозиторий на тематической ветке `feature/x`, намерение которого нацелено на `dev` на заданном уровне.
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
  const decision = await preToolUse(
    bashTool(root, line, { agentId: setup.agentId }),
    {
      stderr: () => undefined,
      now: () => NOW,
      lockTimeoutMs: 400,
      vars: setup.vars,
    },
  );
  return decision.kind;
}

describe("expanded push-mr words are denied by the hook", () => {
  for (const level of LEVELS) {
    it(`expanded-push-mr-words-denied AC-1 every caller is denied every expanded push-mr word at level ${level}`, async () => {
      // EN: Arrange: one repository at the level.
      // RU: Подготовка: один репозиторий на уровне.
      const root = makeProject(level);
      for (const setup of CALLERS) {
        for (const line of EXPANDED) {
          // EN: Act: the hook decision for the caller.
          // RU: Действие: решение хука для вызывающего.
          const kind = await hookKind(root, setup, line);

          // EN: Assert: the line is denied.
          // RU: Проверка: строка запрещена.
          expect(kind, `${level} ${setup.name}: ${line}`).toBe("deny");
        }
      }
    }, 120_000);
  }

  it("expanded-push-mr-words-denied AC-2 the four examples of the story are denied at every level for every caller", async () => {
    for (const level of LEVELS) {
      const root = makeProject(level);
      for (const setup of CALLERS) {
        for (const line of EXAMPLES) {
          const kind = await hookKind(root, setup, line);
          expect(kind, `${level} ${setup.name}: ${line}`).toBe("deny");
        }
      }
    }
  }, 120_000);

  it("expanded-push-mr-words-denied AC-4 literal lines keep their decisions while their expanded counterparts are denied", async () => {
    // EN: Arrange: one repository per level, the main session.
    // RU: Подготовка: один репозиторий на уровень, основная сессия.
    const roots = LEVELS.map((level) => ({ level, root: makeProject(level) }));

    // EN: Act and assert: every literal line stays allowed at every level.
    // RU: Действие и проверка: каждая литеральная строка остается разрешенной на любом уровне.
    for (const { level, root } of roots) {
      for (const pair of LITERAL_PAIRS) {
        const literal = await hookKind(root, MAIN, pair.literal);
        expect(literal, `${level} literal: ${pair.literal}`).toBe("allow");
      }
    }
    // EN: Act and assert: every expanded counterpart is denied at every level.
    // RU: Действие и проверка: каждый подставляемый двойник запрещен на любом уровне.
    for (const { level, root } of roots) {
      for (const pair of LITERAL_PAIRS) {
        const expanded = await hookKind(root, MAIN, pair.expanded);
        expect(expanded, `${level} expanded: ${pair.expanded}`).toBe("deny");
      }
    }
  }, 120_000);

  it("expanded-push-mr-words-denied AC-4 the delegated literal forms keep their level decision while an expanded confirm word is denied at every level", async () => {
    const roots = LEVELS.map((level) => ({ level, root: makeProject(level) }));
    // EN: The literal forms: allowed only at level autonomous.
    // RU: Литеральные формы: разрешены только на уровне autonomous.
    for (const { level, root } of roots) {
      for (const line of DELEGATED) {
        const literal = await hookKind(root, MAIN, line);
        expect(literal, `${level} literal: ${line}`).toBe(
          level === "autonomous" ? "allow" : "deny",
        );
      }
    }
    // EN: The same forms with the confirm word from a variable: denied at every level.
    // RU: Те же формы со словом подтверждения из переменной: запрещены на любом уровне.
    for (const { level, root } of roots) {
      for (const line of DELEGATED) {
        const expandedLine = line.replace("--confirm", '"$C"');
        const expanded = await hookKind(root, MAIN, expandedLine);
        expect(expanded, `${level} expanded: ${expandedLine}`).toBe("deny");
      }
    }
  }, 120_000);
});
