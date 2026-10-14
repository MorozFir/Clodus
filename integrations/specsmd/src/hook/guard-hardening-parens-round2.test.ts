// EN: Round-2 repro tests for bolt bash-guard-hardening-ambiguous-parens: a backslash followed by a newline is a line
// EN: continuation that the shell deletes, so a `git` or `gh` word split by it is still the word `git` or `gh`. Inside an
// EN: adjacent parenthesis pair or after an open `${` at a newline it is denied with rule `unresolvable`. Every test runs
// EN: `checkGit` against a real temporary repository.
// RU: Тесты-репро раунда 2 болта bash-guard-hardening-ambiguous-parens: обратная косая черта с переводом строки - это
// RU: продолжение строки, которое оболочка удаляет, поэтому слово `git` или `gh`, разбитое им, остается словом `git` или
// RU: `gh`. Внутри пары соседних скобок либо после открытой `${` на переводе строки оно запрещается правилом
// RU: `unresolvable`. Каждый тест запускает `checkGit` на реальном временном репозитории.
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
describe("guard-hardening-parens-round2", () => {
  it("f-d6714928d5b9 a git or gh word split by a line continuation in an adjacent-pair subshell is denied", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "((cd sub) && (gi\\\nt push --force origin main))",
        "((cd sub) && (g\\\nit push --force origin main))",
        "((cd sub) && (g\\\nit push --force origin main))",
      ],
      GIT_GUARD_DENIAL,
    );
  });

  it("f-d6714928d5b9 a git word split by a line continuation after an open parameter expansion at a newline is denied with the unresolvable rule", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "ls ${x:-\n#$(gi\\\nt push --force origin main)}",
        "ls ${x:-\n#$(g\\\nh pr merge)}",
      ],
      UNRESOLVABLE_DENIAL,
    );
  });

  it("f-d6714928d5b9 regression: arithmetic text with a line continuation and no git word stays allowed", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "echo $(( 1 +\\\n2 ))",
        "((cd sub) && (ec\\\nho b))",
        "ls ${x:-\n#$(ec\\\nho a)}",
      ],
      "allow",
    );
  });
});
