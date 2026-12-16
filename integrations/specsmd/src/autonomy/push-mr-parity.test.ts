// EN: Parity of the hook rule human-only and `aidlc-run decide-allowed` for decision kind push-mr: over level x caller x
// EN: command x target the hook denies exactly when decide-allowed answers `human`. Both run on the same repository.
// RU: Согласованность правила хука human-only и `aidlc-run decide-allowed` для вида решения push-mr: по уровню x
// RU: вызывающему x команде x цели хук запрещает ровно тогда, когда decide-allowed отвечает `human`. Оба работают на
// RU: одном и том же репозитории.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { checkGit } from "../hook/git-rules.js";
import type { Caller } from "../hook/path-rules.js";
import { cleanupTempDirs, gitSync, makeRepo } from "../shared/test-helpers.js";
import { runDecideAllowedCommand } from "./commands.js";
import type { AutonomyLevel } from "./rules.js";

afterEach(cleanupTempDirs);

const INTENT = "demo-publish-1a2b3c4d";
const LEVELS: readonly AutonomyLevel[] = [
  "supervised",
  "assisted",
  "autonomous",
];
// EN: Targets: the configured target, a protected branch other than it, a non-protected branch.
// RU: Цели: настроенная цель, другая защищенная ветка, незащищенная ветка.
const TARGETS = ["dev", "main", "feature/umbrella"] as const;
const ALLOWED_TARGETS: readonly string[] = ["dev", "feature/umbrella"];

const DELEGATED: readonly string[] = [
  `aidlc-git publish --intent ${INTENT} --confirm`,
  `aidlc-git pr merge --intent ${INTENT} --confirm`,
];
const COMMANDS: readonly string[] = [
  ...DELEGATED,
  "git push origin feature/x",
  "gh pr create --base dev --title demo --body text",
  "gh pr merge 12 --merge",
  "glab mr create --target-branch dev --title demo",
  "glab mr merge 12",
];

type CallerName = "main" | "worker" | "role";

interface CallerSetup {
  readonly name: CallerName;
  readonly caller: Caller;
  readonly vars: Readonly<Record<string, string | undefined>>;
}

const CALLERS: readonly CallerSetup[] = [
  { name: "main", caller: { agentId: undefined, role: null }, vars: {} },
  {
    name: "worker",
    caller: { agentId: undefined, role: null },
    vars: { AIDLC_ROLE: "implementer" },
  },
  { name: "role", caller: { agentId: "a-1", role: null }, vars: {} },
];

function requirements(level: AutonomyLevel, target: string): string {
  return [
    "---",
    "git:",
    "  schema: aidlc-git-state/v2",
    "  topic_branch: feature/x",
    `  target_branch: ${target}`,
    `intent: ${INTENT}`,
    "phase: construction",
    `autonomy: ${level}`,
    "---",
    "",
    "# Requirements",
    "",
  ].join("\n");
}

function makeProject(level: AutonomyLevel, target: string): string {
  const root = realpathSync(
    makeRepo({
      [`memory-bank/intents/${INTENT}/requirements.md`]: requirements(
        level,
        target,
      ),
    }),
  );
  gitSync(root, "checkout", "-q", "-b", "feature/x");
  return root;
}

// EN: Expected answer from the stories: delegated only at autonomous, from the main session, for the two intent
// EN: commands and an allowed target.
// RU: Ожидаемый ответ по историям: делегируется только на autonomous, из основной сессии, для двух команд намерения
// RU: и допустимой цели.
function expectedAllowed(
  level: AutonomyLevel,
  caller: CallerName,
  command: string,
  target: string,
): boolean {
  return (
    level === "autonomous" &&
    caller === "main" &&
    DELEGATED.includes(command) &&
    ALLOWED_TARGETS.includes(target)
  );
}

async function hookAllows(
  root: string,
  setup: CallerSetup,
  command: string,
): Promise<boolean> {
  const result = await checkGit(command, {
    root,
    cwd: root,
    caller: setup.caller,
    vars: setup.vars,
  });
  return result.kind === "allow";
}

async function decideAllowedAnswer(
  root: string,
  setup: CallerSetup,
  command: string,
): Promise<string> {
  const result = await runDecideAllowedCommand(
    ["--intent", INTENT, "--command", command, "--json"],
    { root, env: setup.vars, now: () => "2026-12-15T18:00:00Z" },
  );
  expect(result.exitCode, `${command} ${result.stderr}`).toBe(0);
  const json = JSON.parse(result.stdout) as Record<string, unknown>;
  expect(json["kind"], command).toBe("push-mr");
  return String(json["decision"]);
}

describe("push-mr parity of the hook and decide-allowed (push-mr-decision-parity AC-3)", () => {
  for (const level of LEVELS) {
    it(`push-mr-decision-parity AC-3 hook and decide-allowed agree over caller x command x target at level ${level}`, async () => {
      for (const target of TARGETS) {
        // EN: Arrange: one repository per target, shared by the hook and decide-allowed.
        // RU: Подготовка: один репозиторий на цель, общий для хука и decide-allowed.
        const root = makeProject(level, target);
        for (const setup of CALLERS) {
          for (const command of COMMANDS) {
            const label = `${level} ${setup.name} ${target} ${command}`;
            const expected = expectedAllowed(
              level,
              setup.name,
              command,
              target,
            );

            // EN: Act: the hook decision.
            // RU: Действие: решение хука.
            const allowed = await hookAllows(root, setup, command);

            // EN: Assert: the hook matches the stories; decide-allowed (which cannot see agentId) is compared for the
            // EN: main session and the worker role.
            // RU: Проверка: хук соответствует историям; decide-allowed (не видящий agentId) сравнивается для основной
            // RU: сессии и роли рабочего.
            expect(allowed, `hook ${label}`).toBe(expected);
            if (setup.name !== "role") {
              const answer = await decideAllowedAnswer(root, setup, command);
              expect(answer, `decide-allowed ${label}`).toBe(
                expected ? "coordinator" : "human",
              );
              expect(allowed, `parity ${label}`).toBe(answer === "coordinator");
            }
          }
        }
      }
    }, 180_000);
  }
});
