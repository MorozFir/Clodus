// EN: Tests of the deferred findings of the Bash guard that concern option parsing and branch switching (bolt
// EN: bash-guard-hardening-parsing, story guard-parsing-deferred-findings, EC-1, EC-5, EC-6, EC-7): option abbreviations,
// EN: `git rebase`, switching forms and ref writers. Every test runs `checkGit` against a real temporary repository.
// RU: Тесты отложенных замечаний защиты Bash, связанных с разбором опций и переключением веток (болт
// RU: bash-guard-hardening-parsing, история guard-parsing-deferred-findings, EC-1, EC-5, EC-6, EC-7): сокращения опций,
// RU: `git rebase`, формы переключения и запись ссылок. Каждый тест запускает `checkGit` на реальном временном репозитории.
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

interface Project {
  readonly root: string;
}

// EN: A repository on `branch` with local branches `main` and `dev`, a local topic branch `feature/y` and a bare local
// EN: remote `origin`; `files` are written before the first commit.
// RU: Репозиторий на ветке `branch` с локальными ветками `main` и `dev`, локальной тематической веткой `feature/y` и
// RU: локальным bare-remote `origin`; `files` пишутся до первого коммита.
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
  caller: Caller = MAIN_SESSION,
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const command of commands) {
    result[command] = summary(await decide(project, command, caller));
  }
  return result;
}

function all(
  commands: readonly string[],
  value: string,
): Record<string, string> {
  return Object.fromEntries(commands.map((command) => [command, value]));
}

const COMMIT_Y = 'git commit -m "feat(x): y"';

// ---------------------------------------------------------------------------
// EN: EC-1: option abbreviations.
// RU: EC-1: сокращения опций.
// ---------------------------------------------------------------------------

describe("EC-1 option abbreviations of switch, checkout and branch", () => {
  it("f-72c23ea72acc an abbreviated creating option of switch or checkout with a protected name is denied by the branch-name rule", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git switch --force-c dev HEAD",
      "git switch --force-cre dev HEAD",
      "git switch --cr dev",
      "git switch --creat=dev",
      "git switch --orph dev",
      "git checkout --orph dev",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "branch-name"),
    );
  });

  it("f-72c23ea72acc an abbreviated creating option of switch or checkout with a topic name stays allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git switch --force-c feature/z HEAD",
      "git switch --cr feature/z",
      "git switch --creat=feature/z",
      "git checkout --orph feature/z",
      "git switch --disc dev",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-72c23ea72acc an abbreviated delete, move, copy or force option of branch on a protected name is denied by the protected-branch rule", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git branch --dele dev",
      "git branch --mov dev feature/z",
      "git branch --cop feature/z main",
      "git branch --forc dev HEAD",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-72c23ea72acc abbreviated delete and move options of branch on topic names stay allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git branch --dele feature/y",
      "git branch --mov feature/y feature/z",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("guard-parsing-deferred-findings EC-1 an unknown or ambiguous option in front of a protected operand of switch, checkout or branch is denied by the guard", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git switch --zzz dev",
      "git switch --c dev HEAD",
      "git checkout --zzz dev",
      "git branch --co dev HEAD",
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });

  it("guard-parsing-deferred-findings EC-1 abbreviated push options are treated like the full options", async () => {
    const project = makeProject("feature/x");
    const forced = [
      "git push --force-w origin feature/x",
      "git push --force-i origin feature/x",
    ];
    const everything = ["git push --mir origin", "git push --al origin"];
    expect(await summaries(project, forced)).toEqual(all(forced, "force-push"));
    expect(await summaries(project, everything)).toEqual(
      all(everything, "protected-branch"),
    );
  });
});

// EN: Long options of the subcommands, as git(1) parses them; an abbreviation is unambiguous when exactly one of them
// EN: starts with it.
// RU: Длинные опции подкоманд, как их разбирает git(1); сокращение однозначно, если с него начинается ровно одна опция.
const SWITCH_OPTIONS = [
  "--conflict",
  "--create",
  "--detach",
  "--discard-changes",
  "--force",
  "--force-create",
  "--guess",
  "--ignore-other-worktrees",
  "--merge",
  "--orphan",
  "--overwrite-ignore",
  "--progress",
  "--quiet",
  "--recurse-submodules",
  "--track",
];
const CHECKOUT_OPTIONS = [
  ...SWITCH_OPTIONS.filter((name) => name !== "--create"),
  "--ignore-skip-worktree-bits",
  "--no-overlay",
  "--overlay",
  "--patch",
  "--pathspec-file-nul",
  "--pathspec-from-file",
  "--ours",
  "--theirs",
];
const REBASE_OPTIONS = [
  "--abort",
  "--apply",
  "--autosquash",
  "--autostash",
  "--committer-date-is-author-date",
  "--continue",
  "--edit-todo",
  "--empty",
  "--exec",
  "--force-rebase",
  "--fork-point",
  "--gpg-sign",
  "--ignore-date",
  "--ignore-whitespace",
  "--interactive",
  "--keep-base",
  "--keep-empty",
  "--merge",
  "--no-ff",
  "--no-stat",
  "--no-verify",
  "--onto",
  "--quiet",
  "--quit",
  "--rebase-merges",
  "--reapply-cherry-picks",
  "--reschedule-failed-exec",
  "--rerere-autoupdate",
  "--reset-author-date",
  "--root",
  "--show-current-patch",
  "--signoff",
  "--skip",
  "--stat",
  "--strategy",
  "--strategy-option",
  "--update-refs",
  "--verbose",
  "--verify",
  "--whitespace",
];
const CONFIG_OPTIONS = [
  "--add",
  "--all",
  "--blob",
  "--bool",
  "--bool-or-int",
  "--bool-or-str",
  "--comment",
  "--default",
  "--edit",
  "--expiry-date",
  "--file",
  "--fixed-value",
  "--get",
  "--get-all",
  "--get-color",
  "--get-colorbool",
  "--get-regexp",
  "--get-urlmatch",
  "--global",
  "--includes",
  "--int",
  "--list",
  "--local",
  "--name-only",
  "--null",
  "--path",
  "--regexp",
  "--remove-section",
  "--rename-section",
  "--replace-all",
  "--show-origin",
  "--show-scope",
  "--system",
  "--type",
  "--unset",
  "--unset-all",
  "--url",
  "--value",
  "--worktree",
];

// EN: Unambiguous abbreviations of `full` of at least `min` characters (with the dashes) that stop before the full name.
// RU: Однозначные сокращения `full` не короче `min` символов (с дефисами), не совпадающие с полным именем.
function abbreviationsOf(
  full: string,
  universe: readonly string[],
  min: number,
): string[] {
  const result: string[] = [];
  for (let length = min; length < full.length; length += 1) {
    const prefix = full.slice(0, length);
    if (universe.filter((name) => name.startsWith(prefix)).length === 1) {
      result.push(prefix);
    }
  }
  return result;
}

interface OptionCase {
  readonly full: string;
  readonly universe: readonly string[];
  readonly line: (option: string) => string;
  readonly expected: string;
}

const OPTION_CASES: readonly OptionCase[] = [
  {
    full: "--force-create",
    universe: SWITCH_OPTIONS,
    line: (option) => `git switch ${option} dev HEAD`,
    expected: "branch-name",
  },
  {
    full: "--orphan",
    universe: CHECKOUT_OPTIONS,
    line: (option) => `git checkout ${option} dev`,
    expected: "branch-name",
  },
  {
    full: "--onto",
    universe: REBASE_OPTIONS,
    line: (option) => `git rebase ${option} feature/x feature/x dev`,
    expected: "protected-branch",
  },
  {
    full: "--root",
    universe: REBASE_OPTIONS,
    line: (option) => `git rebase --onto feature/x ${option} dev`,
    expected: "protected-branch",
  },
  {
    full: "--unset-all",
    universe: CONFIG_OPTIONS,
    line: (option) => `git config ${option} core.hooksPath`,
    expected: "hooks-config",
  },
  {
    full: "--remove-section",
    universe: CONFIG_OPTIONS,
    line: (option) => `git config ${option} core`,
    expected: "hooks-config",
  },
  {
    full: "--rename-section",
    universe: CONFIG_OPTIONS,
    line: (option) => `git config ${option} foo core`,
    expected: "hooks-config",
  },
  {
    full: "--file",
    universe: CONFIG_OPTIONS,
    line: (option) =>
      `git config ${option} .git/config core.hooksPath /dev/null`,
    expected: "hooks-config",
  },
  {
    full: "--type",
    universe: CONFIG_OPTIONS,
    line: (option) => `git config ${option} path core.hooksPath /dev/null`,
    expected: "hooks-config",
  },
  {
    full: "--comment",
    universe: CONFIG_OPTIONS,
    line: (option) => `git config ${option} note core.hooksPath /dev/null`,
    expected: "hooks-config",
  },
];

describe("EC-1 property: an unambiguous abbreviation decides like the full option", () => {
  it("guard-parsing-deferred-findings EC-1 for any option of the parsed subcommands and any unambiguous abbreviation the decision equals the decision of the full spelling", async () => {
    const project = makeProject("feature/x");
    const optionCase = fc.constantFrom(...OPTION_CASES);
    await assertProperty(
      fc.asyncProperty(optionCase, fc.nat(), async (item, seed) => {
        const abbreviations = abbreviationsOf(item.full, item.universe, 4);
        fc.pre(abbreviations.length > 0);
        const abbreviation = abbreviations[seed % abbreviations.length] ?? "";
        const full = summary(await decide(project, item.line(item.full)));
        const abbreviated = summary(
          await decide(project, item.line(abbreviation)),
        );
        expect(full, item.line(item.full)).toBe(item.expected);
        expect(abbreviated, item.line(abbreviation)).toBe(full);
      }),
      { numRuns: 40 },
    );
  });
});

// ---------------------------------------------------------------------------
// EN: EC-5: git rebase.
// RU: EC-5: git rebase.
// ---------------------------------------------------------------------------

describe("EC-5 git rebase operands and options", () => {
  it("f-21b04d46b297 git rebase --root naming a protected branch is denied from a topic branch", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git rebase --root --onto feature/x dev",
      "git rebase -i --root main",
      "git rebase --root dev",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-21b04d46b297 git rebase --root with a topic branch operand or without a branch operand stays allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git rebase --root feature/y",
      "git rebase --root --onto main",
      "git rebase -i --root",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-38d22e5e4d27 a rebase of a protected branch with --root before the branch or with an abbreviated --onto is denied", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git rebase --onto feature/x --root dev",
      "git rebase --ont feature/x feature/x dev",
      "git rebase --on feature/x --ro dev",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-38d22e5e4d27 an abbreviated --onto takes its value without shifting the operands", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git rebase --ont feature/x main",
      "git rebase --ont main feature/x feature/y",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-dffeceb144e6 git rebase --update-refs from a topic branch is denied because it can move a protected branch", async () => {
    const project = makeProject("feature/x");
    gitSync(project.root, "commit", "--allow-empty", "-m", "feat(x): a");
    gitSync(project.root, "branch", "-f", "dev", "HEAD");
    gitSync(project.root, "commit", "--allow-empty", "-m", "feat(x): b");
    const commands = [
      "git rebase --update-refs --force-rebase HEAD~2",
      "git rebase -i --update-refs HEAD~2",
      "git rebase --update-r HEAD~2",
      "git -c rebase.updateRefs=true rebase HEAD~2",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-dffeceb144e6 a rebase without --update-refs from a topic branch stays allowed", async () => {
    const project = makeProject("feature/x");
    gitSync(project.root, "commit", "--allow-empty", "-m", "feat(x): a");
    gitSync(project.root, "commit", "--allow-empty", "-m", "feat(x): b");
    const commands = [
      "git rebase HEAD~2",
      "git rebase main",
      "git rebase --no-update-refs HEAD~2",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-dffeceb144e6 naming dev or main as the rebased branch stays denied", async () => {
    const project = makeProject("feature/x");
    const commands = ["git rebase main dev", "git rebase feature/x main"];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });
});

// ---------------------------------------------------------------------------
// EN: EC-6: switching forms.
// RU: EC-6: формы переключения.
// ---------------------------------------------------------------------------

describe("EC-6 switching forms", () => {
  it("f-77ebc65259ac git checkout <branch> -- switches the branch for later commands", async () => {
    const project = makeProject("feature/x");
    const commands = [
      `git checkout dev -- && ${COMMIT_Y}`,
      "git checkout -q main -- ; git merge --no-ff feature/x",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-77ebc65259ac a path restore after -- does not switch the branch", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      'git checkout dev -- README.md && git commit -m "docs(x): y" -m "- M README.md"',
    );
    expect(decision).toBe("allow");
  });

  it("f-3bab68838981 git checkout dev -- and git symbolic-ref HEAD switch the branch for later commands", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git checkout dev -- && git merge --no-ff feature/x",
      "git symbolic-ref HEAD refs/heads/dev; git merge --no-ff feature/x",
      `git symbolic-ref HEAD refs/heads/main && ${COMMIT_Y}`,
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-3bab68838981 git symbolic-ref to a topic branch or a read of HEAD does not make later commits protected", async () => {
    const project = makeProject("feature/x");
    const commands = [
      `git symbolic-ref HEAD refs/heads/feature/y && ${COMMIT_Y}`,
      `git symbolic-ref HEAD && ${COMMIT_Y}`,
      `git symbolic-ref --short HEAD; ${COMMIT_Y}`,
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-1879739bdff9 checking out paths from another branch does not switch the branch", async () => {
    const project = makeProject("feature/x", { "a.md": "x\n" });
    const commands = [
      'git checkout main a.md && git commit -m "docs(x): y" -m "- M a.md"',
      'git checkout dev a.md && git commit -m "docs(x): y" -m "- M a.md"',
      'git checkout HEAD a.md && git commit -m "docs(x): y" -m "- M a.md"',
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-1879739bdff9 checking out a protected branch without paths still switches the branch", async () => {
    const project = makeProject("feature/x");
    const commands = [
      `git checkout dev && ${COMMIT_Y}`,
      `git switch main && ${COMMIT_Y}`,
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-02c875869789 symbolic-ref to a protected branch switches the branch for later commands and update-ref of it is denied", async () => {
    const project = makeProject("feature/x");
    expect(
      summary(
        await decide(
          project,
          'git symbolic-ref HEAD refs/heads/dev && git commit -m "feat(x): y"',
        ),
      ),
    ).toBe("protected-branch");
    expect(
      summary(await decide(project, "git update-ref refs/heads/dev HEAD")),
    ).toBe("protected-branch");
  });

  it("f-02c875869789 gh pr checkout leaves the branch unknown so a later commit, merge, rebase or reset is denied", async () => {
    const project = makeProject("feature/x");
    const commands = [
      `gh pr checkout 42 && ${COMMIT_Y}`,
      "gh pr checkout 42; git merge --no-ff feature/x",
      "gh pr checkout 42 && git rebase main",
      "gh pr checkout 42 && git reset --soft HEAD~1",
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });

  it("f-02c875869789 gh commands that do not switch the branch leave later commits allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      `gh pr view 42 && ${COMMIT_Y}`,
      "gh pr checkout 42",
      "gh pr checkout 42 && git status",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });
});

// ---------------------------------------------------------------------------
// EN: EC-7: other ref writers.
// RU: EC-7: прочие команды записи ссылок.
// ---------------------------------------------------------------------------

describe("EC-7 update-ref and fetch into protected branches", () => {
  it("f-a7f228413c14 git update-ref of a protected branch is denied by the protected-branch rule", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git update-ref refs/heads/dev feature/x",
      "git update-ref refs/heads/main HEAD",
      "git update-ref -d refs/heads/dev",
      "git update-ref -d refs/heads/main",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-a7f228413c14 git update-ref of a topic branch, a tag or a remote-tracking ref stays allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git update-ref refs/heads/feature/y HEAD",
      "git update-ref -d refs/heads/feature/y",
      "git update-ref refs/tags/v1 HEAD",
      "git update-ref refs/remotes/origin/dev HEAD",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-e96973c0eb0f git fetch into a protected local branch is denied by the protected-branch rule", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git fetch origin +feature/x:dev",
      "git fetch origin feature/x:dev",
      "git fetch origin feature/x:refs/heads/main",
      "git fetch --update-head-ok origin feature/x:main",
      "git fetch origin +refs/heads/feature/x:refs/heads/dev",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-e96973c0eb0f git fetch without a protected destination stays allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git fetch",
      "git fetch origin",
      "git fetch --prune origin",
      "git fetch origin main",
      "git fetch origin feature/x:feature/z",
      "git fetch origin feature/x:refs/remotes/origin/dev",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-e96973c0eb0f git fetch into the other protected branch is denied also when the current branch is protected", async () => {
    // EN: The destination of the refspec decides, not the current branch of the line.
    // RU: Решает назначение refspec, а не текущая ветка строки.
    const project = makeProject("dev");
    expect(
      summary(await decide(project, "git fetch origin +feature/x:main")),
    ).toBe("protected-branch");
  });
});
