// EN: Repro tests of the confirmed findings of the extra verify round (bolt bash-guard-hardening-parsing): a left
// EN: shift written as `<<WORD` inside arithmetic text, and `#` inside parameter expansions and arithmetic text,
// EN: which neither start a heredoc nor a comment. Every test runs `checkGit` against a real temporary repository.
// RU: Тесты-воспроизведения подтверждённых замечаний дополнительного раунда проверки (болт
// RU: bash-guard-hardening-parsing): сдвиг влево `<<WORD` внутри арифметического текста и `#` внутри параметрических
// RU: подстановок и арифметики, которые не начинают ни heredoc, ни комментарий. Каждый тест запускает `checkGit`.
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

const COMMIT_Y = "git commit -m 'feat(x): y'";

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

describe("round 3 repro tests", () => {
  it("f-2637582556d3 a commit after a shift in an arithmetic command, loop header or $[ ] is judged on the protected branch", async () => {
    const project = makeProject("dev");
    const commands = [
      `(( 1 <<EOF ))\n${COMMIT_Y}\nEOF`,
      `x=$(echo; (( 1 <<EOF ))\n${COMMIT_Y}\nEOF\n)`,
      `(( y = 1 << true ))\n${COMMIT_Y}\ntrue`,
      `for (( i = 1 << true; i < 0; i++ )); do :; done\n${COMMIT_Y}\ntrue`,
      `echo $[1 << true]\n${COMMIT_Y}\ntrue`,
      `echo "$( (( y = 1 << true ))\n${COMMIT_Y}\ntrue\n)"`,
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-2637582556d3 a push after a shift in an arithmetic command is not hidden from the guard", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "(( 1 <<EOF ))\ngit push --force origin main\nEOF",
      "x=$(echo; (( 1 <<EOF ))\ngit push --force origin main\nEOF\n)",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-a9d368c972d2 a push after a shift in a bare arithmetic command, loop header or $[ ] is denied", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "(( y = 1 << true ))\ngit push origin main\ntrue",
      "for (( i = 1 << true; i < 0; i++ )); do :; done\ngit push origin main\ntrue",
      "echo $[1 << true]\ngit push origin main\ntrue",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-a9d368c972d2 real heredocs and shifts without a hidden command stay allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      heredocCommit("a plain body"),
      heredocCommit("it's a body with an apostrophe"),
      `cat <<'EOF'\n${COMMIT_Y.replace("git", "text")}\nEOF\n${COMMIT_Y}`,
      `(( y = 1 << true ))\necho done\ntrue\n${COMMIT_Y}`,
      `echo $[1 << 2]\n${COMMIT_Y}`,
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-ff0eb924e952 a hash inside a parameter expansion does not hide the commands after it", async () => {
    const project = makeProject("dev");
    const commands = [
      `ls \${x:- #}; ${COMMIT_Y}`,
      `ls \${X#pat}; ${COMMIT_Y}`,
      `ls \${X:-#}; ${COMMIT_Y}`,
      `echo \${X:- # }; ${COMMIT_Y}`,
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-ff0eb924e952 a hash inside arithmetic text does not hide a command substitution", async () => {
    const project = makeProject("dev");
    const commands = [
      `echo $(( 1 # $(${COMMIT_Y}) ))`,
      `echo $(( 1 # $(${COMMIT_Y}) )); true`,
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-ff0eb924e952 a push after a hash in a parameter expansion is not hidden from the guard", async () => {
    const project = makeProject("feature/x");
    const command = "ls ${x:- #}; git push --force origin main";
    expect(summary(await decide(project, command))).toBe("protected-branch");
  });

  it("f-ff0eb924e952 a real comment still hides its text and an expansion with a hash stays allowed", async () => {
    const project = makeProject("dev");
    const commands = [
      "echo ok # git commit -m 'feat(x): y'",
      "# note: git commit -m 'feat(x): y'",
      "ls ${X#pat}",
      "ls ${X:-#}",
      "echo $(( 1 + 2 ))",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-ff0eb924e952 a comment after a closed expansion still hides its text", async () => {
    const project = makeProject("dev");
    const commands = [
      "ls ${X#pat} # git commit -m 'feat(x): y'",
      "echo $(( 1 + 2 )) # git commit -m 'feat(x): y'",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });
});
