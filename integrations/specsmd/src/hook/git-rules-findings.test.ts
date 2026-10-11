// EN: Repro tests of the review findings of round 1 for the git rules of the Bash guard (FR-16). Every test runs
// EN: `checkGit` against a real temporary repository.
// RU: Тесты-воспроизведения замечаний ревью раунда 1 к правилам git защиты Bash (FR-16). Каждый тест запускает
// RU: `checkGit` на реальном временном репозитории.
import { realpathSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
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
const WORKER: Caller = { agentId: "a-1", role: null };

interface Project {
  readonly root: string;
}

// EN: A repository on `branch` with local branches `main` and `dev` and a bare local remote `origin`.
// RU: Репозиторий на ветке `branch` с локальными ветками `main` и `dev` и локальным bare-remote `origin`.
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
  if (branch !== "main") {
    gitSync(
      root,
      "checkout",
      "-q",
      ...(branch === "dev" ? [] : ["-b"]),
      branch,
    );
  }
  return { root: realpathSync(root) };
}

async function decide(
  project: Project,
  command: string,
  caller: Caller = MAIN_SESSION,
): Promise<string> {
  const result = await checkGit(command, {
    root: project.root,
    cwd: project.root,
    caller,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

function summary(decision: string): string {
  if (decision === "allow") {
    return "allow";
  }
  const match = /^deny: git guard \[([a-z-]+)\]:/.exec(decision);
  return match === null ? "deny?" : (match[1] ?? "deny?");
}

describe("findings: branch name reason (branch-name-and-force-push-guard AC-1)", () => {
  it("f-e30e1d21e294 a protected name as a new branch name is denied with the expected pattern", async () => {
    const project = makeProject("feature/x");
    for (const command of ["git switch -c dev", "git checkout -b main"]) {
      const decision = await decide(project, command);
      expect(decision).toMatch(/^deny: git guard \[branch-name\]:/);
      expect(decision).toContain("feature/");
    }
  });
});

describe("findings: branch switched earlier in the line (protected-branch-guard AC-1)", () => {
  it("f-b2ac2f0d3443 a merge after a checkout of dev in the same line is not allowed", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      "git checkout dev && git merge --no-ff feature/x",
    );
    expect(decision).toMatch(/^deny: /);
  });

  it("f-09876f841042 a commit after a switch to main in the same line is not allowed", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      'git switch main; git commit -m "feat(x): y"',
    );
    expect(decision).toMatch(/^deny: /);
  });
});

describe("findings: -F file and heredoc (commit-message-guard AC-3)", () => {
  it("f-079dd65f82ae a message file written earlier in the same line is not read from the disk", async () => {
    const project = makeProject("feature/x", {});
    writeFiles(project.root, { "msg.txt": "docs(x): y\n\n- M a.md\n" });
    const decision = await decide(
      project,
      "printf 'fix stuff' > msg.txt && git commit -F msg.txt",
    );
    expect(decision).toMatch(/^deny: /);
  });

  it("f-facc0cdcde70 each -F - takes its own heredoc body", async () => {
    const project = makeProject("feature/x");
    const command = [
      "cat <<'EOF' > notes.txt",
      "feat(x): y",
      "EOF",
      "git commit -F - <<'EOF'",
      "fix stuff",
      "",
      TRAILER_UC + ": Bot",
      "EOF",
    ].join("\n");
    expect(summary(await decide(project, command))).toBe("commit-message");
  });
});

describe("findings: trailers (commit-message-guard AC-2)", () => {
  it("f-68823e7a891a a --trailer in the key=value form is validated like the Key: value form", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      'git commit -m "docs(x): y" --trailer "Co-Authored-By=Bot <bot@example.com>"',
    );
    expect(decision).toMatch(/^deny: git guard \[commit-message\]:/);
  });

  it("f-8bb9d9209357 a commit with only --trailer message sources goes through the message rule", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      'git commit --trailer "' + TRAILER_UC + ': Bot <bot@example.com>"',
    );
    expect(decision).toMatch(/^deny: git guard \[commit-message\]:/);
  });
});

describe("findings: protected branch operands and push (protected-branch-guard)", () => {
  it("f-bf63893bc6d0 git rebase <upstream> <protected> from another branch is denied", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, "git rebase main dev"))).toBe(
      "protected-branch",
    );
  });

  it("f-398fed092526 property: a push to a protected ref is denied from any current branch", async () => {
    const branches = [
      "main",
      "dev",
      "feature/x",
      "fix/y",
      "hotfix/z",
      "release/1.2.3",
    ];
    const targets = ["main", "dev", "HEAD:main", "HEAD:refs/heads/dev"];
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...branches),
        fc.constantFrom(...targets),
        async (branch, target) => {
          const project = makeProject(branch);
          const decision = await decide(project, `git push origin ${target}`);
          return /^deny: git guard \[protected-branch\]:/.test(decision);
        },
      ),
      { numRuns: 12 },
    );
  });
});

describe("findings: publishing and global options (human-only-publish-guard AC-1)", () => {
  it("f-1ded85b670c9 gh pr new is denied for a role run like gh pr create", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, "gh pr new --title x", WORKER))).toBe(
      "human-only",
    );
  });

  it("f-c299f2cac7b2 a global option with a value does not hide the subcommand", async () => {
    const project = makeProject("feature/x");
    expect(
      summary(
        await decide(
          project,
          "git --attr-source HEAD push origin feature/x",
          WORKER,
        ),
      ),
    ).toBe("human-only");
    expect(
      summary(
        await decide(project, 'git --attr-source HEAD commit -m "fix stuff"'),
      ),
    ).toBe("commit-message");
  });
});
