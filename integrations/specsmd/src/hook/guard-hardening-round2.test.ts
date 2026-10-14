// EN: Repro tests of the confirmed findings of verify round 2 (bolt bash-guard-hardening-parsing): heredoc detection
// EN: inside arithmetic and parameter expansions, here-strings, dynamic start points of git branch, abbreviated
// EN: --no-edit and the dynamic source of branch -m. Every test runs `checkGit` against a real temporary repository.
// RU: Тесты-воспроизведения подтверждённых замечаний раунда 2 проверки (болт bash-guard-hardening-parsing): поиск
// RU: heredoc внутри арифметических и параметрических подстановок, here-string, динамические начальные точки git branch,
// RU: сокращённый --no-edit и динамический источник branch -m. Каждый тест запускает `checkGit` на временном репозитории.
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

// EN: Signature text is built at run time so this file holds no literal attribution text.
// RU: Текст подписи собирается во время выполнения, поэтому файл не содержит буквального текста атрибуции.
const TRAILER_UC = ["Co", "Authored", "By"].join("-");
const SCISSORS = "# ------------------------ >8 ------------------------";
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

describe("round 2 repro tests", () => {
  it("f-07b9d07ec77c a git commit after a shift or a pattern text that looks like a heredoc is judged on the protected branch", async () => {
    const project = makeProject("dev");
    const commands = [
      `echo "$(echo $((1 << EOF))\n${COMMIT_Y}\nEOF\n)"`,
      `echo "$(echo $((1<<EOF))\n${COMMIT_Y}\nEOF\n)"`,
      `echo "$(echo \${X#<<EOF}\n${COMMIT_Y}\nEOF\n)"`,
      `echo "$(echo $((1 << EOF\n))\n${COMMIT_Y}\nEOF\n)"`,
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-07b9d07ec77c a push after a shift that looks like a heredoc is not hidden from the guard", async () => {
    const project = makeProject("feature/x");
    const command = `echo "$(echo $((1 << EOF))\ngit push origin main\nEOF\n)"`;
    expect(summary(await decide(project, command))).toBe("protected-branch");
  });

  it("f-07b9d07ec77c a commit message built by a real heredoc stays allowed on a topic branch", async () => {
    const project = makeProject("feature/x");
    const commands = [
      heredocCommit("a plain body"),
      heredocCommit("it's a body with an apostrophe"),
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-07b9d07ec77c a shift without a hidden command on a topic branch stays allowed", async () => {
    const project = makeProject("feature/x");
    const command = `echo "$(echo $((1 << EOF))\necho done\nEOF\n)"; ${COMMIT_Y}`;
    expect(await decide(project, command)).toBe("allow");
  });

  it("f-db956c5568fc a here-string in a multi-line substitution keeps the line parseable", async () => {
    const project = makeProject("feature/x");
    const commands = [
      `echo "$(cat <<< word\n)"; ${COMMIT_Y}`,
      `echo "$(cat <<<word\n)"; ${COMMIT_Y}`,
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-db956c5568fc a protected-branch commit after a here-string in a substitution is still denied by its rule", async () => {
    const project = makeProject("dev");
    const command = `echo "$(cat <<< word\n)"; ${COMMIT_Y}`;
    expect(summary(await decide(project, command))).toBe("protected-branch");
  });

  it("f-1c334d8f774a git branch with a dynamic start point or copy source stays allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      'git branch feature/new "$START"',
      'git branch feature/new "$(git rev-parse HEAD)"',
      'git branch -c "$SRC" feature/new',
      'git branch --copy "$SRC" feature/new',
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-1c334d8f774a a dynamic name that is created, copied to, deleted or moved stays unresolvable", async () => {
    const project = makeProject("feature/x");
    const commands = [
      'git branch "$B" HEAD',
      'git branch "$B"',
      'git branch -c feature/y "$B"',
      'git branch -D "$B"',
      'git branch -m feature/y "$B"',
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "unresolvable"),
    );
  });

  it("f-1c334d8f774a a forced branch with a dynamic name is denied with a git guard reason", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, 'git branch -f "$B" HEAD'))).not.toBe(
      "allow",
    );
  });

  it("f-6354f9f2b6c5 an abbreviated --no-edit after -e decides like the full spelling", async () => {
    const project = makeProject("feature/x");
    const tail = `--cleanup=scissors -m "feat(x): y" -m "${SCISSORS}" -m "${TRAILER_UC}: Bot"`;
    const full = summary(
      await decide(project, `git commit -e --no-edit ${tail}`),
    );
    expect(full).toBe("commit-message");
    for (const spelling of ["--no-ed", "--no-e"]) {
      expect(
        summary(await decide(project, `git commit -e ${spelling} ${tail}`)),
        spelling,
      ).toBe(full);
    }
  });

  it("f-6354f9f2b6c5 a valid message with an abbreviated --no-edit stays allowed", async () => {
    const project = makeProject("feature/x");
    const command = `git commit -e --no-ed -m "feat(x): y"`;
    expect(await decide(project, command)).toBe("allow");
  });

  it("f-0e0c10db2cad every accepted abbreviation of --no-edit after -e validates the whole message", async () => {
    const project = makeProject("feature/x");
    const tail = `--cleanup=scissors -m "feat(x): y" -m "${SCISSORS}" -m "${TRAILER_UC}: Bot"`;
    const commands = ["--no-edi", "--no-ed", "--no-edit"].map(
      (spelling) => `git commit -e ${spelling} ${tail}`,
    );
    expect(await summaries(project, commands)).toEqual(
      all(commands, "commit-message"),
    );
  });

  it("f-0e0c10db2cad -e without the negation still cuts the message at the scissors line", async () => {
    const project = makeProject("feature/x");
    const command = `git commit -e --cleanup=scissors -m "feat(x): y" -m "${SCISSORS}" -m "${TRAILER_UC}: Bot"`;
    expect(await decide(project, command)).toBe("allow");
  });

  it("f-cb13b5fcda39 a dynamic source of branch -m with a valid new name is denied as unresolvable", async () => {
    const project = makeProject("feature/x");
    expect(
      summary(await decide(project, 'git branch -m "$B" feature/ok')),
    ).toBe("unresolvable");
  });

  it("f-cb13b5fcda39 a dynamic new name of branch -m is denied as unresolvable and a literal pair stays allowed", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, 'git branch -m old "$B"'))).toBe(
      "unresolvable",
    );
    expect(await decide(project, "git branch -m feature/y feature/ok")).toBe(
      "allow",
    );
  });
});
