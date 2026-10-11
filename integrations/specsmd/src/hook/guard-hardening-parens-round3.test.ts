// EN: Round-3 repro tests for bolt bash-guard-hardening-ambiguous-parens: text inside an arithmetic construct is not
// EN: skipped by quote bookkeeping. A single-quoted segment that holds a backtick or `$(`, and a backslash pair inside a
// EN: quoted segment, must not hide or alter a following `git` word, which is denied with rule `unresolvable`. Every test
// EN: runs `checkGit` against a real temporary repository.
// RU: Тесты-репро раунда 3 болта bash-guard-hardening-ambiguous-parens: текст внутри арифметической конструкции не
// RU: пропускается учетом кавычек. Одинарно-кавычный сегмент с обратным апострофом или `$(` и пара с обратной косой чертой
// RU: внутри кавычного сегмента не должны скрывать или менять следующее слово `git`, оно запрещается правилом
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
describe("guard-hardening-parens-round3", () => {
  it("f-1c757bdab298 a single-quoted segment with a backtick or an opening substitution in nested subshells does not hide a following git command", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "((cd sub) && (echo '`'; git push --force origin main; echo '`'))",
        "((cd sub) && (echo '$('; git push --force origin main; echo ')'))",
        "((cd sub) && (echo '`'; git push --force origin main; echo '`'))",
        "((cd sub) && (echo '$('; git push --force origin main; echo ')'))",
      ],
      GIT_GUARD_DENIAL,
    );
  });

  it("f-826dea22c02f a backslash pair inside a quoted segment of nested subshells does not alter a following quote-split git word", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "((cd sub) && (echo \"'\\x\"; git'' push --force origin main))",
        "((cd sub) && (echo \"\\\\\"; git'' push --force origin main))",
        "((cd sub) && (echo \"'\\x\"; g\"\"it push --force origin main))",
      ],
      GIT_GUARD_DENIAL,
    );
  });

  it("f-1c757bdab298 regression: quotes in arithmetic text without a git word stay allowed", async () => {
    const project = makeProject();
    await expectAll(
      project,
      [
        "x=$(( '1' + 2 ))",
        "((cd sub) && (echo '`'; echo b; echo '`'))",
        "((cd sub) && (echo \"'\\x\"; echo b))",
      ],
      "allow",
    );
  });

  it("f-1c757bdab298 regression: an inspected git substitution inside arithmetic is judged by the git rules", async () => {
    const project = makeProject();
    await expectAll(
      project,
      ["x=$(( 1 + $(git rev-list --count HEAD) ))"],
      "allow",
    );
  });

  it("f-5e4cae576711 an inspected git substitution after a single-quoted operand inside arithmetic is judged by the git rules", async () => {
    const project = makeProject();
    await expectAll(
      project,
      ["x=$(( '1' + $(git rev-list --count HEAD) ))"],
      "allow",
    );
  });
});
