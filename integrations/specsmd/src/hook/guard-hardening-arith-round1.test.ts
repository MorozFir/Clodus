// EN: Round 1 repro tests of bolt bash-guard-hardening-arith-substitution. In arithmetic text bash reads a double-quoted
// EN: string together with the backticks and `$( )` nested in it as one unit, so a quote inside such a substitution does
// EN: not end the string and a `))` inside it does not close the arithmetic; a single-quoted `)` stays a unit; a `]` inside
// EN: a backtick does not close `$[ ]`. Every shape was checked with echo-only commands against bash 5.2.
// RU: Repro-тесты раунда 1 болта bash-guard-hardening-arith-substitution. В арифметическом тексте bash читает строку в
// RU: двойных кавычках вместе с вложенными в нее обратными апострофами и `$( )` как одну единицу, поэтому кавычка внутри
// RU: такой подстановки не заканчивает строку, а `))` внутри нее не закрывает арифметику; `)` в одинарных кавычках остается
// RU: единицей; `]` внутри обратных апострофов не закрывает `$[ ]`. Каждая форма проверена командами echo в bash 5.2.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
} from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";
import { parseCommandLine } from "./shell.js";

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const PROTECTED_DENIAL = /^deny: git guard \[protected-branch\]/;
const PUSH = "git push --force origin main";
const PUSH_WORDS = ["git", "push", "--force", "origin", "main"];

// EN: A repository on `feature/x` with local branches `main`, `dev` and a bare local remote `origin`.
// RU: Репозиторий на `feature/x` с локальными ветками `main`, `dev` и локальным bare-remote `origin`.
function makeProject(): string {
  const root = realpathSync(makeRepo({ "msg.txt": "feat(x): y\n" }));
  const remote = makeTempDir("aidlc-remote-");
  gitSync(remote, "init", "-q", "--bare", "-b", "main");
  gitSync(root, "remote", "add", "origin", remote);
  gitSync(root, "push", "-q", "origin", "main");
  gitSync(root, "branch", "dev");
  gitSync(root, "checkout", "-q", "-b", "feature/x");
  return realpathSync(root);
}

async function decide(root: string, command: string): Promise<string> {
  const result = await checkGit(command, {
    root,
    cwd: root,
    caller: MAIN_SESSION,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

const hasWords = (text: string, words: readonly string[]): boolean =>
  parseCommandLine(text).commands.some(
    (command) =>
      command.words.length === words.length &&
      command.words.every((word, index) => word === words[index]),
  );

describe("round1 f-77d2d6523ed0 quoted substitution inside arithmetic text", () => {
  it("a double-quoted backtick holding a double quote and a closing pair is nested subshells whose push is denied", async () => {
    const root = makeProject();
    const command = `(( "\`echo "))"\`" ) ; ${PUSH} )`;
    expect(await decide(root, command)).toMatch(PROTECTED_DENIAL);
  });

  it("the same shape after echo $(( is a substitution of nested subshells whose push is denied", async () => {
    const root = makeProject();
    const command = `echo $(( "\`echo "))"\`" ) ; ${PUSH} )`;
    expect(await decide(root, command)).toMatch(PROTECTED_DENIAL);
  });

  it("a double-quoted dollar-paren substitution holding a double quote and a closing pair is nested subshells whose push is denied", async () => {
    const root = makeProject();
    const command = `(( "$(echo "))")" ) ; ${PUSH} )`;
    expect(await decide(root, command)).toMatch(PROTECTED_DENIAL);
  });

  it("a double-quoted dollar-paren substitution holding a double-quoted closing parenthesis is nested subshells whose push is denied", async () => {
    const root = makeProject();
    const command = `(( "$(echo ")")" ) ; ${PUSH} )`;
    expect(await decide(root, command)).toMatch(PROTECTED_DENIAL);
  });

  it("a single-quoted closing parenthesis stays a unit and the push after it is denied", async () => {
    const root = makeProject();
    const command = `(( ')' ) ; ${PUSH} )`;
    expect(await decide(root, command)).toMatch(PROTECTED_DENIAL);
  });

  it("the push of the nested subshells is among the scanned commands", () => {
    const command = `(( "\`echo "))"\`" ) ; ${PUSH} )`;
    expect(hasWords(command, PUSH_WORDS)).toBe(true);
    expect(
      hasWords(`(( "$(echo "))")" ) ; ${PUSH} )`, PUSH_WORDS),
    ).toBe(true);
  });
});

describe("round1 f-443de50c472a parameter expansion inside arithmetic text", () => {
  it("a closing pair inside a parameter expansion pattern is counted as bash counts it, so a git word there is never allowed", async () => {
    // EN: bash 5.2 counts the parentheses inside `${ }` too: this line is a syntax error there and nothing runs, so the
    // EN: guard decision may be any denial but never an allow.
    // RU: bash 5.2 тоже считает скобки внутри `${ }`: эта строка там синтаксическая ошибка и ничего не выполняется,
    // RU: поэтому решение защиты может быть любым отказом, но не разрешением.
    const root = makeProject();
    expect(
      await decide(root, `((${PUSH} \${x/))}) )`),
    ).toMatch(/^deny: git guard \[[a-z-]+\]:/);
  });

  it("plain arithmetic with a parameter expansion stays arithmetic", () => {
    expect(parseCommandLine("(( ${#a[@]} + 1 ))").commands).toEqual([]);
  });
});

describe("round1 f-c587ffc1702a closing bracket inside a backtick", () => {
  it("a closing bracket inside a backtick of a legacy arithmetic expansion does not end it and the substitution is scanned", () => {
    const command = `echo $[ \`echo ] ; ${PUSH}\` + 1 ]`;
    const parsed = parseCommandLine(command);
    expect(parsed.unparsable).toBe(false);
    expect(hasWords(command, PUSH_WORDS)).toBe(true);
  });
});
