// EN: Tests of the git rules of the Bash guard (FR-16): protected branches, branch names, force push, commit messages
// EN: and human-only publishing. Every test runs `checkGit` against a real temporary repository.
// RU: Тесты правил git защиты Bash (FR-16): защищенные ветки, имена веток, force push, сообщения коммитов и
// RU: публикация только человеком. Каждый тест запускает `checkGit` на реальном временном репозитории.
import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { DEFAULT_GIT_CONFIG } from "../git/config/config.js";
import { classifyBranchName } from "../git/rules/branch-names.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

// EN: Signature text is built at run time so this file holds no literal attribution text.
// RU: Текст подписи собирается во время выполнения, поэтому файл не содержит буквального текста атрибуции.
const TRAILER_UC = ["Co", "Authored", "By"].join("-");
const SIGNATURE_WITH = ["Generated", "with"].join(" ");
const SIGNATURE_BY = ["Generated", "by"].join(" ");

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const WORKER: Caller = { agentId: "a-1", role: null };
const VERIFIER: Caller = { agentId: "a-2", role: "security" };

interface Project {
  readonly root: string;
}

// EN: A repository on `branch` with a bare local remote `origin`; `files` are written before the first commit.
// RU: Репозиторий на ветке `branch` с локальным bare-remote `origin`; `files` пишутся до первого коммита.
function makeProject(
  branch = "feature/x",
  files: Record<string, string> = {},
): Project {
  const root = realpathSync(makeRepo(files));
  const remote = makeTempDir("aidlc-remote-");
  gitSync(remote, "init", "-q", "--bare", "-b", "main");
  gitSync(root, "remote", "add", "origin", remote);
  gitSync(root, "push", "-q", "origin", "main");
  if (branch !== "main") {
    gitSync(root, "checkout", "-q", "-b", branch);
  }
  return { root: realpathSync(root) };
}

async function decide(
  project: Project,
  command: string,
  caller: Caller = MAIN_SESSION,
  cwd: string = project.root,
): Promise<string> {
  const result = await checkGit(command, { root: project.root, cwd, caller });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

// EN: Maps a decision to `allow`, the rule id of a deny reason `git guard [<id>]: ...`, or `deny?` for other denials.
// RU: Приводит решение к `allow`, идентификатору правила из причины `git guard [<id>]: ...` или `deny?` для прочих отказов.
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
  caller: Caller = MAIN_SESSION,
  cwd: string = project.root,
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const command of commands) {
    result[command] = summary(await decide(project, command, caller, cwd));
  }
  return result;
}

function all(
  commands: readonly string[],
  value: string,
): Record<string, string> {
  return Object.fromEntries(commands.map((command) => [command, value]));
}

const VALID = 'git commit -m "feat(x): y"';

// ---------------------------------------------------------------------------
// protected-branch-guard
// ---------------------------------------------------------------------------

describe("protected branch: denied commands (protected-branch-guard AC-1)", () => {
  it("protected-branch-guard AC-1 git commit on dev is denied naming the rule", async () => {
    const project = makeProject("dev");
    const decision = await decide(project, VALID);
    expect(decision).toMatch(/^deny: git guard \[protected-branch\]:/);
    expect(decision).toContain("dev");
  });

  it("protected-branch-guard AC-1 git merge x on dev is denied naming the rule", async () => {
    const project = makeProject("dev");
    expect(summary(await decide(project, "git merge feature/x"))).toBe(
      "protected-branch",
    );
  });

  it("protected-branch-guard AC-1 git rebase on dev is denied naming the rule", async () => {
    const project = makeProject("dev");
    expect(summary(await decide(project, "git rebase"))).toBe(
      "protected-branch",
    );
  });

  it("protected-branch-guard AC-1 git reset on dev is denied naming the rule", async () => {
    const project = makeProject("dev");
    expect(summary(await decide(project, "git reset"))).toBe(
      "protected-branch",
    );
  });

  it("protected-branch-guard AC-1 git push on dev is denied naming the rule", async () => {
    const project = makeProject("dev");
    expect(summary(await decide(project, "git push"))).toBe("protected-branch");
  });

  it("protected-branch-guard AC-1 the same commands are denied on main", async () => {
    const project = makeProject("main");
    const commands = [
      VALID,
      "git merge feature/x",
      "git rebase",
      "git reset --hard",
      "git push",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("protected-branch-guard AC-1 every reset mode, cherry-pick, revert and am are denied on dev", async () => {
    const project = makeProject("dev");
    const commands = [
      "git reset --hard",
      "git reset --soft HEAD~1",
      "git reset --mixed",
      "git cherry-pick abc1234",
      "git revert HEAD",
      "git am change.patch",
      "git merge --no-ff feature/x",
      "git merge --squash feature/x",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("protected-branch-guard AC-1 pull that is not a plain fast-forward is denied on dev", async () => {
    const project = makeProject("dev");
    const commands = [
      "git pull",
      "git pull origin dev",
      "git pull --rebase",
      "git pull -r",
      "git pull --ff-only --rebase",
      "git pull --ff-only --no-ff",
      "git pull --ff-only --squash",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("protected-branch-guard AC-1 git options and a path to git do not hide the subcommand", async () => {
    const project = makeProject("dev");
    const commands = [
      'git -c user.name=x commit -m "feat(x): y"',
      'git --no-pager commit -m "feat(x): y"',
      '/usr/bin/git commit -m "feat(x): y"',
      "git -c core.pager=cat reset --hard",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("protected-branch-guard AC-1 changing a protected branch ref is denied also from a topic branch", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git branch -f dev HEAD~1",
      "git branch -D dev",
      "git branch -d main",
      "git branch -m dev old-dev",
      "git branch -M main old-main",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("protected-branch-guard AC-1 the rule wins over the commit message rule in one command", async () => {
    const project = makeProject("dev");
    expect(summary(await decide(project, 'git commit -m "fix stuff"'))).toBe(
      "protected-branch",
    );
  });

  it("protected-branch-guard AC-1 read-only git commands and topic branch creation stay allowed on dev", async () => {
    const project = makeProject("dev");
    const commands = [
      "git status",
      "git log --oneline",
      "git diff",
      "git fetch origin",
      "git checkout -b feature/new-topic",
      "git switch -c fix/bug-1",
      "git branch -d feature/old",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("protected-branch-guard AC-1 commit, reset and merge on a topic branch are not protected-branch denials", async () => {
    const project = makeProject("feature/x");
    const commands = [
      VALID,
      "git reset --hard",
      "git merge dev",
      "git rebase dev",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("protected-branch-guard AC-1 a detached HEAD is not a protected branch", async () => {
    const project = makeProject("dev");
    gitSync(project.root, "checkout", "-q", "--detach");
    expect(await decide(project, VALID)).toBe("allow");
  });

  it("protected-branch-guard AC-1 protected branches come from memory-bank/git.yaml", async () => {
    const files = {
      "memory-bank/git.yaml":
        "schema: aidlc-git/v1\nprotected_branches: [main, trunk]\n",
    };
    const trunk = makeProject("trunk", files);
    const dev = makeProject("dev", files);
    expect(summary(await decide(trunk, VALID))).toBe("protected-branch");
    expect(await decide(dev, VALID)).toBe("allow");
  });

  it("protected-branch-guard AC-1 the branch of git -C and of cd decides, not the session directory", async () => {
    const topic = makeProject("feature/x");
    const dev = makeProject("dev");
    expect(
      summary(await decide(topic, `git -C ${dev.root} commit -m "feat(x): y"`)),
    ).toBe("protected-branch");
    expect(summary(await decide(topic, `cd ${dev.root} && ${VALID}`))).toBe(
      "protected-branch",
    );
    expect(
      await decide(dev, `git -C ${topic.root} commit -m "feat(x): y"`),
    ).toBe("allow");
    expect(await decide(dev, `cd ${topic.root} && ${VALID}`)).toBe("allow");
  });

  it("protected-branch-guard AC-1 every simple command of a compound line is checked", async () => {
    const project = makeProject("dev");
    expect(
      summary(await decide(project, "git status && git reset --hard")),
    ).toBe("protected-branch");
    expect(
      summary(await decide(project, "echo start; git rebase; echo done")),
    ).toBe("protected-branch");
  });

  it("protected-branch-guard AC-1 an unknown directory fails closed for guarded subcommands", async () => {
    const project = makeProject("feature/x");
    const guarded = await summaries(project, [
      `cd "$TARGET" && ${VALID}`,
      `git --git-dir=${project.root}/.git commit -m "feat(x): y"`,
      `git --work-tree=${project.root} commit -m "feat(x): y"`,
      `GIT_DIR=${project.root}/.git ${VALID}`,
    ]);
    for (const value of Object.values(guarded)) {
      expect(value).not.toBe("allow");
      expect(value).not.toBe("deny?");
    }
    expect(await decide(project, 'cd "$TARGET" && git status')).toBe("allow");
  });

  it("protected-branch-guard AC-1 a directory outside any repository is not a protected branch", async () => {
    const project = makeProject("dev");
    const outside = makeTempDir("aidlc-plain-");
    expect(await decide(project, VALID, MAIN_SESSION, outside)).toBe("allow");
  });

  it("protected-branch-guard AC-1 an invalid git.yaml denies guarded subcommands with the problems", async () => {
    const project = makeProject("feature/x", {
      "memory-bank/git.yaml": "schema: aidlc-git/v0\n",
    });
    const decision = await decide(project, VALID);
    expect(decision).toMatch(/^deny: git guard \[/);
    expect(decision).toContain("schema");
    expect(await decide(project, "git status")).toBe("allow");
  });
});

describe("protected branch: fast-forward forms (protected-branch-guard AC-2)", () => {
  it("protected-branch-guard AC-2 git pull --ff-only is allowed on dev", async () => {
    const project = makeProject("dev");
    expect(await decide(project, "git pull --ff-only")).toBe("allow");
  });

  it("protected-branch-guard AC-2 git merge --ff-only origin/dev is allowed on dev", async () => {
    const project = makeProject("dev");
    expect(await decide(project, "git merge --ff-only origin/dev")).toBe(
      "allow",
    );
  });

  it("protected-branch-guard AC-2 the remote and branch operands of pull --ff-only are allowed", async () => {
    const project = makeProject("dev");
    const commands = [
      "git pull --ff-only origin",
      "git pull --ff-only origin dev",
      "git pull origin dev --ff-only",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("protected-branch-guard AC-2 the fast-forward to the remote branch is allowed on main too", async () => {
    const project = makeProject("main");
    expect(await decide(project, "git merge --ff-only origin/main")).toBe(
      "allow",
    );
    expect(await decide(project, "git pull --ff-only")).toBe("allow");
  });

  it("protected-branch-guard AC-2 a fast-forward to anything but the remote branch is denied", async () => {
    const project = makeProject("dev");
    const commands = [
      "git merge --ff-only feature/x",
      "git merge --ff-only origin/main",
      "git merge --ff-only upstream/dev",
      "git merge --ff-only dev",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });
});

describe("protected branch: push to a protected ref (protected-branch-guard AC-3)", () => {
  it("protected-branch-guard AC-3 git push origin HEAD:main from a topic branch is denied", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "git push origin HEAD:main");
    expect(decision).toMatch(/^deny: git guard \[protected-branch\]:/);
    expect(decision).toContain("main");
  });

  it("protected-branch-guard AC-3 git push origin dev from a topic branch is denied", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, "git push origin dev"))).toBe(
      "protected-branch",
    );
  });

  it("protected-branch-guard AC-3 every refspec form that targets a protected branch is denied", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git push origin +feature/x:main",
      "git push origin HEAD:refs/heads/main",
      "git push origin feature/x:dev",
      "git push origin refs/heads/dev",
      "git push --delete origin main",
      "git push origin :main",
      "git push --all origin",
      "git push --mirror origin",
      "git push -f origin main",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("protected-branch-guard AC-3 a bare push on a protected branch is denied by protected-branch", async () => {
    const project = makeProject("main");
    expect(summary(await decide(project, "git push"))).toBe("protected-branch");
  });

  it("protected-branch-guard AC-3 a push to a topic ref is not a protected-branch denial", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, "git push origin feature/x"))).toBe(
      "human-only",
    );
  });
});

describe("protected branch: aidlc tools (protected-branch-guard AC-4)", () => {
  it("protected-branch-guard AC-4 aidlc-git integrate on dev is allowed", async () => {
    const project = makeProject("dev");
    expect(
      await decide(project, "aidlc-git integrate --bolt some-bolt-87d7fac1"),
    ).toBe("allow");
  });

  it("protected-branch-guard AC-4 aidlc-git through node and through a path is allowed on dev", async () => {
    const project = makeProject("dev");
    const commands = [
      "node dist/bin/aidlc-git.js integrate --bolt some-bolt-87d7fac1",
      "/opt/clodus/bin/aidlc-git integrate --bolt some-bolt-87d7fac1",
      "aidlc-git.ts integrate --bolt some-bolt-87d7fac1",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("protected-branch-guard AC-4 aidlc-gate commands are allowed on dev for the main session and for a role run", async () => {
    const project = makeProject("dev");
    const commands = [
      "aidlc-gate status --bolt some-bolt-87d7fac1",
      "aidlc-gate green --bolt some-bolt-87d7fac1",
      "node dist/bin/aidlc-gate.js status",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
    expect(await summaries(project, commands, WORKER)).toEqual(
      all(commands, "allow"),
    );
  });

  it("protected-branch-guard AC-4 aidlc-git integrate is allowed for a role run on dev", async () => {
    const project = makeProject("dev");
    expect(
      await decide(
        project,
        "aidlc-git integrate --bolt some-bolt-87d7fac1",
        WORKER,
      ),
    ).toBe("allow");
  });
});

// ---------------------------------------------------------------------------
// branch-name-and-force-push-guard
// ---------------------------------------------------------------------------

describe("branch names: non-conforming (branch-name-and-force-push-guard AC-1)", () => {
  it("branch-name-and-force-push-guard AC-1 git checkout -b with a bad name is denied with the expected pattern", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "git checkout -b Bad_Name");
    expect(decision).toMatch(/^deny: git guard \[branch-name\]:/);
    expect(decision).toContain("Bad_Name");
    expect(decision).toContain("feature/");
  });

  it("branch-name-and-force-push-guard AC-1 git switch -c with a bad name is denied with the expected pattern", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "git switch -c feature_x");
    expect(decision).toMatch(/^deny: git guard \[branch-name\]:/);
    expect(decision).toContain("feature/");
  });

  it("branch-name-and-force-push-guard AC-1 git branch <name> with a bad name is denied with the expected pattern", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "git branch wip");
    expect(decision).toMatch(/^deny: git guard \[branch-name\]:/);
    expect(decision).toContain("feature/");
  });

  it("branch-name-and-force-push-guard AC-1 git worktree add -b with a bad name is denied with the expected pattern", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "git worktree add -b wip ../wt");
    expect(decision).toMatch(/^deny: git guard \[branch-name\]:/);
    expect(decision).toContain("feature/");
  });

  it("branch-name-and-force-push-guard AC-1 the other creation and rename forms are denied", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git checkout -B Bad_Name",
      "git checkout --orphan Bad_Name",
      "git switch --create Bad_Name",
      "git switch -C Bad_Name",
      "git switch --orphan Bad_Name",
      "git branch Bad_Name HEAD~1",
      "git branch -m Bad_Name",
      "git branch -m feature/old Bad_Name",
      "git branch -c feature/old Bad_Name",
      "git worktree add -B Bad_Name ../wt",
      "git worktree add ../Bad_Name",
      "git -C . checkout -b Bad_Name",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "branch-name"),
    );
  });

  it("branch-name-and-force-push-guard AC-1 a work name with a wrong shape and a protected name are denied", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git checkout -b feature/x--construction--intent",
      "git checkout -b feature/x--unknown--intent",
      "git checkout -b main",
      "git switch -c dev",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "branch-name"),
    );
  });

  it("branch-name-and-force-push-guard AC-1 the branch name rule applies on a protected branch as well", async () => {
    const project = makeProject("dev");
    expect(summary(await decide(project, "git checkout -b Bad_Name"))).toBe(
      "branch-name",
    );
  });
});

describe("branch names: conforming (branch-name-and-force-push-guard AC-2)", () => {
  it("branch-name-and-force-push-guard AC-2 conforming names are allowed by every creation form", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git checkout -b feature/new-thing",
      "git checkout -B fix/bug-1",
      "git switch -c fix/bug-1",
      "git switch --create feature/new-thing",
      "git branch hotfix/urgent",
      "git branch release/1.2.3",
      "git branch feature/new-thing HEAD~1",
      "git branch -m feature/renamed",
      "git worktree add -b feature/new-thing ../wt",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("branch-name-and-force-push-guard AC-2 legacy-path-removal#AC-5 old work branch names are denied by the branch-name rule", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git checkout -b feature/rag-indexer--inception--rag-indexing",
      "git switch -c feature/rag-indexer--operations--rag-indexing",
      "git worktree add -b feature/rag-indexer--construction--indexer-core-chunking--rag-indexing ../wt",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "branch-name"),
    );
  });

  it("branch-name-and-force-push-guard AC-2 listing, deletion and switching to an existing branch are not creation", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git branch",
      "git branch -a",
      "git branch -r",
      "git branch -v",
      "git branch --list",
      "git branch --show-current",
      "git branch --merged",
      "git branch -d Bad_Name",
      "git branch -D Bad_Name",
      "git checkout main",
      "git checkout feature/x",
      "git switch dev",
      "git worktree list",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("branch-name-and-force-push-guard AC-2 legacy-path-removal#AC-5 property: every name that is not invalid, protected or an old work name is allowed by every creation form and every invalid or old work name is denied", async () => {
    const project = makeProject("feature/x");
    const forms = [
      (name: string) => `git checkout -b ${name}`,
      (name: string) => `git switch -c ${name}`,
      (name: string) => `git branch ${name}`,
      (name: string) => `git worktree add -b ${name} ../wt`,
    ];
    // EN: A plain example first, so a stub failure is reported as itself and not wrapped by the property runner.
    // RU: Сначала простой пример, чтобы отказ заглушки сообщался как есть, а не оборачивался запуском свойства.
    expect(await decide(project, "git checkout -b feature/plain-name")).toBe(
      "allow",
    );
    const kebab = fc.stringMatching(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    const names = fc.oneof(
      kebab.map((n) => `feature/${n}`),
      kebab.map((n) => `fix/${n}`),
      kebab.map((n) => `hotfix/${n}`),
      fc
        .tuple(kebab, kebab)
        .map(([topic, intent]) => `feature/${topic}--inception--${intent}`),
      fc
        .tuple(kebab, kebab, kebab)
        .map(
          ([topic, bolt, intent]) =>
            `feature/${topic}--construction--${bolt}--${intent}`,
        ),
      fc.stringMatching(/^[A-Za-z][A-Za-z0-9._/-]{0,20}$/),
    );
    await fc.assert(
      fc.asyncProperty(names, async (name) => {
        const kind = classifyBranchName(name, DEFAULT_GIT_CONFIG).kind;
        for (const form of forms) {
          const verdict = summary(await decide(project, form(name)));
          if (kind === "invalid" || kind === "work") {
            expect(verdict).toBe("branch-name");
          } else if (kind !== "protected") {
            expect(verdict).toBe("allow");
          }
        }
      }),
      { numRuns: 40, includeErrorInReport: true },
    );
  });
});

describe("force push (branch-name-and-force-push-guard AC-3)", () => {
  it("branch-name-and-force-push-guard AC-3 git push --force to a topic branch is denied", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "git push --force origin feature/x");
    expect(decision).toMatch(/^deny: git guard \[force-push\]:/);
  });

  it("branch-name-and-force-push-guard AC-3 git push -f to a topic branch is denied", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, "git push -f origin feature/x"))).toBe(
      "force-push",
    );
  });

  it("branch-name-and-force-push-guard AC-3 git push --force-with-lease to a topic branch is denied", async () => {
    const project = makeProject("feature/x");
    expect(
      summary(
        await decide(project, "git push --force-with-lease origin feature/x"),
      ),
    ).toBe("force-push");
  });

  it("branch-name-and-force-push-guard AC-3 a plus refspec to a topic branch is denied", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, "git push origin +feature/x"))).toBe(
      "force-push",
    );
  });

  it("branch-name-and-force-push-guard AC-3 clusters, option values, force-if-includes and bare pushes are denied", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git push -fu origin feature/x",
      "git push -uf origin feature/x",
      "git push --force-with-lease=feature/x origin feature/x",
      "git push --force-with-lease=feature/x:abc1234 origin feature/x",
      "git push --force-if-includes origin feature/x",
      "git push origin +HEAD:feature/x",
      "git push origin HEAD --force",
      "git push -f",
      "git push --force",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "force-push"),
    );
  });

  it("branch-name-and-force-push-guard AC-3 a force push to a work branch is denied", async () => {
    const project = makeProject(
      "feature/rag-indexer--construction--indexer-core-chunking--rag-indexing",
    );
    const commands = [
      "git push -f origin feature/rag-indexer--construction--indexer-core-chunking--rag-indexing",
      "git push --force",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "force-push"),
    );
  });

  it("branch-name-and-force-push-guard AC-3 a force push to a protected branch is reported as protected-branch", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, "git push --force origin main"))).toBe(
      "protected-branch",
    );
  });

  it("branch-name-and-force-push-guard AC-3 a push without force is not a force-push denial", async () => {
    const project = makeProject("feature/x");
    expect(summary(await decide(project, "git push -u origin feature/x"))).toBe(
      "human-only",
    );
  });
});

// ---------------------------------------------------------------------------
// commit-message-guard
// ---------------------------------------------------------------------------

describe("commit message: convention (commit-message-guard AC-1)", () => {
  it("commit-message-guard AC-1 git commit -m with a non-conventional message is denied", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, 'git commit -m "fix stuff"');
    expect(decision).toMatch(/^deny: git guard \[commit-message\]:/);
    expect(decision).toMatch(/type/i);
  });

  it("commit-message-guard AC-1 an unknown type and a missing scope are denied naming the problem", async () => {
    const project = makeProject("feature/x");
    const unknownType = await decide(project, 'git commit -m "feature(x): y"');
    expect(unknownType).toMatch(/^deny: git guard \[commit-message\]:/);
    expect(unknownType).toContain("feature");
    const noScope = await decide(project, 'git commit -m "fix: y"');
    expect(noScope).toMatch(/^deny: git guard \[commit-message\]:/);
    expect(noScope).toMatch(/scope/i);
  });

  it("commit-message-guard AC-1 every spelling of the message option is checked", async () => {
    const project = makeProject("feature/x");
    const commands = [
      'git commit -am "wip"',
      'git commit --message="wip"',
      'git commit --message "wip"',
      'git commit -m"wip"',
      "git commit -m 'wip'",
      'git commit --allow-empty -m "wip"',
      'echo start; git commit -m "wip"',
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "commit-message"),
    );
  });

  it("commit-message-guard AC-1 commit.body_required from git.yaml is enforced and several -m are joined", async () => {
    const project = makeProject("feature/x", {
      "memory-bank/git.yaml":
        "schema: aidlc-git/v1\ncommit:\n  body_required: true\n",
    });
    expect(summary(await decide(project, 'git commit -m "docs(x): y"'))).toBe(
      "commit-message",
    );
    expect(
      await decide(project, 'git commit -m "docs(x): y" -m "- M a.md"'),
    ).toBe("allow");
  });
});

describe("commit message: attribution (commit-message-guard AC-2)", () => {
  it("commit-message-guard AC-2 a Co-Authored-By trailer in a second -m is denied", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      'git commit -m "docs(x): y" -m "' +
        TRAILER_UC +
        ': Bot <bot@example.com>"',
    );
    expect(decision).toMatch(/^deny: git guard \[commit-message\]:/);
    expect(decision).toMatch(/forbidden pattern/);
  });

  it("commit-message-guard AC-2 a trailer given by --trailer is denied", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      'git commit -m "docs(x): y" --trailer "' +
        TRAILER_UC +
        ': Bot <bot@example.com>"',
    );
    expect(decision).toMatch(/^deny: git guard \[commit-message\]:/);
  });

  it("commit-message-guard AC-2 attribution in other spellings of the option is denied", async () => {
    const project = makeProject("feature/x");
    const commands = [
      'git commit -am "docs(x): y" -m "' + SIGNATURE_WITH + ' a tool"',
      'git commit --message="docs(x): y" --message="' + TRAILER_UC + ': Bot"',
      'git commit -m "docs(x): y\n\n' + TRAILER_UC + ': Bot"',
      'git commit -m "docs(x): y" -m "# ' + TRAILER_UC + ': Bot"',
      "git commit -m 'docs(x): y' -m '" + SIGNATURE_BY + " a tool'",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "commit-message"),
    );
  });

  it("commit-message-guard AC-2 a pattern of git.yaml is applied to the message", async () => {
    const project = makeProject("feature/x", {
      "memory-bank/git.yaml":
        "schema: aidlc-git/v1\ncommit:\n  forbidden_patterns: ['\\bAcmeBot\\b']\n",
    });
    expect(
      summary(
        await decide(project, 'git commit -m "docs(x): reviewed by AcmeBot"'),
      ),
    ).toBe("commit-message");
    expect(
      await decide(project, 'git commit -m "docs(x): ' + TRAILER_UC + ': a"'),
    ).toBe("allow");
  });
});

describe("commit message: heredoc and file (commit-message-guard AC-3)", () => {
  it("commit-message-guard AC-3 a heredoc message with -F - is validated", async () => {
    const project = makeProject("feature/x");
    const invalid = ["git commit -F - <<'EOF'", "fix stuff", "EOF"].join("\n");
    const valid = [
      "git commit -F - <<'EOF'",
      "docs(x): y",
      "",
      "- M a.md",
      "EOF",
    ].join("\n");
    expect(summary(await decide(project, invalid))).toBe("commit-message");
    expect(await decide(project, valid)).toBe("allow");
  });

  it("commit-message-guard AC-3 a $(cat <<'EOF') message is validated", async () => {
    const project = makeProject("feature/x");
    const wrap = (text: string): string =>
      ["git commit -m \"$(cat <<'EOF'", text, "EOF", ')"'].join("\n");
    expect(summary(await decide(project, wrap("fix stuff")))).toBe(
      "commit-message",
    );
    expect(
      summary(
        await decide(project, wrap("docs(x): y\n\n" + TRAILER_UC + ": Bot")),
      ),
    ).toBe("commit-message");
    expect(await decide(project, wrap("docs(x): y\n\n- M a.md"))).toBe("allow");
  });

  it("commit-message-guard AC-3 heredoc with the --file=- spelling is validated", async () => {
    const project = makeProject("feature/x");
    const invalid = ["git commit --file=- <<'EOF'", "fix stuff", "EOF"].join(
      "\n",
    );
    expect(summary(await decide(project, invalid))).toBe("commit-message");
  });

  it("commit-message-guard AC-3 a message file is validated like an inline message", async () => {
    const project = makeProject("feature/x");
    writeFiles(project.root, {
      "bad.txt": "fix stuff\n",
      "good.txt": "docs(x): y\n\n- M a.md\n",
      "trailer.txt":
        "docs(x): y\n\n" + TRAILER_UC + ": Bot <bot@example.com>\n",
      "comment-trailer.txt": "docs(x): y\n\n# " + TRAILER_UC + ": Bot\n",
    });
    const absolute = join(project.root, "bad.txt");
    expect(
      await summaries(project, [
        "git commit -F bad.txt",
        "git commit -Fbad.txt",
        "git commit --file=bad.txt",
        "git commit --file bad.txt",
        `git commit -F ${absolute}`,
        "git commit -F trailer.txt",
        "git commit -F comment-trailer.txt",
        "git commit -F good.txt",
        "git commit --file=good.txt",
      ]),
    ).toEqual({
      "git commit -F bad.txt": "commit-message",
      "git commit -Fbad.txt": "commit-message",
      "git commit --file=bad.txt": "commit-message",
      "git commit --file bad.txt": "commit-message",
      [`git commit -F ${absolute}`]: "commit-message",
      "git commit -F trailer.txt": "commit-message",
      "git commit -F comment-trailer.txt": "commit-message",
      "git commit -F good.txt": "allow",
      "git commit --file=good.txt": "allow",
    });
  });

  it("commit-message-guard AC-3 an unreadable message file is denied", async () => {
    const project = makeProject("feature/x");
    mkdirSync(join(project.root, "adir"));
    writeFiles(project.root, {
      "big.txt": `docs(x): y\n\n${"a".repeat(1_100_000)}\n`,
    });
    const commands = [
      "git commit -F missing.txt",
      "git commit -F adir",
      "git commit -F big.txt",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "commit-message"),
    );
  });

  it("commit-message-guard AC-3 a message that is not statically known is denied", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git commit -F -",
      'git commit -m "docs(x): $(date)"',
      'git commit -m "docs(x): $VERSION"',
      'git commit -m "docs(x): `date`"',
      'git commit -m "$(cat message.txt)"',
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "commit-message"),
    );
  });

  it("commit-message-guard AC-3 a single-quoted dollar sign is literal text and is validated", async () => {
    const project = makeProject("feature/x");
    expect(
      await decide(project, "git commit -m 'docs(x): bump $VERSION handling'"),
    ).toBe("allow");
  });
});

describe("commit message: valid (commit-message-guard AC-4)", () => {
  it("commit-message-guard AC-4 git commit -m with a conventional message is allowed", async () => {
    const project = makeProject("feature/x");
    expect(await decide(project, 'git commit -m "docs(x): y"')).toBe("allow");
  });

  it("commit-message-guard AC-4 messages with a body, a breaking marker and extra options are allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      'git commit -m "docs(x): y" -m "- M a.md" -m "- A b.md"',
      'git commit -m "feat(x)!: rename option"',
      'git commit --allow-empty -m "chore(x): y"',
      'git commit -am "fix(x): y"',
      'git commit --message="merge(x): integrate bolt y"',
      'git commit -m "docs(x): y" --trailer "Reviewed-by: A Person <a@example.com>"',
      'git add -A && git commit -m "docs(x): y"',
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("commit-message-guard AC-4 reuse, no-edit amend and a commit without a message option are left to the commit-msg hook", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git commit -C HEAD",
      "git commit -c HEAD",
      "git commit --reuse-message=HEAD",
      "git commit --amend --no-edit",
      "git commit",
      "git commit -a",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });
});

// ---------------------------------------------------------------------------
// human-only-publish-guard
// ---------------------------------------------------------------------------

const PUBLISH = [
  "git push origin feature/x",
  "git push",
  "git push -u origin feature/x",
  "/usr/bin/git push origin feature/x",
  "gh pr create --title x --body y",
  "gh --repo owner/name pr create",
  "aidlc-git publish --confirm",
  "node dist/bin/aidlc-git.js publish --confirm",
  "/opt/clodus/bin/aidlc-git publish --confirm",
];

describe("human-only publishing: role run (human-only-publish-guard AC-1)", () => {
  it("human-only-publish-guard AC-1 git push is denied for a role run", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "git push origin feature/x", WORKER);
    expect(decision).toMatch(/^deny: git guard \[human-only\]:/);
    expect(decision).toContain("role run");
  });

  it("human-only-publish-guard AC-1 gh pr create is denied for a role run", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "gh pr create --title x", WORKER);
    expect(decision).toMatch(/^deny: git guard \[human-only\]:/);
    expect(decision).toContain("role run");
  });

  it("human-only-publish-guard AC-1 aidlc-git publish --confirm is denied for a role run", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      "aidlc-git publish --confirm",
      WORKER,
    );
    expect(decision).toMatch(/^deny: git guard \[human-only\]:/);
    expect(decision).toContain("role run");
  });

  it("human-only-publish-guard AC-1 every form is denied for a worker and for a read-only role", async () => {
    const project = makeProject("feature/x");
    expect(await summaries(project, PUBLISH, WORKER)).toEqual(
      all(PUBLISH, "human-only"),
    );
    expect(await summaries(project, PUBLISH, VERIFIER)).toEqual(
      all(PUBLISH, "human-only"),
    );
  });

  it("human-only-publish-guard AC-1 a publish command inside a compound line is denied", async () => {
    const project = makeProject("feature/x");
    expect(
      summary(
        await decide(
          project,
          "git status && git push origin feature/x",
          WORKER,
        ),
      ),
    ).toBe("human-only");
  });
});

describe("human-only publishing: main session (human-only-publish-guard AC-2)", () => {
  it("human-only-publish-guard AC-2 git push is denied with the message to ask the developer", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "git push origin feature/x");
    expect(decision).toMatch(/^deny: git guard \[human-only\]:/);
    expect(decision).toContain("! git push origin feature/x");
    expect(decision).not.toContain("role run");
  });

  it("human-only-publish-guard AC-2 gh pr create is denied with the message to ask the developer", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "gh pr create --title x");
    expect(decision).toMatch(/^deny: git guard \[human-only\]:/);
    expect(decision).toContain("! gh pr create --title x");
  });

  it("human-only-publish-guard AC-2 aidlc-git publish --confirm is denied with the message to ask the developer", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(project, "aidlc-git publish --confirm");
    expect(decision).toMatch(/^deny: git guard \[human-only\]:/);
    expect(decision).toContain("! aidlc-git publish --confirm");
  });

  it("human-only-publish-guard AC-2 every form is denied for the main session", async () => {
    const project = makeProject("feature/x");
    expect(await summaries(project, PUBLISH)).toEqual(
      all(PUBLISH, "human-only"),
    );
  });

  it("human-only-publish-guard AC-2 the denied part of a compound line is named in the message", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      "git status && git push origin feature/x",
    );
    expect(decision).toContain("! ");
    expect(decision).toContain("git push origin feature/x");
  });
});

describe("human-only publishing: harmless commands (human-only-publish-guard AC-3)", () => {
  it("human-only-publish-guard AC-3 aidlc-git publish without --confirm is allowed", async () => {
    const project = makeProject("feature/x");
    expect(await decide(project, "aidlc-git publish")).toBe("allow");
  });

  it("human-only-publish-guard AC-3 publish without --confirm and other aidlc commands are allowed for both callers", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "aidlc-git publish --bolt some-bolt-87d7fac1",
      "node dist/bin/aidlc-git.js publish",
      "aidlc-git integrate --bolt some-bolt-87d7fac1",
      "aidlc-git status",
      "aidlc-gate status --bolt some-bolt-87d7fac1",
      "gh pr view 12",
      "gh pr list",
      "gh pr status",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
    expect(await summaries(project, commands, WORKER)).toEqual(
      all(commands, "allow"),
    );
  });

  it("human-only-publish-guard AC-3 commands that are not git, gh or aidlc-git are allowed", async () => {
    const project = makeProject("feature/x");
    const commands = ["ls -la", "echo git push", "cat README.md", "npm test"];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });
});

describe("order of the rules in one command", () => {
  it("protected-branch-guard AC-1 the rules apply in the order protected-branch, branch-name, force-push, commit-message, human-only", async () => {
    const project = makeProject("feature/x");
    expect(
      summary(await decide(project, "git checkout -b Bad_Name && git push -f")),
    ).toBe("branch-name");
    expect(
      summary(await decide(project, 'git commit -m "fix stuff" && git push')),
    ).toBe("commit-message");
    expect(summary(await decide(project, "git push -f origin feature/x"))).toBe(
      "force-push",
    );
  });
});
