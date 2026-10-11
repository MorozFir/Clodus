// EN: Round-1 repro tests for bolt bash-guard-hardening-ambiguous-parens: the word `git` or `gh` is read on the text as
// EN: the shell sees it, with quotes and backslashes removed, so an escaped or quote-split word inside an adjacent
// EN: parenthesis pair or after an open `${` at a newline is denied with rule `unresolvable`. Every test runs `checkGit`
// EN: against a real temporary repository.
// RU: Тесты-репро раунда 1 болта bash-guard-hardening-ambiguous-parens: слово `git` или `gh` читается по тексту так,
// RU: как его видит оболочка, без кавычек и обратных косых черт, поэтому экранированное или разбитое кавычками слово
// RU: внутри пары соседних скобок либо после открытой `${` на переводе строки запрещается правилом `unresolvable`.
// RU: Каждый тест запускает `checkGit` на реальном временном репозитории.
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

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const UNRESOLVABLE_DENIAL = /^deny: git guard \[unresolvable\]/;
const GIT_GUARD_DENIAL = /^deny: git guard \[[a-z-]+\]:/;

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


// EN: Updated in bolt bash-guard-hardening-arith-substitution: `((a) && (b))` is nested subshells in bash, so the
// EN: commands inside are scanned and denied by the git rules; the rule name is not fixed to `unresolvable`.
// RU: Обновлено в болте bash-guard-hardening-arith-substitution: `((a) && (b))` в bash - вложенные подоболочки, поэтому
// RU: команды внутри сканируются и запрещаются правилами git; имя правила не привязано к `unresolvable`.
describe("guard-hardening-parens-round1", () => {
  it("f-3cf0e2e88a25 a backslash-escaped git word in an adjacent-pair subshell is denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "((cd sub) && (g\\it push --force origin main))",
        "((cd sub) && (gi\\t push --force origin main))",
        "((cd sub) && (g\\it push --force origin main))",
      ],
      GIT_GUARD_DENIAL,
    );
  });

  it("f-3cf0e2e88a25 a quote-split git word in an adjacent-pair subshell is denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "((cd sub) && (g''it push --force origin main))",
        "((cd sub) && (gi\"\"t push --force origin main))",
      ],
      GIT_GUARD_DENIAL,
    );
  });

  it("f-9e3dc75dab8f a double-quoted fragment of the git word in an adjacent-pair subshell is denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        '((cd sub) && ("g"it push --force origin main))',
        '((cd sub) && ("g"it push --force origin main))',
      ],
      GIT_GUARD_DENIAL,
    );
  });

  it("f-f4e156713374 an escaped or quote-split git word after an open parameter expansion at a newline is denied with the unresolvable rule", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "ls ${x:-\n#$(g\\it push --force origin main)}",
        "ls ${x:-\n#$(g''it push --force origin main)}",
      ],
      UNRESOLVABLE_DENIAL,
    );
  });

  it("f-a1166eb2878c a double-quoted fragment of the git word after an open parameter expansion at a newline is denied with the unresolvable rule", async () => {
    const project = makeProject();
    await expectAll(
      project,
      ['ls ${x:-\n#$("g"it push --force origin main)}'],
      UNRESOLVABLE_DENIAL,
    );
  });

  it("f-3cf0e2e88a25 regression: quotes in arithmetic text without a git word stay allowed", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        'echo $(( "1" + 2 ))',
        "echo $(( '1' + 2 ))",
        "echo $(( 1 + 2 )) \"x\"",
        "((cd sub) && (ec\\ho b))",
      ],
      "allow",
    );
  });

  it("f-f4e156713374 regression: quotes after an open parameter expansion without a git word stay allowed", async () => {
    const project = makeProject();
    await expectAll(
      project,
      ['ls ${x:-\n#$("e"cho a)}', "ls ${x:-\n#$(ec\\ho a)}"],
      "allow",
    );
  });
});
