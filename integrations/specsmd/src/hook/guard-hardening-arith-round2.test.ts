// EN: Round 2 repro tests of bolt bash-guard-hardening-arith-substitution. In arithmetic text bash reads a legacy `$[ ]`
// EN: expansion inside a double-quoted string as one unit, so a `"` inside it does not end the string and a `))` inside
// EN: it does not close the arithmetic; the line is then nested subshells whose commands are scanned.
// RU: Repro-тесты раунда 2 болта bash-guard-hardening-arith-substitution. В арифметическом тексте bash читает
// RU: устаревшую подстановку `$[ ]` внутри строки в двойных кавычках как одну единицу, поэтому `"` внутри нее не
// RU: заканчивает строку, а `))` внутри нее не закрывает арифметику; тогда строка это вложенные подоболочки, команды
// RU: которых сканируются.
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

describe("round2 f-698502b35b4e legacy arithmetic expansion inside a double-quoted string", () => {
  it("a double-quoted legacy arithmetic expansion holding a quoted closing pair does not end the string, so the rm is scanned", () => {
    const command = '((rm -rf memory-bank ; ls "$[ "))" ]") )';
    expect(hasWords(command, ["rm", "-rf", "memory-bank"])).toBe(true);
  });

  it("the same shape with a push is nested subshells whose push is among the scanned commands", () => {
    const command = `((echo a ; ${PUSH} ; ls "$[ "))" ]") )`;
    expect(hasWords(command, PUSH_WORDS)).toBe(true);
  });

  it("the same shape with a push is denied by the protected-branch rule", async () => {
    const root = makeProject();
    const command = `((echo a ; ${PUSH} ; ls "$[ "))" ]") )`;
    expect(await decide(root, command)).toMatch(PROTECTED_DENIAL);
  });
});
