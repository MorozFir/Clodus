// EN: Repro tests of the confirmed findings of verify round 1 (bolt bash-guard-hardening-parsing): heredoc bodies in
// EN: command substitutions, a background list with cd, dynamic branch operands, cleanup modes of -m/-F messages and
// EN: pull refspecs. Every test runs `checkGit` against a real temporary repository.
// RU: Тесты-воспроизведения подтверждённых замечаний раунда 1 проверки (болт bash-guard-hardening-parsing): тела
// RU: heredoc в подстановках команд, фоновый список с cd, динамические операнды-ветки, режимы очистки сообщений -m/-F и
// RU: refspec у pull. Каждый тест запускает `checkGit` на реальном временном репозитории.
import { realpathSync, writeFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
} from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

// EN: Signature text is built at run time so this file holds no literal attribution text.
// RU: Текст подписи собирается во время выполнения, поэтому файл не содержит буквального текста атрибуции.
const TRAILER_UC = ["Co", "Authored", "By"].join("-");
const SCISSORS = "# ------------------------ >8 ------------------------";
const GIT_GUARD_DENIAL = /^deny: git guard \[[a-z-]+\]:/;
const COMMIT_Y = 'git commit -m "feat(x): y"';

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };

interface Project {
  readonly root: string;
}

// EN: A repository on `branch` with local branches `main`, `dev` and `feature/y` and a bare local remote `origin`.
// RU: Репозиторий на ветке `branch` с локальными ветками `main`, `dev` и `feature/y` и локальным bare-remote `origin`.
function makeProject(branch = "feature/x"): Project {
  const root = realpathSync(makeRepo({ "msg.txt": "feat(x): y\n" }));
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

async function summaries(
  project: Project,
  commands: readonly string[],
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const command of commands) {
    result[command] = summary(await decide(project, command));
  }
  return result;
}

function all(
  commands: readonly string[],
  value: string,
): Record<string, string> {
  return Object.fromEntries(commands.map((command) => [command, value]));
}

function heredocCommit(body: string): string {
  return `git commit -m "$(cat <<'EOF'\nfeat(x): y\n\n${body}\nEOF\n)"`;
}

describe("round 1 repro tests", () => {
  it("f-14056386fa69 a heredoc body with an apostrophe stays an allowed commit message", async () => {
    const project = makeProject();
    const commands = [
      heredocCommit("it's a valid body"),
      heredocCommit("the user's note and don't panic"),
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-14056386fa69 a heredoc body with a closing parenthesis and quotes stays an allowed commit message", async () => {
    const project = makeProject();
    const commands = [
      heredocCommit('call f(x) then "quote" and (nested) text'),
      heredocCommit('one " double quote and ) paren'),
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-14056386fa69 a forbidden trailer in a heredoc body with an apostrophe is denied by the commit-message rule", async () => {
    const project = makeProject();
    const command = heredocCommit(`it's done\n\n${TRAILER_UC}: Bot`);
    expect(summary(await decide(project, command))).toBe("commit-message");
  });

  it("f-32db5d9f828e a cd followed by a commit in a background list moves the commit to the new directory", async () => {
    const project = makeProject("feature/x");
    const other = makeProject("dev");
    const command = `cd ${other.root} && ${COMMIT_Y} &`;
    expect(summary(await decide(project, command))).toBe("protected-branch");
  });

  it("f-32db5d9f828e a cd to a topic branch repository before a background commit stays allowed", async () => {
    const project = makeProject("dev");
    const other = makeProject("feature/x");
    const command = `cd ${other.root} && ${COMMIT_Y} &`;
    expect(await decide(project, command)).toBe("allow");
  });

  it("f-d8ed68ef6cc8 a dynamic branch operand of rebase, branch or push is denied with a git guard reason", async () => {
    const project = makeProject();
    const unresolvable = [
      'git rebase main "$B"',
      'git rebase --root "$B"',
      'git branch -D "$B"',
      'git rebase main "$(git rev-parse dev)"',
    ];
    expect(await summaries(project, unresolvable)).toEqual(
      all(unresolvable, "unresolvable"),
    );
    // EN: Push and branch -f are already refused by other rules; the reason keeps the generic prefix.
    // RU: Push и branch -f уже запрещены другими правилами; причина сохраняет общий префикс.
    for (const command of ['git branch -f "$B" HEAD', 'git push origin "$B"']) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });

  it("f-d8ed68ef6cc8 the literal topic branch counterparts of rebase, branch and push stay allowed", async () => {
    const project = makeProject();
    const commands = ["git rebase main feature/y", "git branch -D feature/y"];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-785358f1125f a dynamic branch operand of branch -m and rebase with an upstream is denied with a git guard reason", async () => {
    const project = makeProject();
    const commands = [
      'git branch -D "$B"',
      'git branch -m "$B" old',
      'git branch -f "$B" HEAD',
      'git rebase origin/dev "$BR"',
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });

  it("f-785358f1125f literal topic names for branch -m and rebase with an upstream stay allowed", async () => {
    const project = makeProject();
    const commands = [
      "git branch -m feature/y feature/z",
      "git rebase origin/dev feature/y",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-55aa048f53a0 --cleanup=scissors with -m validates the text after a scissors line", async () => {
    const project = makeProject();
    const command = `git commit --cleanup=scissors -m "feat(x): y" -m "${SCISSORS}" -m "${TRAILER_UC}: Bot"`;
    expect(summary(await decide(project, command))).toBe("commit-message");
  });

  it("f-55aa048f53a0 --cleanup=scissors with the editor still cuts the message at the scissors line", async () => {
    const project = makeProject();
    const commands = [
      `git commit -e --cleanup=scissors -m "feat(x): y" -m "${SCISSORS}" -m "${TRAILER_UC}: Bot"`,
      `git commit --edit --cleanup=scissors -m "feat(x): y" -m "${SCISSORS}" -m "${TRAILER_UC}: Bot"`,
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-b7e5d72f49bb --cleanup=strip with -m validates the text after a scissors line", async () => {
    const project = makeProject();
    const command = `git commit --cleanup=strip -m "feat(x): y" -m "${SCISSORS}" -m "${TRAILER_UC}: Bot"`;
    expect(summary(await decide(project, command))).toBe("commit-message");
  });

  it("f-b7e5d72f49bb --cleanup=strip with -m still drops comment lines only and keeps a valid message allowed", async () => {
    const project = makeProject();
    const command = `git commit --cleanup=strip -m "feat(x): y" -m "# a comment" -m "- M a.md"`;
    expect(await decide(project, command)).toBe("allow");
  });

  it("f-b7e5d72f49bb a scissors line in a message file read with -F is validated as a whole without the editor", async () => {
    const project = makeProject();
    const file = `${project.root}/scissors-msg.txt`;
    writeFileSync(
      file,
      `feat(x): y\n\n${SCISSORS}\n${TRAILER_UC}: Bot\n`,
      "utf8",
    );
    const command = `git commit --cleanup=scissors -F ${file}`;
    expect(summary(await decide(project, command))).toBe("commit-message");
  });

  it("f-4623f4a55c9b git pull with a protected refspec destination is denied from a topic branch", async () => {
    const project = makeProject();
    const commands = [
      "git pull origin +feature/x:main",
      "git pull . feature/x:main",
      "git pull origin x:refs/heads/dev",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-4623f4a55c9b git pull without a protected destination stays allowed on a topic branch", async () => {
    const project = makeProject();
    const commands = [
      "git pull origin main",
      "git pull origin feature/x",
      "git pull origin main:feature/y",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-63a279829456 git pull from the local repository into dev is denied like fetch", async () => {
    const project = makeProject();
    const fetchCommand = "git fetch . feature/x:dev";
    const pullCommand = "git pull . feature/x:dev";
    expect(summary(await decide(project, fetchCommand))).toBe(
      "protected-branch",
    );
    expect(summary(await decide(project, pullCommand))).toBe(
      "protected-branch",
    );
  });
});
