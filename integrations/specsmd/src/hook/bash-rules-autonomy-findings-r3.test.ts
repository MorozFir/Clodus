// EN: Review findings of round 3 of the worker guard (story worker-human-only-guard, AC-3): an argument of aidlc-gate or
// EN: aidlc-run is judged by shell quoting. A single-quoted part is literal; inside double quotes only `$` expansions and
// EN: backticks expand, while glob and brace characters are literal; unquoted parts keep globs, braces, `$` and
// EN: backticks as expansions.
// RU: Замечания третьего раунда проверки защиты рабочих (история worker-human-only-guard, AC-3): аргумент aidlc-gate или
// RU: aidlc-run оценивается по правилам кавычек оболочки. Часть в одинарных кавычках литеральна; внутри двойных кавычек
// RU: раскрываются только подстановки `$` и обратные кавычки, а символы шаблонов и фигурных скобок литеральны; части без
// RU: кавычек сохраняют шаблоны, фигурные скобки, `$` и обратные кавычки как раскрытия.
import { realpathSync } from "node:fs";
import { afterEach, expect, it } from "vitest";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { checkBash } from "./bash-rules.js";
import type { Caller } from "./path-rules.js";
import { roleOfAgentType } from "./types.js";
import { AGENT_TYPES, BOLT, view } from "./test-helpers.js";

afterEach(() => {
  cleanupTempDirs();
});

type Vars = Readonly<Record<string, string | undefined>>;
type CallerName = "worker" | "subagent" | "coordinator";

interface Who {
  readonly caller: Caller;
  readonly vars: Vars;
}

const INTENT = "demo-intent-1a2b3c4d";
const REQUIREMENTS = `memory-bank/intents/${INTENT}/requirements.md`;
const PROJECT_CONFIG = "memory-bank/autonomy.yaml";
const COORDINATOR_SESSION = /recorded by the coordinator session/;

const MAIN: Caller = { agentId: undefined, role: null };
const CALLERS: Readonly<Record<CallerName, Who>> = {
  worker: { caller: MAIN, vars: { AIDLC_ROLE: "worker" } },
  subagent: {
    caller: { agentId: "a-1", role: roleOfAgentType(AGENT_TYPES.implementer) },
    vars: {},
  },
  coordinator: { caller: MAIN, vars: {} },
};
const WORKERS: readonly CallerName[] = ["worker", "subagent"];

// EN: Prefix of a literal question of a worker; the tests append `--question` and `--option` values.
// RU: Начало литерального вопроса рабочего; тесты добавляют значения `--question` и `--option`.
const ASK = `aidlc-run ask --intent ${INTENT} --bolt ${BOLT} --stage construction --kind checkpoint`;

// EN: A repository whose intent level and project default are both `assisted`.
// RU: Репозиторий, у которого уровень намерения и проектный уровень по умолчанию равны `assisted`.
function repo(): string {
  return realpathSync(
    makeRepo({
      [REQUIREMENTS]: `---\nintent: ${INTENT}\nautonomy: assisted\n---\n\n# Requirements\n`,
      [PROJECT_CONFIG]: "schema: aidlc-autonomy/v1\ndefault_level: assisted\n",
    }),
  );
}

// EN: Decision as text: `allow` or `deny: <reason>`; `active` adds the view of a bolt in `implementing`.
// RU: Решение как текст: `allow` или `deny: <причина>`; `active` добавляет представление болта в `implementing`.
async function verdict(
  root: string,
  command: string,
  who: Who,
  active = false,
): Promise<string> {
  const result = await checkBash(command, {
    root,
    cwd: root,
    views: active ? [view(root, { phase: "implementing" })] : [],
    caller: who.caller,
    warn: () => undefined,
    vars: who.vars,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

// EN: Every line is denied for both worker callers, with and without an active bolt; `coordinator` adds the
// EN: coordinator-session wording to the expected reason.
// RU: Каждая строка запрещена обоим рабочим вызывающим, с активным болтом и без него; `coordinator` добавляет к
// RU: ожидаемой причине формулировку о сессии координатора.
async function expectWorkersDenied(
  root: string,
  lines: readonly string[],
  coordinator: boolean,
): Promise<void> {
  for (const line of lines) {
    for (const name of WORKERS) {
      for (const active of [false, true]) {
        const result = await verdict(root, line, CALLERS[name], active);
        const label = `${name}${active ? " active" : ""}: ${line}`;
        expect(result, label).toMatch(/^deny: /);
        if (coordinator) {
          expect(result, label).toMatch(COORDINATOR_SESSION);
        }
      }
    }
  }
}

// EN: Every line is allowed for each of `names`, with and without an active bolt.
// RU: Каждая строка разрешена каждому из `names`, с активным болтом и без него.
async function expectAllowed(
  root: string,
  lines: readonly string[],
  names: readonly CallerName[],
): Promise<void> {
  for (const line of lines) {
    for (const name of names) {
      for (const active of [false, true]) {
        expect(
          await verdict(root, line, CALLERS[name], active),
          `${name}${active ? " active" : ""}: ${line}`,
        ).toBe("allow");
      }
    }
  }
}

it("f-89a410cbffac a worker may ask with single- or double-quoted text holding brackets, braces or glob characters", async () => {
  const root = repo();
  // EN: Glob and brace characters inside quotes are literal, with or without a blank in the word.
  // RU: Символы шаблонов и фигурных скобок в кавычках литеральны, с пробелом в слове или без него.
  const lines = [
    `${ASK} --question 'Return [] or null?'`,
    `${ASK} --question "Keep the default {} or use null?"`,
    `${ASK} --question "Pick one" --option '[a] keep' --option '[b] drop'`,
    `${ASK} --question "Match src/*.ts or src/**/*.ts?" --option "{a,b}" --option '{}'`,
    `${ASK} --question 'Why?' --option '[a]' --option "*" --option "[x]?"`,
    `${ASK} --question 'Return []'" or {} for an empty list?"`,
    `${ASK} --question "Use {a,b} or [c]?" --option 'r?sume'`,
  ];
  await expectAllowed(root, lines, WORKERS);
});

it("f-89a410cbffac a worker may ask with single-quoted text holding $ expansions, command substitutions and backticks", async () => {
  const root = repo();
  // EN: Nothing expands inside single quotes.
  // RU: Внутри одинарных кавычек ничего не раскрывается.
  const lines = [
    `${ASK} --question 'Use $HOME or \${XDG_CONFIG_HOME}?'`,
    `${ASK} --question 'Keep $(pwd) literal in the script?'`,
    `${ASK} --question 'Run \`npm ci\` before the tests?' --option '$PATH' --option '\`date\`'`,
    `${ASK} --question 'Return \${x:-[]} or {}?'`,
  ];
  await expectAllowed(root, lines, WORKERS);
});

it("f-89a410cbffac a literal non-human-only gate command of a worker with quoted values holding brackets, braces, globs or single-quoted $ stays allowed", async () => {
  const root = repo();
  // EN: Conflict and escalation reasons are free text of a worker; the subcommands record no human decision.
  // RU: Причины конфликта и эскалации - свободный текст рабочего; подкоманды не фиксируют решение человека.
  const lines = [
    `aidlc-gate conflict --bolt ${BOLT} --test 'src/x.test.ts::parser > rejects [] input' --ref 'parse-input#AC-1' --reason "Expected {} for an empty list"`,
    `aidlc-gate escalate --bolt ${BOLT} --reason 'The story says [a, b] but {} is returned; $x stays unset'`,
    `aidlc-gate escalate --bolt ${BOLT} --reason "Which of src/*.ts or {a,b}.md is meant?"`,
    `integrations/specsmd/bin/aidlc-gate conflict --bolt ${BOLT} --test "src/y.test.ts::reader > reads [x]" --ref 'read#AC-2' --reason '\`cat\` of $FILE returns []'`,
  ];
  await expectAllowed(root, lines, WORKERS);
});

it("f-89a410cbffac worker guard denies aidlc-gate and aidlc-run arguments with a $ expansion or command substitution inside double quotes", async () => {
  const root = repo();
  // EN: Inside double quotes `$` expansions and backticks still expand, so the value is known only at run time.
  // RU: Внутри двойных кавычек подстановки `$` и обратные кавычки по-прежнему раскрываются, поэтому значение известно
  // RU: только при запуске.
  const lines = [
    `${ASK} --question "$Q"`,
    `${ASK} --question "x $(cat f)"`,
    `${ASK} --question "Return [] or \${X}?"`,
    `${ASK} --question "Pick one" --option "[a] \`cat f\`"`,
    `${ASK} --question 'Return []'" or $X?"`,
    `aidlc-gate red --bolt "$B"`,
    `aidlc-gate escalate --bolt ${BOLT} --reason "Expected {} but got $(cat out)"`,
    `aidlc-gate conflict --bolt ${BOLT} --test "$T" --ref 'parse-input#AC-1' --reason 'Return [] or null?'`,
  ];
  await expectWorkersDenied(root, lines, true);
});

it("f-89a410cbffac worker guard denies aidlc-gate and aidlc-run arguments with an unquoted glob, brace or expansion part", async () => {
  const root = repo();
  // EN: Unquoted parts keep globs, braces, `$` and backticks as expansions, also when the same word holds quoted text.
  // RU: Части без кавычек сохраняют шаблоны, фигурные скобки, `$` и обратные кавычки как раскрытия, в том числе когда
  // RU: то же слово содержит текст в кавычках.
  const lines = [
    `${ASK} --question Why?`,
    `${ASK} --question "Pick one" --option {a,b}`,
    `${ASK} --question "Pick one" --option [a]`,
    `${ASK} --question 'Return [] or '$X`,
    `${ASK} --question "Pick one" --option '[a]'*`,
    `${ASK} --question "Pick one" --option "[a]"{b,c}`,
    `${ASK} --question 'Keep it?'\`cat f\``,
    `aidlc-gate --json {resume,status} --bolt ${BOLT}`,
    `aidlc-gate --json r?sume --bolt ${BOLT}`,
    `aidlc-gate escalate --bolt ${BOLT} --reason 'Return [] or null?' $MORE`,
  ];
  await expectWorkersDenied(root, lines, true);
});

it("f-89a410cbffac quoted human-only gate subcommands, approval options and coordinator run commands stay denied for a worker", async () => {
  const root = repo();
  // EN: Quote removal leaves the literal subcommand; quoted text with brackets does not hide it.
  // RU: Удаление кавычек оставляет литеральную подкоманду; текст в кавычках со скобками ее не скрывает.
  const lines = [
    `aidlc-gate 'checkpoint' --bolt ${BOLT} --name plan --approved-by h`,
    `aidlc-gate "abort" --bolt ${BOLT} --reason 'Return [] or null?' --approved-by h`,
    `aidlc-gate 'finding' "accept" --bolt ${BOLT} --finding f-3b9c0d1e2a4f --kind accepted --rationale '{} is fine' --approved-by h`,
    `aidlc-gate escalate --bolt ${BOLT} --reason '[a] or {b}' '--approved-by' h`,
    `aidlc-run 'answer' --intent ${INTENT} --question-id q-1 --text '[a] keep'`,
    `aidlc-run "inbox" --json`,
  ];
  await expectWorkersDenied(root, lines, true);
});
