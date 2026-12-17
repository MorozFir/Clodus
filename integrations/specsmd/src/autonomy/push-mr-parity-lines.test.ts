// EN: Parity of the hook rule human-only and `aidlc-run decide-allowed` for push-mr command lines with a change of the
// EN: working directory or variable assignments in front of a delegated command: both answer human.
// RU: Согласованность правила хука human-only и `aidlc-run decide-allowed` для строк push-mr со сменой рабочего
// RU: каталога или присваиваниями переменных перед делегируемой командой: оба отвечают human.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { checkGit } from "../hook/git-rules.js";
import type { Caller } from "../hook/path-rules.js";
import { cleanupTempDirs, gitSync, makeRepo } from "../shared/test-helpers.js";
import { runDecideAllowedCommand } from "./commands.js";

afterEach(cleanupTempDirs);

const INTENT = "demo-publish-1a2b3c4d";
const MAIN: Caller = { agentId: undefined, role: null };

const PUBLISH = `aidlc-git publish --intent ${INTENT} --confirm`;
const MERGE = `aidlc-git pr merge --intent ${INTENT} --confirm`;

// EN: Lines whose delegated command does not run in the delegated form: after `cd`, or with leading assignments.
// RU: Строки, где делегируемая команда запускается не в делегируемой форме: после `cd` или с присваиваниями впереди.
interface LineCase {
  readonly name: string;
  readonly bare: string;
  readonly line: string;
}

const NON_DELEGATED_LINES: readonly LineCase[] = [
  { name: "publish after cd", bare: PUBLISH, line: `cd sub && ${PUBLISH}` },
  { name: "pr merge after cd", bare: MERGE, line: `cd sub && ${MERGE}` },
  { name: "pr merge with an assignment", bare: MERGE, line: `FOO=1 ${MERGE}` },
  {
    name: "publish with an assignment",
    bare: PUBLISH,
    line: `FOO=1 ${PUBLISH}`,
  },
];

function requirements(): string {
  return [
    "---",
    "git:",
    "  schema: aidlc-git-state/v2",
    "  topic_branch: feature/x",
    "  target_branch: dev",
    `intent: ${INTENT}`,
    "phase: construction",
    "autonomy: autonomous",
    "---",
    "",
    "# Requirements",
    "",
  ].join("\n");
}

function makeProject(): string {
  const root = realpathSync(
    makeRepo({
      [`memory-bank/intents/${INTENT}/requirements.md`]: requirements(),
      "sub/README.md": "# Sub\n",
    }),
  );
  gitSync(root, "checkout", "-q", "-b", "feature/x");
  return root;
}

async function hookAllows(root: string, command: string): Promise<boolean> {
  const result = await checkGit(command, {
    root,
    cwd: root,
    caller: MAIN,
    vars: {},
  });
  return result.kind === "allow";
}

async function decideAllowedAnswer(
  root: string,
  command: string,
): Promise<string> {
  const result = await runDecideAllowedCommand(
    ["--intent", INTENT, "--command", command, "--json"],
    { root, env: {}, now: () => "2026-12-15T18:00:00Z" },
  );
  expect(result.exitCode, `${command} ${result.stderr}`).toBe(0);
  const json = JSON.parse(result.stdout) as Record<string, unknown>;
  expect(json["kind"], command).toBe("push-mr");
  return String(json["decision"]);
}

describe("push-mr parity on cd- and assignment-prefixed lines (push-mr-decision-parity AC-3)", () => {
  for (const { name, bare, line } of NON_DELEGATED_LINES) {
    it(`push-mr-decision-parity AC-3 decide-allowed answers human for ${name} as the hook denies it`, async () => {
      // EN: Arrange: level autonomous, target dev, main session; the bare form is delegated on this fixture.
      // RU: Подготовка: уровень autonomous, цель dev, основная сессия; голая форма на этом стенде делегируется.
      const root = makeProject();
      expect(await hookAllows(root, bare), `hook control ${bare}`).toBe(true);
      expect(
        await decideAllowedAnswer(root, bare),
        `decide-allowed control ${bare}`,
      ).toBe("coordinator");

      // EN: Act: the hook decision and the decide-allowed answer for the same line.
      // RU: Действие: решение хука и ответ decide-allowed для одной и той же строки.
      const allowed = await hookAllows(root, line);
      const answer = await decideAllowedAnswer(root, line);

      // EN: Assert: the hook denies the line and decide-allowed gives the same answer, human.
      // RU: Проверка: хук запрещает строку, и decide-allowed дает тот же ответ, human.
      expect(allowed, `hook ${line}`).toBe(false);
      expect(answer, `decide-allowed ${line}`).toBe("human");
      expect(allowed, `parity ${line}`).toBe(answer === "coordinator");
    }, 60_000);
  }
});
