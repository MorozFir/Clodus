// EN: Tests of the deferred findings of the Bash guard that concern command forms (bolt
// EN: bash-guard-hardening-parsing, story guard-parsing-deferred-findings, EC-10..EC-14): help forms, trailer keys,
// EN: cleanup modes, commands that write files, directory tracking and the prefix of deny reasons. Every test runs
// EN: `checkGit` against a real temporary repository.
// RU: Тесты отложенных замечаний защиты Bash, связанных с формами команд (болт bash-guard-hardening-parsing, история
// RU: guard-parsing-deferred-findings, EC-10..EC-14): формы справки, ключи trailers, режимы очистки, команды записи
// RU: файлов, отслеживание каталога и префикс причин отказа. Каждый тест запускает `checkGit` на реальном временном
// RU: репозитории.
import { realpathSync } from "node:fs";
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
const TRAILER_LC = ["Co", "authored", "by"].join("-");

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const WORKER: Caller = { agentId: "a-1", role: null };
const GIT_GUARD_DENIAL = /^deny: git guard \[[a-z-]+\]:/;
const VALID_MESSAGE = "docs(x): y\n\n- M a.md\n";
const COMMIT_Y = 'git commit -m "feat(x): y"';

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

// ---------------------------------------------------------------------------
// EN: EC-10: help forms.
// RU: EC-10: формы справки.
// ---------------------------------------------------------------------------

describe("EC-10 help forms", () => {
  it("f-97fdf426294c help requests of guarded subcommands are allowed", async () => {
    const feature = makeProject("feature/x");
    const commands = [
      "git push --help",
      "git --help push",
      "git push -h",
      "git -C . push --help",
    ];
    expect(await summaries(feature, commands, WORKER)).toEqual(
      all(commands, "allow"),
    );
    expect(await summaries(feature, commands, MAIN_SESSION)).toEqual(
      all(commands, "allow"),
    );
  });

  it("f-97fdf426294c help requests of commit, merge, rebase and reset on a protected branch are allowed", async () => {
    const dev = makeProject("dev");
    const commands = [
      "git commit -h",
      "git commit --help",
      "git merge -h",
      "git rebase --help",
      "git reset -h",
      "git --help commit",
    ];
    expect(await summaries(dev, commands)).toEqual(all(commands, "allow"));
  });

  it("f-97fdf426294c the same subcommands without help stay denied and a -h message value is not a help request", async () => {
    const dev = makeProject("dev");
    const feature = makeProject("feature/x");
    const protectedCommands = [
      COMMIT_Y,
      "git commit -m -h",
      "git push",
      "git reset --soft HEAD~1",
    ];
    expect(await summaries(dev, protectedCommands)).toEqual(
      all(protectedCommands, "protected-branch"),
    );
    expect(summary(await decide(feature, "git push", WORKER))).toBe(
      "human-only",
    );
  });
});

// ---------------------------------------------------------------------------
// EN: EC-11: trailer keys, cleanup modes and the comment character.
// RU: EC-11: ключи trailers, режимы очистки и символ комментария.
// ---------------------------------------------------------------------------

describe("EC-11 commit message parsing", () => {
  it("f-25fc39f375fa a trailer alias configured with -c is not validated as the alias", async () => {
    const project = makeProject("feature/x");
    const commands = [
      'git -c trailer.cab.key=Co-authored-by commit -m "docs(x): y" -m "- M a.md" --trailer "cab=Bot <bot@example.com>"',
      'git -c trailer.cab.key=Co-authored-by commit -m "docs(x): y" -m "- M a.md" --trailer "cab: Bot <bot@example.com>"',
      'git --config-env=trailer.cab.key=TRAILER_KEY commit -m "docs(x): y" -m "- M a.md" --trailer "cab=Bot <bot@example.com>"',
      'git --config-env trailer.cab.key=TRAILER_KEY commit -m "docs(x): y" -m "- M a.md" --trailer "cab=Bot <bot@example.com>"',
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "commit-message"),
    );
  });

  it("f-25fc39f375fa trailers without a configured key mapping and mappings without trailers stay allowed", async () => {
    const project = makeProject("feature/x");
    const commands = [
      'git commit -m "docs(x): y" -m "- M a.md" --trailer "Reviewed-by: A <a@b.c>"',
      'git -c user.name=x commit -m "docs(x): y" -m "- M a.md" --trailer "Reviewed-by: A <a@b.c>"',
      'git -c trailer.cab.key=Reviewed-by commit -m "docs(x): y" -m "- M a.md"',
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-18cea15b82fb a comment character set for a commit cannot hide the validated subject", async () => {
    const project = makeProject("feature/x", { "a.md": "x\n" });
    const commands = [
      'git -c core.commentChar=f commit --cleanup=strip -m "feat(x): y" -m "anything at all" -m "- M a.md"',
      'git -c core.commentString=feat commit --cleanup=strip -m "feat(x): y" -m "anything at all" -m "- M a.md"',
      'git -c core.commentChar=f commit -m "feat(x): y" -m "- M a.md"',
      'git --config-env=core.commentChar=COMMENT_CHAR commit -m "feat(x): y" -m "- M a.md"',
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });

  it("f-18cea15b82fb --cleanup=strip validates the message without its comment lines", async () => {
    const project = makeProject("feature/x");
    const commands = [
      'git commit --cleanup=strip -m "# note" -m "feat(x): y"',
      'git commit --cleanup=strip -m "feat(x): y" -m "# ' +
        TRAILER_LC +
        ': Bot"',
      'git commit --cleanup=scissors -m "feat(x): y"',
      'git commit --clean=strip -m "# note" -m "feat(x): y"',
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-18cea15b82fb --cleanup=whitespace, verbatim and default keep the comment lines of the message", async () => {
    const project = makeProject("feature/x");
    const commands = [
      'git commit --cleanup=whitespace -m "# note" -m "feat(x): y"',
      'git commit --cleanup=verbatim -m "# note" -m "feat(x): y"',
      'git commit --cleanup=default -m "# note" -m "feat(x): y"',
      'git commit --cleanup=verbatim -m "feat(x): y" -m "# ' +
        TRAILER_UC +
        ': Bot"',
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "commit-message"),
    );
  });
});

// ---------------------------------------------------------------------------
// EN: EC-12: commands that write files.
// RU: EC-12: команды, записывающие файлы.
// ---------------------------------------------------------------------------

describe("EC-12 file-writing commands before a commit that reads -F", () => {
  it("f-9530e78fcdd0 -F is not validated from disk when an earlier git command can write the file", async () => {
    const project = makeProject("feature/x");
    writeFiles(project.root, { "msg.txt": VALID_MESSAGE });
    const commands = [
      "git log -1 --format='fix stuff' --output=msg.txt && git commit -F msg.txt",
      "git log -1 --format='fix stuff' --out=msg.txt && git commit -F msg.txt",
      "git show --output=msg.txt HEAD && git commit -F msg.txt",
      "git diff --output=msg.txt && git commit -F msg.txt",
      "git grep -O'cp /tmp/x msg.txt' needle && git commit -F msg.txt",
    ];
    for (const command of commands) {
      expect(await decide(project, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });

  it("f-9530e78fcdd0 a commit placed in the background reads a file that a later command writes", async () => {
    const project = makeProject("feature/x");
    writeFiles(project.root, { "msg.txt": VALID_MESSAGE });
    const decision = await decide(
      project,
      "sleep 1 && git commit -F msg.txt & printf 'fix stuff' > msg.txt",
    );
    expect(decision).toMatch(GIT_GUARD_DENIAL);
  });

  it("f-9530e78fcdd0 harmless git commands before a commit that reads -F leave the valid file validated", async () => {
    const project = makeProject("feature/x");
    writeFiles(project.root, { "msg.txt": VALID_MESSAGE });
    const commands = [
      "git log -1 --format=%B && git commit -F msg.txt",
      "git status && git commit -F msg.txt",
      "git diff --stat && git commit -F msg.txt",
      "git show HEAD | head -5 && git commit -F msg.txt",
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-abbb76e2f424 git log --output writing the message file is not harmless", async () => {
    const project = makeProject("feature/x");
    writeFiles(project.root, { "msg.txt": VALID_MESSAGE });
    const decision = await decide(
      project,
      "git log -1 --format=%B --output=msg.txt && git commit -F msg.txt",
    );
    expect(decision).toMatch(/^deny: git guard \[commit-message\]:/);
  });

  it("f-abbb76e2f424 gh commands that write a file are not harmless", async () => {
    const project = makeProject("feature/x");
    writeFiles(project.root, { "msg.txt": VALID_MESSAGE });
    const commands = [
      "gh release download v1 -O msg.txt && git commit -F msg.txt",
      "gh release download v1 --output msg.txt && git commit -F msg.txt",
      "gh release download v1 --output=msg.txt && git commit -F msg.txt",
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "commit-message"),
    );
  });
});

// ---------------------------------------------------------------------------
// EN: EC-13: directory tracking.
// RU: EC-13: отслеживание каталога.
// ---------------------------------------------------------------------------

describe("EC-13 directory tracking", () => {
  it("f-ddacd51efa55 a cd in a subshell, after a pipe or in the background does not move the checked repository", async () => {
    const project = makeProject("dev");
    const other = makeProject("feature/x");
    const commands = [
      `(cd ${other.root}); ${COMMIT_Y}`,
      `(cd ${other.root} && true); ${COMMIT_Y}`,
      `cd ${other.root} | true; ${COMMIT_Y}`,
      `{ cd ${other.root}; } | cat; ${COMMIT_Y}`,
      `cd ${other.root} & ${COMMIT_Y}`,
    ];
    expect(await summaries(project, commands)).toEqual(
      all(commands, "protected-branch"),
    );
  });

  it("f-ddacd51efa55 a cd in a subshell followed by a reset on a protected branch is denied", async () => {
    const project = makeProject("dev");
    const other = makeProject("feature/x");
    expect(
      summary(
        await decide(
          project,
          `cd ${other.root} | true; git reset --soft HEAD~3`,
        ),
      ),
    ).toBe("protected-branch");
  });

  it("f-ddacd51efa55 a cd of the current shell or inside the subshell that holds the commit moves the checked repository", async () => {
    const project = makeProject("dev");
    const other = makeProject("feature/x");
    const commands = [
      `cd ${other.root} && ${COMMIT_Y}`,
      `(cd ${other.root} && ${COMMIT_Y})`,
      `{ cd ${other.root}; }; ${COMMIT_Y}`,
    ];
    expect(await summaries(project, commands)).toEqual(all(commands, "allow"));
  });

  it("f-d6f6a7a322bc the existence of a switch target is probed with GIT_DIR and GIT_WORK_TREE unset", async () => {
    const project = makeProject("feature/x");
    const foreign = realpathSync(makeRepo());
    const saved = {
      GIT_DIR: process.env["GIT_DIR"],
      GIT_WORK_TREE: process.env["GIT_WORK_TREE"],
    };
    process.env["GIT_DIR"] = `${foreign}/.git`;
    process.env["GIT_WORK_TREE"] = foreign;
    try {
      // EN: `feature/y` exists in the project only, so a probe aimed at the foreign repository loses the switch.
      // RU: `feature/y` есть только в проекте, поэтому проверка в чужом репозитории теряет переключение.
      expect(
        await decide(project, `git checkout feature/y && ${COMMIT_Y}`),
      ).toBe("allow");
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) {
          Reflect.deleteProperty(process.env, key);
        } else {
          process.env[key] = value;
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// EN: EC-14: deny reasons name the rule.
// RU: EC-14: причины отказа называют правило.
// ---------------------------------------------------------------------------

describe("EC-14 deny reason prefix", () => {
  it("f-c1f0f7e8e6f9 an unresolved git call names a rule id in its deny reason", async () => {
    const project = makeProject("feature/x");
    const commands = [
      "git --frobnicate x push origin feature/x",
      "git --frobnicate status",
    ];
    for (const command of commands) {
      expect(await decide(project, command, WORKER), command).toMatch(
        GIT_GUARD_DENIAL,
      );
    }
  });

  it("f-c1f0f7e8e6f9 a bare git --exec-path query is not denied", async () => {
    const project = makeProject("feature/x");
    expect(await decide(project, "git --exec-path")).toBe("allow");
  });

  it("guard-parsing-deferred-findings EC-14 every deny reason of the git guard starts with git guard [<rule-id>]:", async () => {
    const dev = makeProject("dev");
    const feature = makeProject("feature/x");
    const onDev = [COMMIT_Y, "git push", "git reset --soft HEAD~1"];
    const onFeature = [
      "git switch -c dev",
      "git push --force origin feature/x",
      'git commit -m "added things"',
      "git config core.hooksPath /dev/null",
      "git push origin feature/x",
      "git --frobnicate status",
    ];
    for (const command of onDev) {
      expect(await decide(dev, command), command).toMatch(GIT_GUARD_DENIAL);
    }
    for (const command of onFeature) {
      expect(await decide(feature, command), command).toMatch(GIT_GUARD_DENIAL);
    }
  });
});
