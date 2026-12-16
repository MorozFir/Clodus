// EN: Tests of rule human-only for the intent commands `aidlc-git publish --intent <id> --confirm` and
// EN: `aidlc-git pr merge --intent <id> --confirm`: allowed for the main session of an intent at level `autonomous` with
// EN: an allowed target, denied otherwise. Every test runs `checkGit` against a real temporary repository.
// RU: Тесты правила human-only для команд намерения `aidlc-git publish --intent <id> --confirm` и
// RU: `aidlc-git pr merge --intent <id> --confirm`: разрешены основной сессии намерения уровня `autonomous` с допустимой
// RU: целью, иначе запрещены. Каждый тест запускает `checkGit` на реальном временном репозитории.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync, makeRepo } from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

afterEach(cleanupTempDirs);

const INTENT = "demo-publish-1a2b3c4d";
const LEVELS = ["supervised", "assisted", "autonomous"] as const;

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const ROLE_RUN: Caller = { agentId: "a-1", role: null };
const VERIFIER: Caller = { agentId: "a-2", role: "security" };
const NO_VARS: Readonly<Record<string, string | undefined>> = {};
const WORKER_VARS: Readonly<Record<string, string | undefined>> = {
  AIDLC_ROLE: "implementer",
};

const PUBLISH = `aidlc-git publish --intent ${INTENT} --confirm`;
const MERGE = `aidlc-git pr merge --intent ${INTENT} --confirm`;
const COMMANDS = [PUBLISH, MERGE];

// EN: Launcher forms of aidlc-git that the hook recognises: bare, path, `node`/`nodejs` with the script, `.ts` script.
// RU: Формы запуска aidlc-git, которые распознает хук: голое имя, путь, `node`/`nodejs` со скриптом, скрипт `.ts`.
const LAUNCHERS = [
  "aidlc-git",
  "/opt/clodus/bin/aidlc-git",
  "integrations/specsmd/bin/aidlc-git",
  "node dist/bin/aidlc-git.js",
  "nodejs /opt/clodus/dist/bin/aidlc-git.js",
  "aidlc-git.ts",
];

function requirements(level: string | null, target: string): string {
  return [
    "---",
    "git:",
    "  schema: aidlc-git-state/v2",
    "  topic_branch: feature/x",
    `  target_branch: ${target}`,
    `intent: ${INTENT}`,
    "phase: construction",
    ...(level === null ? [] : [`autonomy: ${level}`]),
    "---",
    "",
    "# Requirements",
    "",
  ].join("\n");
}

// EN: A repository on `feature/x`; the intent is written when `level` is not `undefined`.
// RU: Репозиторий на ветке `feature/x`; намерение записывается, если `level` не `undefined`.
function makeProject(
  level: string | null | undefined,
  target = "dev",
  files: Record<string, string> = {},
): string {
  const root = realpathSync(
    makeRepo({
      ...(level === undefined
        ? {}
        : {
            [`memory-bank/intents/${INTENT}/requirements.md`]: requirements(
              level,
              target,
            ),
          }),
      ...files,
    }),
  );
  gitSync(root, "checkout", "-q", "-b", "feature/x");
  return root;
}

async function decide(
  root: string,
  command: string,
  caller: Caller = MAIN_SESSION,
  vars: Readonly<Record<string, string | undefined>> = NO_VARS,
): Promise<string> {
  const result = await checkGit(command, { root, cwd: root, caller, vars });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

// EN: `allow`, the rule id of a deny reason `git guard [<id>]: ...`, or `deny?` for other denials.
// RU: `allow`, идентификатор правила из причины `git guard [<id>]: ...` или `deny?` для прочих отказов.
function summary(decision: string): string {
  if (decision === "allow") {
    return "allow";
  }
  const match = /^deny: git guard \[([a-z-]+)\]:/.exec(decision);
  return match === null ? "deny?" : (match[1] ?? "deny?");
}

describe("autonomous publish: allowed forms (autonomous-publish-allowed AC-1)", () => {
  it("autonomous-publish-allowed AC-1 allows publish and pr merge at autonomous in every launcher form", async () => {
    // EN: Arrange: intent at level autonomous with target dev.
    // RU: Подготовка: намерение уровня autonomous с целью dev.
    const root = makeProject("autonomous");
    const lines = LAUNCHERS.flatMap((launcher) => [
      `${launcher} publish --intent ${INTENT} --confirm`,
      `${launcher} pr merge --intent ${INTENT} --confirm`,
    ]);

    // EN: Act and assert: every form is allowed for the main session, also under the coordinator role.
    // RU: Действие и проверка: каждая форма разрешена основной сессии, в том числе под ролью координатора.
    for (const line of lines) {
      expect(await decide(root, line), line).toBe("allow");
      expect(
        await decide(root, line, MAIN_SESSION, { AIDLC_ROLE: "coordinator" }),
        line,
      ).toBe("allow");
    }
  });
});

describe("autonomous publish: lower levels (autonomous-publish-allowed AC-2)", () => {
  it("autonomous-publish-allowed AC-2 denies at supervised and assisted with the level sentence", async () => {
    for (const level of ["supervised", "assisted"]) {
      const root = makeProject(level);
      for (const command of COMMANDS) {
        const decision = await decide(root, command);

        expect(summary(decision), `${level} ${command}`).toBe("human-only");
        expect(decision, `${level} ${command}`).toContain(`! ${command}`);
        expect(decision, `${level} ${command}`).toContain("autonomous");
        expect(decision, `${level} ${command}`).not.toContain("role run");
      }
    }
  });
});

describe("autonomous publish: role runs and workers (autonomous-publish-allowed AC-3)", () => {
  it("autonomous-publish-allowed AC-3 denies a role run and a worker at every level", async () => {
    for (const level of LEVELS) {
      const root = makeProject(level);
      for (const command of COMMANDS) {
        const callers: readonly {
          label: string;
          caller: Caller;
          vars: Readonly<Record<string, string | undefined>>;
        }[] = [
          { label: "role run", caller: ROLE_RUN, vars: NO_VARS },
          { label: "verifier", caller: VERIFIER, vars: NO_VARS },
          { label: "worker role", caller: MAIN_SESSION, vars: WORKER_VARS },
        ];
        for (const { label, caller, vars } of callers) {
          const decision = await decide(root, command, caller, vars);

          expect(summary(decision), `${level} ${label} ${command}`).toBe(
            "human-only",
          );
          expect(decision, `${level} ${label} ${command}`).toContain(
            "role run",
          );
        }
      }
      // EN: Control: the main session at autonomous is allowed the same commands in the same project.
      // RU: Контроль: основной сессии на уровне autonomous те же команды в том же проекте разрешены.
      if (level === "autonomous") {
        for (const command of COMMANDS) {
          expect(await decide(root, command), command).toBe("allow");
        }
      }
    }
  });
});

describe("autonomous publish: release and hotfix (autonomous-publish-allowed AC-4)", () => {
  it("autonomous-publish-allowed AC-4 denies release and hotfix publish at every level", async () => {
    const lines = [
      "aidlc-git publish --release 1.2.0 --confirm",
      "aidlc-git publish --hotfix fix-login --confirm",
      "node dist/bin/aidlc-git.js publish --release 1.2.0 --confirm",
      `aidlc-git publish --intent ${INTENT} --release 1.2.0 --confirm`,
      `aidlc-git publish --intent ${INTENT} --hotfix fix-login --confirm`,
    ];
    for (const level of LEVELS) {
      const root = makeProject(level);
      for (const line of lines) {
        expect(summary(await decide(root, line)), `${level} ${line}`).toBe(
          "human-only",
        );
      }
      // EN: Control: the intent publish in the same project is allowed at autonomous.
      // RU: Контроль: публикация намерения в том же проекте разрешена на уровне autonomous.
      if (level === "autonomous") {
        expect(await decide(root, PUBLISH)).toBe("allow");
      }
    }
  });
});

describe("autonomous publish: intent value and command count (autonomous-publish-allowed AC-5)", () => {
  it("autonomous-publish-allowed AC-5 denies a non-static, repeated or missing intent and several commands", async () => {
    const root = makeProject("autonomous");
    const lines = [
      'aidlc-git publish --intent "$INTENT_ID" --confirm',
      "aidlc-git publish --intent $INTENT_ID --confirm",
      "aidlc-git publish --intent $(cat intent.txt) --confirm",
      "aidlc-git pr merge --intent `cat intent.txt` --confirm",
      `aidlc-git publish --intent ${INTENT} --intent ${INTENT} --confirm`,
      `aidlc-git pr merge --intent ${INTENT} --intent other-intent-1a2b3c4d --confirm`,
      "aidlc-git publish --confirm",
      "aidlc-git pr merge --confirm",
      `${PUBLISH} && ${MERGE}`,
      `${PUBLISH}; ${PUBLISH}`,
      `${MERGE} || ${MERGE}`,
    ];

    // EN: Control: each single static command is allowed in this project.
    // RU: Контроль: каждая одиночная статическая команда в этом проекте разрешена.
    for (const command of COMMANDS) {
      expect(await decide(root, command), command).toBe("allow");
    }
    for (const line of lines) {
      expect(summary(await decide(root, line)), line).not.toBe("allow");
    }
  });
});

describe("autonomous publish: unreadable level (autonomous-publish-allowed AC-6)", () => {
  it("autonomous-publish-allowed AC-6 denies an unreadable level and names the reason", async () => {
    // EN: The intent directory does not exist: the reason names the missing intent directory.
    // RU: Каталога намерения нет: причина называет отсутствующий каталог намерения.
    const missing = makeProject(undefined);
    for (const command of COMMANDS) {
      const decision = await decide(missing, command);

      expect(summary(decision), command).toBe("human-only");
      expect(decision, command).toContain(`memory-bank/intents/${INTENT}`);
    }
    // EN: The `autonomy:` key holds no level: the reason names the key and its value.
    // RU: Ключ `autonomy:` не содержит уровня: причина называет ключ и его значение.
    const invalid = makeProject("turbo");
    for (const command of COMMANDS) {
      const decision = await decide(invalid, command);

      expect(summary(decision), command).toBe("human-only");
      expect(decision, command).toContain("autonomy");
      expect(decision, command).toContain("turbo");
    }
  });
});
