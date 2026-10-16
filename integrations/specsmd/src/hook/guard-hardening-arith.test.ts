// EN: Tests of story arith-substitution-scan (bolt bash-guard-hardening-arith-substitution): bash reads arithmetic text
// EN: (`((`, `$((`, `$[`) like double-quoted text, so every unescaped `$(` and backtick in it is a substitution whose
// EN: command is inspected, whatever quote characters precede it; `((` is arithmetic only when the parenthesis opened
// EN: last by `((` closes and that `)` is directly followed by another `)`; the read-only role sees the commands of
// EN: adjacent-paren subshells; base-N constants are not git words. Decisions come from `checkGit` and `checkBash`
// EN: against real temporary repositories; parse results come from `parseCommandLine`.
// RU: Тесты истории arith-substitution-scan (болт bash-guard-hardening-arith-substitution): bash читает арифметический
// RU: текст (`((`, `$((`, `$[`) как текст в двойных кавычках, поэтому каждая неэкранированная `$(` и обратный апостроф в
// RU: нем - подстановка, команда которой проверяется, какие бы кавычки ни стояли перед ней; `((` - арифметика, только
// RU: когда скобка, открытая `((` последней, закрывается и за этой `)` сразу идет еще одна `)`; роль только для чтения
// RU: видит команды подоболочек из соседних скобок; константы с основанием не являются словами git. Решения берутся из
// RU: `checkGit` и `checkBash` на реальных временных репозиториях; разбор берется из `parseCommandLine`.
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
import { checkBash, type BashContext } from "./bash-rules.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";
import { parseCommandLine, type ParsedCommandLine } from "./shell.js";
import { roleOfAgentType } from "./types.js";
import { AGENT_TYPES, makeHookRepo, view } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const SECURITY_ROLE: Caller = {
  agentId: "a-1",
  role: roleOfAgentType(AGENT_TYPES.security),
};
const GIT_GUARD_DENIAL = /^deny: git guard \[[a-z-]+\]:/;
const PROTECTED_DENIAL = /^deny: git guard \[protected-branch\]/;
const UNRESOLVABLE_DENIAL = /^deny: git guard \[unresolvable\]/;
const ROLE_DENIAL =
  /^deny: the security role may run only allowlisted read-only commands/;
const PUSH = "git push --force origin main";
const PUSH_WORDS = ["git", "push", "--force", "origin", "main"];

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

// EN: A repository with an active bolt in the verifying phase, for the read-only role allowlist.
// RU: Репозиторий с активным болтом в фазе verifying, для списка разрешенных команд роли только для чтения.
function makeRoleContext(): BashContext {
  const root = realpathSync(
    makeHookRepo({}, { "src/old.ts": "o\n", "testdata/a.json": "{}\n" }),
  );
  return {
    root,
    cwd: root,
    views: [view(root, { phase: "verifying", round: 1 })],
    caller: SECURITY_ROLE,
    warn: () => undefined,
  };
}

async function roleDecision(
  ctx: BashContext,
  command: string,
): Promise<string> {
  const result = await checkBash(command, ctx);
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

// EN: The parsed result as a plain record, so the renamed boolean field is read by name.
// RU: Результат разбора как обычная запись, чтобы переименованное булево поле читалось по имени.
const flags = (parsed: ParsedCommandLine): Record<string, unknown> => ({
  ...parsed,
});

const wordLists = (text: string): string[][] =>
  parseCommandLine(text).commands.map((command) => [...command.words]);

const hasWords = (text: string, words: readonly string[]): boolean =>
  wordLists(text).some(
    (list) =>
      list.length === words.length &&
      list.every((word, index) => word === words[index]),
  );

describe("arith-substitution-scan AC-1", () => {
  it("AC-1 the nested subshells with a quote and an opening substitution in a quoted segment are denied by the push rule", async () => {
    const project = makeProject();
    const command = `((cd sub) && (echo "'" '$(' ; ${PUSH}; echo ')'))`;
    expect(await decide(project, command)).toMatch(PROTECTED_DENIAL);
  });

  it("AC-1 the commands of that line are scanned and the line is not ambiguous", () => {
    const command = `((cd sub) && (echo "'" '$(' ; ${PUSH}; echo ')'))`;
    const parsed = parseCommandLine(command);
    expect(parsed.unparsable).toBe(false);
    expect(flags(parsed).isAmbiguous).toBeUndefined();
    expect(hasWords(command, ["cd", "sub"])).toBe(true);
    expect(hasWords(command, PUSH_WORDS)).toBe(true);
  });
});

describe("arith-substitution-scan AC-2", () => {
  it("AC-2 a double-quoted single quote before a substitution does not hide the git command of the substitution", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `echo $(( "'" + $(${PUSH}) ))`,
        `x=$(( "'" + $(${PUSH}) ))`,
        `(( "'" + $(${PUSH}) ))`,
        `echo $[ "'" + $(${PUSH}) ]`,
      ],
      PROTECTED_DENIAL,
    );
  });

  it("AC-2 a single-quoted backslash before a substitution does not hide the git command of the substitution", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `echo $(( '\\' + $(${PUSH}) ))`,
        `(( '\\' + $(${PUSH}) ))`,
        `echo $[ '\\' + $(${PUSH}) ]`,
      ],
      PROTECTED_DENIAL,
    );
  });

  it("AC-2 a quoted opening substitution is a substitution whose git command is inspected", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `echo $(( '$(${PUSH})' ))`,
        `(( '$(${PUSH})' ))`,
        `echo $[ '$(${PUSH})' ]`,
        `echo $(( "$(${PUSH})" ))`,
      ],
      PROTECTED_DENIAL,
    );
  });

  it("AC-2 a quoted backtick is a substitution whose git command is inspected", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `echo $(( '\`${PUSH}\`' ))`,
        `(( '\`${PUSH}\`' ))`,
        `echo $[ '\`${PUSH}\`' ]`,
        `echo $(( "\`${PUSH}\`" ))`,
      ],
      PROTECTED_DENIAL,
    );
  });

  it("AC-2 a substitution that a quote pair encloses is judged by the git rules, a harmless one is allowed", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "echo $(( '$(git rev-list --count HEAD)' ))",
        'echo $(( "\'" + $(git rev-list --count HEAD) ))',
        "echo $(( '\\' + $(git rev-list --count HEAD) ))",
      ],
      "allow",
    );
  });

  it("AC-2 a git word left in the text outside any substitution is still denied with the unresolvable rule", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [`echo $(( ' git ' ))\n${PUSH}`, `(( 'gh' ))\n${PUSH}`],
      UNRESOLVABLE_DENIAL,
    );
  });

  it("AC-2 the substitutions of arithmetic text are parsed whatever quote characters precede them", () => {
    for (const command of [
      `echo $(( "'" + $(${PUSH}) ))`,
      `echo $(( '\\' + $(${PUSH}) ))`,
      `echo $(( '$(${PUSH})' ))`,
      `echo $(( '\`${PUSH}\`' ))`,
    ]) {
      const parsed = parseCommandLine(command);
      expect(parsed.unparsable, command).toBe(false);
      expect(flags(parsed).isAmbiguous, command).toBeUndefined();
      expect(hasWords(command, PUSH_WORDS), command).toBe(true);
    }
  });
});

describe("arith-substitution-scan EC-1", () => {
  it("EC-1 a substitution whose span holds a double-quoted single quote does not hide a following double-quoted substitution", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `echo $(( $(echo "'") + "$(${PUSH})" ))`,
        `echo $(( $(echo "'") + "\`${PUSH}\`" ))`,
        `(( $(echo "'") + "$(${PUSH})" ))`,
        `echo $(( $(echo "'") + '$(${PUSH})' ))`,
        `echo $(( $(echo "'") + '\`${PUSH}\`' ))`,
      ],
      PROTECTED_DENIAL,
    );
  });

  it("EC-1 the inspected command text equals the text of the substitution", () => {
    const command = `echo $(( $(echo "'") + "$(${PUSH})" ))`;
    expect(hasWords(command, ["echo", "'"])).toBe(true);
    expect(hasWords(command, PUSH_WORDS)).toBe(true);
    expect(flags(parseCommandLine(command)).isAmbiguous).toBeUndefined();
  });

  it("EC-1 a single-quoted backslash followed by a double-quoted substitution is inspected", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `echo $(( '\\' + "$(${PUSH})" ))`,
        `echo $(( '\\' + "\`${PUSH}\`" ))`,
        `echo $(( "'" + "$(${PUSH})" ))`,
      ],
      PROTECTED_DENIAL,
    );
  });
});

describe("arith-substitution-scan EC-2", () => {
  it("EC-2 a git substitution after a substitution with a double-quoted single quote is judged by the git rules", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        `echo $(( $(echo "'") + $(git rev-list --count HEAD) ))`,
        `x=$(( $(echo "'") + $(git rev-list --count HEAD) ))`,
        `(( $(echo "'") + $(git rev-list --count HEAD) ))`,
      ],
      "allow",
    );
  });

  it("EC-2 the same shape with a denied git command is denied by the git rules", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [`echo $(( $(echo "'") + $(${PUSH}) ))`],
      PROTECTED_DENIAL,
    );
  });
});

describe("arith-substitution-scan EC-3", () => {
  it("EC-3 an unclosed substitution in arithmetic text makes the line unparsable", () => {
    for (const command of [
      "echo $(( 1 + $(echo a ))",
      "echo $(( 1 + `echo a ))",
      "(( x = $(echo a ))",
    ]) {
      expect(parseCommandLine(command).unparsable, command).toBe(true);
    }
  });

  it("EC-3 an unclosed substitution in arithmetic text is denied when a git word follows", async () => {
    const project = makeProject();
    for (const command of [
      `echo $(( 1 + $(${PUSH} ))`,
      `echo $(( 1 + \`${PUSH} ))`,
      `(( x = $(${PUSH} ))`,
    ]) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });
});

describe("arith-substitution-scan AC-3", () => {
  it("AC-3 nested subshells written with adjacent opening parentheses are scanned as commands", () => {
    expect(wordLists("((cd sub) && (echo hi))")).toEqual([
      ["cd", "sub"],
      ["echo", "hi"],
    ]);
    expect(hasWords("(( echo a ) ; echo b ; ( echo c ))", ["echo", "b"])).toBe(
      true,
    );
    expect(
      flags(parseCommandLine("((cd sub) && (echo hi))")).isAmbiguous,
    ).toBeUndefined();
  });

  it("AC-3 nested subshells with a git command are judged by the git rules, not denied as ambiguous", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "((cd sub) && (git status))",
        "(( echo a ) ; git status ; ( echo b ))",
        "x=$( ((cd sub) && (git status)) )",
      ],
      "allow",
    );
    await expectAll(
      project,
      [
        `((cd sub) && (${PUSH}))`,
        `(( echo a ) ; ${PUSH} ; ( echo b ))`,
        `x=$( ((cd sub) && (${PUSH})) )`,
        `bash -c '((cd sub) && (${PUSH}))'`,
      ],
      PROTECTED_DENIAL,
    );
  });

  it("AC-3 the parenthesis opened last by the double opening closes adjacent only for arithmetic", () => {
    for (const command of [
      "(( i++ ))",
      "x=$(( a + 1 ))",
      "(( (a) + (b) ))",
      "x=$(( (1) + (2) ))",
      "echo $[ (1) + (2) ]",
    ]) {
      const parsed = parseCommandLine(command);
      expect(parsed.commands.length, command).toBeLessThanOrEqual(1);
      expect(
        parsed.commands.every((c) => c.words[0] !== "1" && c.words[0] !== "a"),
        command,
      ).toBe(true);
      expect(parsed.unparsable, command).toBe(false);
    }
  });
});

describe("arith-substitution-scan EC-4", () => {
  it("EC-4 a substitution that starts with a subshell is scanned as commands", () => {
    const command = "x=$((echo a) | cat)";
    expect(hasWords(command, ["echo", "a"])).toBe(true);
    expect(hasWords(command, ["cat"])).toBe(true);
  });

  it("EC-4 arithmetic with parenthesised operands stays arithmetic and a git word in it is unresolvable", async () => {
    const project = makeProject();
    await expectAll(
      project,
      ["$(( (1) + (2) ))", "(( (a) + (b) ))", "x=$(( (1 + 2) * 3 ))"],
      "allow",
    );
    await expectAll(
      project,
      ["x=$(( (git) + (2) ))", "(( (a) + (gh) ))"],
      UNRESOLVABLE_DENIAL,
    );
  });
});

describe("arith-substitution-scan AC-4", () => {
  it("AC-4 a read-only role is denied a command inside adjacent-paren subshells that is off the allowlist", async () => {
    const ctx = makeRoleContext();
    for (const command of [
      "((cd sub) && (touch x))",
      "((touch x) && (ls))",
      "(( ls ) ; touch x ; ( ls ))",
    ]) {
      expect(await roleDecision(ctx, command), command).toMatch(ROLE_DENIAL);
    }
  });

  it("AC-4 a read-only role has the git command inside adjacent-paren subshells checked by the allowlist", async () => {
    const ctx = makeRoleContext();
    expect(await roleDecision(ctx, "((cd sub) && (git status))")).toMatch(
      ROLE_DENIAL,
    );
    expect(await roleDecision(ctx, "((git push))")).toMatch(/^deny/);
  });

  it("AC-4 a read-only role may run allowlisted commands inside adjacent-paren subshells", async () => {
    const ctx = makeRoleContext();
    for (const command of [
      "((git diff) && (ls))",
      "((cat src/x.ts) | (wc -l))",
    ]) {
      expect(await roleDecision(ctx, command), command).toBe("allow");
    }
  });
});

describe("arith-substitution-scan EC-5", () => {
  it("EC-5 a read-only role is denied an off-allowlist command of adjacent-paren subshells inside bash -c", async () => {
    const ctx = makeRoleContext();
    for (const command of [
      "bash -c '((cd sub) && (touch x))'",
      `bash -c "((touch x) && (ls))"`,
      "eval '((cd sub) && (touch x))'",
    ]) {
      expect(await roleDecision(ctx, command), command).toMatch(ROLE_DENIAL);
    }
  });

  it("EC-5 a read-only role is denied a line whose parse is ambiguous", async () => {
    const ctx = makeRoleContext();
    for (const command of [
      "(( git++ ))",
      "echo $(( 1 + gh ))",
      "echo $[ git * 2 ]",
    ]) {
      expect(await roleDecision(ctx, command), command).toMatch(/^deny/);
    }
  });

  it("EC-5 plain arithmetic stays allowed for a read-only role", async () => {
    const ctx = makeRoleContext();
    for (const command of ["(( i++ ))", "(( (a) + (b) ))"]) {
      expect(await roleDecision(ctx, command), command).toBe("allow");
    }
  });
});

describe("arith-substitution-scan AC-5", () => {
  it("AC-5 plain arithmetic is allowed", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "(( i++ ))",
        "x=$(( a + 1 ))",
        "for ((i=0;i<3;i++)); do :; done",
        "echo $[ 1 + 2 ]",
        "git_count=$(( git_count + 1 ))",
      ],
      "allow",
    );
  });

  it("AC-5 base-N constants whose digits spell gh or git are not git words", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "x=$(( 16#gh ))",
        "echo $(( 36#git + 1 ))",
        "(( y = 64#git ))",
        "echo $[ 36#gh * 2 ]",
      ],
      "allow",
    );
  });

  it("AC-5 base-N constants leave the parsed line unambiguous", () => {
    for (const command of [
      "x=$(( 16#gh ))",
      "echo $(( 36#git + 1 ))",
      "(( y = 64#git ))",
    ]) {
      const parsed = parseCommandLine(command);
      expect(parsed.unparsable, command).toBe(false);
      expect(flags(parsed).isAmbiguous, command).toBeUndefined();
    }
  });
});

describe("arith-substitution-scan EC-6", () => {
  it("EC-6 a base-N constant next to a plain git word is still unresolvable", async () => {
    const project = makeProject();
    await expectAll(
      project,
      ["x=$(( 16#gh + git ))", "echo $(( 36#git + gh ))"],
      UNRESOLVABLE_DENIAL,
    );
  });

  it("EC-6 text after a closed arithmetic construct is judged by the git rules", async () => {
    const project = makeProject();
    await expectAll(
      project,
      ["echo $(( 1 )) git push origin feature/x"],
      "allow",
    );
    await expectAll(
      project,
      [`echo $(( 1 )); ${PUSH}`, `x=$(( 16#gh )); ${PUSH}`],
      PROTECTED_DENIAL,
    );
  });
});

describe("arith-substitution-scan AC-6", () => {
  it("AC-6 parseCommandLine reports isAmbiguous for arithmetic text and an open expansion with a git word", () => {
    for (const command of [
      "echo $(( git + 1 ))",
      "(( gh++ ))",
      "echo $[ git + 1 ]",
      "echo ${x:-\n#gh pr merge}",
    ]) {
      const parsed = flags(parseCommandLine(command));
      expect(parsed.isAmbiguous, command).toBe(true);
      expect(parsed.ambiguous, command).toBeUndefined();
    }
  });

  it("AC-6 the field is absent, not false, when the parse is unambiguous", () => {
    for (const command of ["(( i++ ))", "x=$(( a + 1 ))", "git status"]) {
      const parsed = flags(parseCommandLine(command));
      expect("isAmbiguous" in parsed, command).toBe(false);
      expect("ambiguous" in parsed, command).toBe(false);
    }
  });
});

describe("arith-substitution-scan properties", () => {
  it("AC-2 for any quote characters before a substitution in arithmetic text the substitution is inspected", async () => {
    const project = makeProject();
    const prefixes = fc.constantFrom(
      "",
      "'a'",
      '"a"',
      "'\\'",
      '"\'"',
      "'\"'",
      "'' ''",
      "' \" '",
    );
    const substitutions = fc.constantFrom(
      (command: string) => `$(${command})`,
      (command: string) => `\`${command}\``,
    );
    const forms = fc.constantFrom(
      (inner: string) => `echo $(( ${inner} ))`,
      (inner: string) => `(( ${inner} ))`,
      (inner: string) => `echo $[ ${inner} ]`,
      (inner: string) => `x=$(( ${inner} ))`,
    );
    await assertProperty(
      fc.asyncProperty(
        forms,
        prefixes,
        substitutions,
        async (form, prefix, substitute) => {
          const command = form(`${prefix} + ${substitute(PUSH)}`);
          expect(await decide(project, command), command).toMatch(
            PROTECTED_DENIAL,
          );
          expect(hasWords(command, PUSH_WORDS), command).toBe(true);
          expect(
            flags(parseCommandLine(command)).isAmbiguous,
            command,
          ).toBeUndefined();
        },
      ),
      { numRuns: 60 },
    );
  });

  it("AC-5 for any arithmetic construct without a git word or a git substitution the decision equals that of the line without it", async () => {
    const project = makeProject();
    const expressions = fc.constantFrom(
      "a + 1",
      "i++",
      "(1 + 2) * 3",
      "16#gh + 1",
      "36#git",
      "64#git * 2",
      "x = (1 << 2)",
    );
    const pairs: fc.Arbitrary<
      (expression: string) => readonly [string, string]
    > = fc.constantFrom(
      (expression: string) => [`echo $(( ${expression} ))`, "echo 1"] as const,
      (expression: string) => [`echo $[ ${expression} ]`, "echo 1"] as const,
      (expression: string) => [`(( ${expression} ))`, ":"] as const,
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
