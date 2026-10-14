// EN: Tests of story guard-parsing-deferred-findings AC-2 (bolt bash-guard-hardening-parsing): a git command line whose
// EN: subcommand, branch operand or message source cannot be resolved statically is denied with a git guard reason.
// EN: Every test runs `checkGit` against a real temporary repository.
// RU: Тесты AC-2 истории guard-parsing-deferred-findings (болт bash-guard-hardening-parsing): командная строка git, у
// RU: которой подкоманду, операнд-ветку или источник сообщения нельзя определить статически, запрещается причиной
// RU: защиты git. Каждый тест запускает `checkGit` на реальном временном репозитории.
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
const UNRESOLVABLE_DENIAL = /^deny: git guard \[unresolvable\]:/;

interface Project {
  readonly root: string;
}

// EN: A repository on `feature/x` with local branches `main`, `dev` and `feature/y`, a bare local remote `origin` and a
// EN: valid message file `msg.txt`.
// RU: Репозиторий на `feature/x` с локальными ветками `main`, `dev` и `feature/y`, локальным bare-remote `origin` и
// RU: корректным файлом сообщения `msg.txt`.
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

describe("AC-2 lines that cannot be resolved statically", () => {
  it("guard-parsing-deferred-findings AC-2 a subcommand produced by a variable or a substitution is denied with the unresolvable rule", async () => {
    const project = makeProject();
    const commands = [
      "git $SUB",
      "git $SUB origin main",
      "git ${SUB} status",
      'git "$SUB" status',
      'git "$(echo push)" origin main',
      "git `echo status`",
      "git -C . $SUB",
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(
        UNRESOLVABLE_DENIAL,
      );
    }
  });

  it("guard-parsing-deferred-findings AC-2 a branch operand produced by a variable or a substitution is denied with the unresolvable rule", async () => {
    const project = makeProject();
    const commands = [
      "git checkout $BRANCH",
      "git switch ${BRANCH}",
      'git switch "$(git rev-parse --abbrev-ref HEAD)"',
      'git checkout "$BRANCH"',
      "git checkout `echo dev`",
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(
        UNRESOLVABLE_DENIAL,
      );
    }
  });

  it("guard-parsing-deferred-findings AC-2 a created branch name produced by a variable is denied by the guard", async () => {
    const project = makeProject();
    const commands = ['git checkout -b "$NAME"', "git switch -c $NAME"];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });

  it("guard-parsing-deferred-findings AC-2 a message source produced by a variable, a substitution or standard input is denied by the guard", async () => {
    const project = makeProject();
    const commands = [
      "git commit -F $FILE",
      'git commit -F "$FILE"',
      "git commit -F <(printf 'feat(x): y')",
      'git commit -m "$M"',
      'git commit -m "feat(x): $(date)"',
      "git commit -F -",
      "printf 'feat(x): y' | git commit -F -",
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });

  it("guard-parsing-deferred-findings AC-2 an unknown global option and an unterminated quote in a git line are denied by the guard", async () => {
    const project = makeProject();
    const commands = [
      "git --frobnicate status",
      "git --frobnicate x push origin feature/x",
      'git commit -m "feat(x): y',
      "git status 'abc",
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });

  it("guard-parsing-deferred-findings AC-2 lines that resolve statically and lines without git stay allowed", async () => {
    const project = makeProject();
    const commands = [
      "git status",
      "git checkout feature/y",
      "git switch feature/y",
      'git commit -m "feat(x): y"',
      "git commit -F msg.txt",
      "git commit -F - <<'EOF'\nfeat(x): y\nEOF",
      "git log $REV",
      'git diff "$(git merge-base HEAD main)"',
      "git add $FILES",
      'git checkout -- "$FILE"',
      "git -C . status",
      "echo 'abc",
      'echo "$VAR" "$(date)"',
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toBe("allow");
    }
  });

  it("guard-parsing-deferred-findings AC-2 for any git line whose subcommand, branch operand or message source is produced by an expansion the guard denies with a git guard reason", async () => {
    const project = makeProject();
    const variables = fc.stringMatching(/^[A-Z][A-Z0-9_]{0,8}$/);
    const commandsInside = fc.constantFrom("date", "whoami", "echo x");
    const expansions = fc.oneof(
      variables.map((name) => `$${name}`),
      variables.map((name) => `\${${name}}`),
      variables.map((name) => `"$${name}"`),
      commandsInside.map((inside) => `$(${inside})`),
      commandsInside.map((inside) => `"$(${inside})"`),
      commandsInside.map((inside) => `\`${inside}\``),
    );
    const lines: fc.Arbitrary<(expansion: string) => string> = fc.constantFrom(
      (expansion: string) => `git ${expansion}`,
      (expansion: string) => `git ${expansion} origin main`,
      (expansion: string) => `git checkout ${expansion}`,
      (expansion: string) => `git switch ${expansion}`,
      (expansion: string) => `git commit -m ${expansion}`,
      (expansion: string) => `git commit -F ${expansion}`,
    );
    await assertProperty(
      fc.asyncProperty(lines, expansions, async (line, expansion) => {
        const command = line(expansion);
        expect(await decide(project, command), command).toMatch(
          GIT_GUARD_DENIAL,
        );
      }),
      { numRuns: 60 },
    );
  });
});
