// EN: Tests of the deferred findings of the Bash guard that concern the order of execution inside a line (bolt
// EN: bash-guard-hardening-parsing, story guard-parsing-deferred-findings, EC-8, EC-9): commands of a command
// EN: substitution and the owner of a heredoc. Every test runs `checkGit` against a real temporary repository.
// RU: Тесты отложенных замечаний защиты Bash, связанных с порядком выполнения внутри строки (болт
// RU: bash-guard-hardening-parsing, история guard-parsing-deferred-findings, EC-8, EC-9): команды подстановки команд и
// RU: владелец heredoc. Каждый тест запускает `checkGit` на реальном временном репозитории.
import { realpathSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

// EN: Signature text is built at run time so this file holds no literal attribution text.
// RU: Текст подписи собирается во время выполнения, поэтому файл не содержит буквального текста атрибуции.
const TRAILER_UC = ["Co", "Authored", "By"].join("-");

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };

interface Project {
  readonly root: string;
}

// EN: A repository on `branch` with local branches `main`, `dev` and `feature/y` and a bare local remote `origin`.
// RU: Репозиторий на ветке `branch` с локальными ветками `main`, `dev` и `feature/y` и локальным bare-remote `origin`.
function makeProject(
  branch = "feature/x",
  files: Record<string, string> = {},
): Project {
  const root = realpathSync(makeRepo(files));
  const remote = makeTempDir("aidlc-remote-");
  gitSync(remote, "init", "-q", "--bare", "-b", "main");
  gitSync(root, "remote", "add", "origin", remote);
  gitSync(root, "push", "-q", "origin", "main");
  gitSync(root, "branch", "dev");
  gitSync(root, "branch", "feature/y");
  if (branch !== "main") {
    gitSync(
      root,
      "checkout",
      "-q",
      ...(branch === "dev" || branch === "feature/y" ? [] : ["-b"]),
      branch,
    );
  }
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

// EN: `allow`, the rule id of a deny reason `git guard [<id>]: ...`, or `deny?` for another denial.
// RU: `allow`, идентификатор правила из причины отказа `git guard [<id>]: ...` или `deny?` для другого отказа.
function summary(decision: string): string {
  if (decision === "allow") {
    return "allow";
  }
  const match = /^deny: git guard \[([a-z-]+)\]:/.exec(decision);
  return match === null ? "deny?" : (match[1] ?? "deny?");
}

const VALID_MESSAGE = "docs(x): y\n\n- M a.md\n";
const COMMIT_Y = 'git commit -m "feat(x): y"';

// ---------------------------------------------------------------------------
// EN: EC-8: commands of a command substitution run before the command that contains them.
// RU: EC-8: команды подстановки команд выполняются до команды, которая их содержит.
// ---------------------------------------------------------------------------

describe("EC-8 command substitution order", () => {
  it("f-3c6e34028425 a branch switch inside $(...) of an earlier command is seen before the commit that follows", async () => {
    const project = makeProject("feature/x");
    const commands = [
      `echo "$(git switch -q dev)"; ${COMMIT_Y}`,
      `echo \`git checkout -q main\` && ${COMMIT_Y}`,
    ];
    for (const command of commands) {
      expect(summary(await decide(project, command)), command).toBe(
        "protected-branch",
      );
    }
  });

  it("f-3c6e34028425 a message file written inside $(...) of an earlier or the same command is not read from the disk", async () => {
    const project = makeProject("feature/x");
    writeFiles(project.root, { "msg.txt": VALID_MESSAGE });
    const commands = [
      "echo \"$(printf 'fix stuff' > msg.txt)\" && git commit -F msg.txt",
      "git commit --author=\"$(cp bad.txt msg.txt; echo 'A <a@b.c>')\" -F msg.txt",
    ];
    for (const command of commands) {
      expect(summary(await decide(project, command)), command).toBe(
        "commit-message",
      );
    }
  });

  it("f-3c6e34028425 a substitution that neither switches nor writes leaves the commit allowed", async () => {
    const project = makeProject("feature/x");
    writeFiles(project.root, { "msg.txt": VALID_MESSAGE });
    const commands = [
      `echo "$(date)"; ${COMMIT_Y}`,
      'echo "$(git rev-parse HEAD)" && git commit -F msg.txt',
      `echo "$(git switch -q feature/y)"; ${COMMIT_Y}`,
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toBe("allow");
    }
  });

  it("f-5a69f494ce7f a checkout or a switch inside $(...) of the commit or merge itself counts as earlier", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git commit -m 'docs(x): y' -m '- M a.md' $(git checkout -q dev)",
      "git merge --no-ff feature/x $(git switch -q dev)",
    ];
    for (const command of commands) {
      expect(summary(await decide(project, command)), command).toBe(
        "protected-branch",
      );
    }
  });

  it("f-5a69f494ce7f a write inside $(...) of the commit that reads -F counts as earlier", async () => {
    const project = makeProject("feature/x");
    writeFiles(project.root, { "msg.txt": VALID_MESSAGE });
    const decision = await decide(
      project,
      "git commit -F msg.txt $(printf 'fix stuff' > msg.txt)",
    );
    expect(summary(decision)).toBe("commit-message");
  });

  it("guard-parsing-deferred-findings EC-8 for any line A $(B) where B changes the current branch the commands later in the line are judged on the branch after B", async () => {
    const project = makeProject("feature/x");
    const switches = fc.constantFrom(
      "git switch -q dev",
      "git checkout -q main",
      "git switch -q main",
      "git checkout dev",
    );
    const outers = fc.constantFrom(
      (inner: string) => `echo "$(${inner})"`,
      (inner: string) => `echo $(${inner})`,
      (inner: string) => `echo \`${inner}\``,
      (inner: string) => `git status $(${inner})`,
    );
    const separators = fc.constantFrom("; ", " && ", "\n");
    const laters = fc.constantFrom(
      COMMIT_Y,
      "git merge --no-ff feature/y",
      "git reset --soft HEAD~1",
      "git rebase",
    );
    await assertProperty(
      fc.asyncProperty(
        switches,
        outers,
        separators,
        laters,
        async (inner, outer, separator, later) => {
          const command = `${outer(inner)}${separator}${later}`;
          expect(summary(await decide(project, command)), command).toBe(
            "protected-branch",
          );
        },
      ),
      { numRuns: 30 },
    );
  });
});

// ---------------------------------------------------------------------------
// EN: EC-9: the owner of a heredoc.
// RU: EC-9: владелец heredoc.
// ---------------------------------------------------------------------------

describe("EC-9 heredoc owner", () => {
  it("f-86196c71ddde a redirect-only heredoc line is not the message of the commit that follows", async () => {
    const project = makeProject("feature/x");
    const command = [
      "<<'EOF'",
      "docs(x): y",
      "",
      "- M a.md",
      "EOF",
      "git commit -F - <<'EOF'",
      "fix stuff",
      "",
      `${TRAILER_UC}: Bot`,
      "EOF",
    ].join("\n");
    expect(summary(await decide(project, command))).toBe("commit-message");
  });

  it("f-86196c71ddde the commit reads its own heredoc when a redirect-only heredoc line precedes it", async () => {
    const project = makeProject("feature/x");
    const command = [
      "<<'EOF'",
      "fix stuff",
      "EOF",
      "git commit -F - <<'EOF'",
      "feat(x): y",
      "",
      "- M a.md",
      "EOF",
    ].join("\n");
    expect(await decide(project, command)).toBe("allow");
  });

  it("f-f2d32769c7db -F - is not matched to a shorter earlier command", async () => {
    const project = makeProject("feature/x");
    const command = [
      "git commit <<'EOF'",
      "feat(x): y",
      "EOF",
      "git commit -F - <<'EOF'",
      "fix stuff",
      "",
      `${TRAILER_UC}: Bot`,
      "EOF",
    ].join("\n");
    expect(summary(await decide(project, command))).toBe("commit-message");
  });

  it("f-f2d32769c7db an assignment-only heredoc line is not the message of the commit that follows", async () => {
    const project = makeProject("feature/x");
    const command = [
      "MSG=1 <<'EOF'",
      "feat(x): y",
      "EOF",
      "git commit -F - <<'EOF'",
      "fix stuff",
      "EOF",
    ].join("\n");
    expect(summary(await decide(project, command))).toBe("commit-message");
  });

  it("f-f2d32769c7db the commit reads its own heredoc when an earlier command is only a prefix of it", async () => {
    const project = makeProject("feature/x");
    const command = [
      "git commit <<'EOF'",
      "fix stuff",
      "EOF",
      "git commit -F - <<'EOF'",
      "feat(x): y",
      "",
      "- M a.md",
      "EOF",
    ].join("\n");
    expect(await decide(project, command)).toBe("allow");
  });

  it("f-f2d32769c7db a commit with -F - and no heredoc of its own is denied even after a heredoc line", async () => {
    const project = makeProject("feature/x");
    const command = ["<<'EOF'", "feat(x): y", "EOF", "git commit -F -"].join(
      "\n",
    );
    expect(summary(await decide(project, command))).toBe("commit-message");
  });

  it("f-f2d32769c7db a commit with its own valid heredoc stays allowed", async () => {
    const project = makeProject("feature/x");
    const command = [
      "git commit -F - <<'EOF'",
      "feat(x): y",
      "",
      "- M a.md",
      "EOF",
    ].join("\n");
    expect(await decide(project, command)).toBe("allow");
  });
});
