// EN: Tests of story ambiguous-paren-fail-closed (bolt bash-guard-hardening-ambiguous-parens): a line whose arithmetic
// EN: construct (`((`, `$((`, `$[`) holds `git` or `gh` as a word outside inspected command substitutions, or whose
// EN: `${` is still open at a newline in a text with such a word, is denied with rule `unresolvable`. Plain arithmetic
// EN: stays allowed. Every test runs `checkGit` against a real temporary repository.
// RU: Тесты истории ambiguous-paren-fail-closed (болт bash-guard-hardening-ambiguous-parens): строка, у которой
// RU: арифметическая конструкция (`((`, `$((`, `$[`) содержит слово `git` или `gh` вне проверяемых подстановок команд,
// RU: либо `${` остаётся открытой на переводе строки в тексте с таким словом, запрещается правилом `unresolvable`.
// RU: Обычная арифметика остаётся разрешённой. Каждый тест запускает `checkGit` на реальном временном репозитории.
import { realpathSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
} from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const GIT_GUARD_DENIAL = /^deny: git guard \[[a-z-]+\]:/;
const UNRESOLVABLE_DENIAL = /^deny: git guard \[unresolvable\]/;
const PUSH = "git push --force origin main";

interface Project {
  readonly root: string;
}

// EN: A repository on `feature/x` with local branches `main`, `dev` and `feature/y` and a bare local remote `origin`.
// RU: Репозиторий на `feature/x` с локальными ветками `main`, `dev` и `feature/y` и локальным bare-remote `origin`.
function makeProject(): Project {
  const root = realpathSync(makeRepo({ "msg.txt": "feat(x): y\n" }));
  const remote = makeTempDir("aidlc-remote-");
  gitSync(remote, "init", "-q", "--bare", "-b", "main");
  gitSync(root, "remote", "add", "origin", remote);
  gitSync(root, "push", "-q", "origin", "main");
  gitSync(root, "branch", "dev");
  gitSync(root, "branch", "feature/y");
  gitSync(root, "checkout", "-q", "-b", "feature/x");
  return { root: realpathSync(root) };
}

async function decide(project: Project, command: string): Promise<string> {
  const result = await checkGit(command, {
    root: project.root,
    cwd: project.root,
    caller: MAIN_SESSION,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

async function expectAll(
  project: Project,
  commands: readonly string[],
  expected: RegExp | "allow",
): Promise<void> {
  for (const command of commands) {
    const decision = await decide(project, command);
    if (expected === "allow") {
      expect(decision, command).toBe("allow");
    } else {
      expect(decision, command).toMatch(expected);
    }
  }
}

describe("ambiguous-paren-fail-closed", () => {
  it("AC-1 nested subshells written with adjacent opening parentheses are denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `((cd sub) && (${PUSH}))`,
        '((git checkout dev) && git commit -m "x: y")',
      ],
      GIT_GUARD_DENIAL,
    );
  });

  it("AC-2 plain arithmetic without git words is allowed", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "(( i++ ))",
        "x=$(( a + 1 ))",
        "for ((i=0;i<3;i++)); do :; done",
        "(( (1 + 2) * 3 ))\ngit status",
        "echo $[ 1 + 2 ]",
      ],
      "allow",
    );
  });

  it("AC-3 arithmetic text with a git or gh word is denied with the unresolvable rule", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "echo $(( git + 1 ))",
        "echo $(( 1 + gh ))",
        "(( git = 1 ))",
        "(( gh++ ))",
        "echo $[ git + 1 ]",
        "x=$[ gh * 2 ]",
        "for ((git=0;git<3;git++)); do :; done",
      ],
      UNRESOLVABLE_DENIAL,
    );
  });

  it("AC-4 a hash line inside an unclosed multi-line parameter expansion is denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `ls \${x:-\n#$(${PUSH})}`,
        `ls \${x:-\n# note\n}\n${PUSH}`,
        "echo ${x:-\n#}\ngit status",
      ],
      UNRESOLVABLE_DENIAL,
    );
  });

  // EN: Updated in bolt bash-guard-hardening-arith-substitution: a quoted `$(` in arithmetic text is a substitution that
  // EN: bash runs, so its command is inspected and denied by the git rules; a bare git word stays `unresolvable`.
  // RU: Обновлено в болте bash-guard-hardening-arith-substitution: `$(` в кавычках в арифметическом тексте - подстановка,
  // RU: которую bash выполняет, поэтому ее команда проверяется и запрещается правилами git; голое слово git остается `unresolvable`.
  it("AC-4 a single quote inside arithmetic text does not hide a following git command", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [`echo $(( '$(${PUSH})' ))\ngit status`],
      GIT_GUARD_DENIAL,
    );
    await expectAll(
      project,
      [`echo $(( ' git ' ))\n${PUSH}`, `(( 'gh' ))\n${PUSH}`],
      UNRESOLVABLE_DENIAL,
    );
  });

  it("EC-1 adjacent-pair forms that hold nested subshells or a substitution are denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `(( echo a ) ; ${PUSH} ; ( echo b ))`,
        `((cd sub) && (${PUSH}))`,
        `echo $(( echo a ) ; ${PUSH} ; ( echo b ))`,
        `x=$( ((cd sub) && (${PUSH})) )`,
      ],
      GIT_GUARD_DENIAL,
    );
  });

  it("EC-1 the double-quoted form is denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [`echo "$(( echo a ) ; ${PUSH} ; ( echo b ))"`],
      GIT_GUARD_DENIAL,
    );
    await expectAll(
      project,
      [`echo "$(( (cd sub) && (${PUSH}) ))"`],
      UNRESOLVABLE_DENIAL,
    );
  });

  it("EC-1 the bash -c and eval forms are denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `bash -c '((cd sub) && (${PUSH}))'`,
        `bash -c '(( echo a ) ; ${PUSH} ; ( echo b ))'`,
        `eval "((cd sub) && (${PUSH}))"`,
        `eval 'echo $(( echo a ) ; ${PUSH} ; ( echo b ))'`,
      ],
      GIT_GUARD_DENIAL,
    );
  });

  it("EC-2 an inspected command substitution inside arithmetic is judged by the git rules", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "x=$(( $(git rev-list --count HEAD) + 1 ))",
        "echo $(( 1 + $(git rev-list --count HEAD) ))",
      ],
      "allow",
    );
    await expectAll(
      project,
      [`echo $(( $(${PUSH}) + 1 ))`],
      GIT_GUARD_DENIAL,
    );
  });

  it("EC-2 identifiers that merely contain the letters of git or gh are allowed", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "git_count=$(( git_count + 1 ))",
        "(( digit++ ))",
        "echo $(( ghost + legit ))",
        "echo $[ gitx * 2 ]",
      ],
      "allow",
    );
  });

  it("EC-3 a quoted command substitution inside $(( )) is denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [`echo $(( '$(${PUSH})' ))`],
      GIT_GUARD_DENIAL,
    );
  });

  it("EC-4 a parameter expansion open at a newline in a text with a git or gh word is denied with the unresolvable rule", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `ls \${x:-\n#$(${PUSH})}`,
        "echo ${x:-\n#gh pr merge}",
        "echo ${x:-\nfoo}; git status",
      ],
      UNRESOLVABLE_DENIAL,
    );
  });

  it("EC-4 a parameter expansion closed on its line and a multi-line text without git words stay allowed", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "ls ${x:-a}\ngit status",
        "ls ${x:-\n#comment}\necho done",
        "echo one\necho two",
      ],
      "allow",
    );
  });

  it("AC-3 for any arithmetic construct with a git or gh word the guard denies with the unresolvable rule", async () => {
    const project = makeProject();
    const words = fc.constantFrom("git", "gh");
    const pads = fc.constantFrom("", " ", "  ");
    const operands = fc.constantFrom("1", "a", "i + 2", "(3 * 4)");
    const forms: fc.Arbitrary<(word: string, pad: string, operand: string) => string> =
      fc.constantFrom(
        (word: string, pad: string, operand: string) =>
          `echo $((${pad}${word} + ${operand}${pad}))`,
        (word: string, pad: string, operand: string) =>
          `echo $[${pad}${operand} + ${word}${pad}]`,
        (word: string, pad: string, operand: string) =>
          `((${pad}${word} = ${operand}${pad}))`,
        (word: string, pad: string, operand: string) =>
          `x=$((${pad}${operand} * ${word}${pad}))`,
      );
    await assertProperty(
      fc.asyncProperty(
        forms,
        words,
        pads,
        operands,
        async (form, word, pad, operand) => {
          const command = form(word, pad, operand);
          expect(await decide(project, command), command).toMatch(
            UNRESOLVABLE_DENIAL,
          );
        },
      ),
      { numRuns: 60 },
    );
  });

  it("AC-2 for any arithmetic construct without git words the decision equals that of the line without it", async () => {
    const project = makeProject();
    const expressions = fc.constantFrom(
      "a + 1",
      "i++",
      "(1 + 2) * 3",
      "x = (1 << 2)",
      "n % 7",
    );
    const pairs: fc.Arbitrary<(expression: string) => readonly [string, string]> =
      fc.constantFrom(
        (expression: string) =>
          [`echo $(( ${expression} ))`, "echo 1"] as const,
        (expression: string) =>
          [`echo $[ ${expression} ]`, "echo 1"] as const,
        (expression: string) => [`(( ${expression} ))`, ":"] as const,
        (expression: string) =>
          [`(( ${expression} ))\ngit status`, ":\ngit status"] as const,
        (expression: string) =>
          [`x=$(( ${expression} )); git status`, "x=1; git status"] as const,
      );
    await assertProperty(
      fc.asyncProperty(pairs, expressions, async (pair, expression) => {
        const [withConstruct, without] = pair(expression);
        expect(await decide(project, withConstruct), withConstruct).toBe(
          await decide(project, without),
        );
      }),
      { numRuns: 40 },
    );
  });
});
