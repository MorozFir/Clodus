// EN: Tests of the tracked `sh` wrappers of the repository git hooks (stories repository-git-hooks AC-2..AC-4, EC-6 and
// EN: install-git-hooks AC-4): the real wrappers run through real git against the built `dist`, in temporary repositories.
// RU: Тесты отслеживаемых `sh`-оберток хуков git репозитория (истории repository-git-hooks AC-2..AC-4, EC-6 и
// RU: install-git-hooks AC-4): настоящие обертки запускаются через настоящий git на собранном `dist` во временных репозиториях.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  BOLT_ID,
  INTENT_ID,
  makeWorkEnv,
  runGitCli,
} from "../git/test-helpers.js";
import {
  PACKAGE_ROOT,
  REPOSITORY_ROOT,
  cleanupTempDirs,
  gitSync,
  gitTestEnv,
  makeExecutable,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";

// EN: Signature text is built at run time so this file holds no literal attribution text.
// RU: Текст подписи собирается во время выполнения, поэтому файл не содержит буквального текста атрибуции.
const TRAILER_LC = ["Co", "authored", "by"].join("-");

afterEach(cleanupTempDirs);

const TSC = join(REPOSITORY_ROOT, "node_modules", "typescript", "bin", "tsc");
const DIST = join(PACKAGE_ROOT, "dist");
const SOURCE_HOOKS = join(PACKAGE_ROOT, "githooks");
const NAMES = ["commit-msg", "pre-commit", "pre-push"] as const;
const HOOKS_PATH = "integrations/specsmd/githooks";

beforeAll(() => {
  // EN: The wrappers run the compiled entry point, so the build is refreshed first.
  // RU: Обертки запускают скомпилированную точку входа, поэтому сначала обновляется сборка.
  const build = spawnSync(
    process.execPath,
    [TSC, "-p", "tsconfig.build.json"],
    { cwd: PACKAGE_ROOT, encoding: "utf8" },
  );
  if (build.status !== 0) {
    throw new Error(`build failed: ${build.stdout}${build.stderr}`);
  }
}, 120_000);

type Dist = "real" | "fake" | "none";

// EN: Fake `aidlc-hook.js`: records its arguments and standard input in the file named by FAKE_OUT, exits with FAKE_EXIT.
// RU: Поддельный `aidlc-hook.js`: записывает аргументы и стандартный ввод в файл из FAKE_OUT, завершается кодом FAKE_EXIT.
const FAKE_HOOK = `const fs = require("fs");
let data = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { data += chunk; });
process.stdin.on("end", () => {
  fs.writeFileSync(process.env.FAKE_OUT, JSON.stringify({ args: process.argv.slice(2), stdin: data }));
  process.exit(Number(process.env.FAKE_EXIT || "0"));
});
`;

// EN: Copies the tracked wrappers into `<dir>/integrations/specsmd/githooks` and provides `dist` of the given kind.
// RU: Копирует отслеживаемые обертки в `<dir>/integrations/specsmd/githooks` и подготавливает `dist` заданного вида.
function installWrappers(dir: string, dist: Dist): string {
  const hooks = join(dir, ...HOOKS_PATH.split("/"));
  mkdirSync(hooks, { recursive: true });
  for (const name of NAMES) {
    copyFileSync(join(SOURCE_HOOKS, name), join(hooks, name));
    makeExecutable(join(hooks, name));
  }
  const dest = join(dir, "integrations", "specsmd", "dist");
  if (dist === "real") {
    symlinkSync(DIST, dest);
  } else if (dist === "fake") {
    mkdirSync(join(dest, "bin"), { recursive: true });
    writeFileSync(join(dest, "bin", "aidlc-hook.js"), FAKE_HOOK);
  }
  return hooks;
}

interface GitRun {
  readonly status: number | null;
  readonly err: string;
}

function git(cwd: string, ...args: string[]): GitRun {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: gitTestEnv(),
  });
  return { status: result.status, err: result.stderr };
}

// EN: A repository on `branch` with the wrappers copied in; hooks are active only when `install` is true.
// RU: Репозиторий на ветке `branch` с копией оберток; хуки активны, только если `install` равно true.
function hookRepo(branch: string, install: boolean): string {
  const root = realpathSync(makeRepo());
  installWrappers(root, "real");
  if (branch !== "main") {
    gitSync(root, "checkout", "-q", "-b", branch);
  }
  if (install) {
    gitSync(root, "config", "core.hooksPath", HOOKS_PATH);
  }
  return root;
}

function stageFile(root: string, name: string): void {
  writeFiles(root, { [name]: `${name}\n` });
  gitSync(root, "add", name);
}

describe("real commit through the wrappers", () => {
  it("pre-commit refuses a real git commit on main and the commit-msg rule refuses a trailer on a topic branch", () => {
    const onMain = hookRepo("main", true);
    stageFile(onMain, "a.txt");
    const before = gitSync(onMain, "rev-parse", "HEAD");
    const refusedOnMain = git(onMain, "commit", "-m", "feat(x): y");

    const topic = hookRepo("feature/x", true);
    stageFile(topic, "a.txt");
    const topicBefore = gitSync(topic, "rev-parse", "HEAD");
    const trailer = git(
      topic,
      "commit",
      "-m",
      "feat(x): y",
      "-m",
      TRAILER_LC + ": A <a@example.invalid>",
    );
    const topicAfterRefusal = gitSync(topic, "rev-parse", "HEAD");
    const accepted = git(topic, "commit", "-m", "feat(x): y");

    expect(refusedOnMain.status).not.toBe(0);
    expect(refusedOnMain.err).toContain("[protected-branch]");
    expect(gitSync(onMain, "rev-parse", "HEAD")).toBe(before);
    expect(trailer.status).not.toBe(0);
    expect(trailer.err).toContain("[commit-message]");
    expect(topicAfterRefusal).toBe(topicBefore);
    expect(accepted.status, accepted.err).toBe(0);
    expect(gitSync(topic, "rev-parse", "HEAD")).not.toBe(topicBefore);
  });
});

describe("real push through the wrappers", () => {
  it("pre-push refuses a real git push to main and a forced non-fast-forward update, and accepts a fast-forward", () => {
    const repo = hookRepo("feature/x", true);
    const bare = makeTempDir("aidlc-bare-");
    gitSync(bare, "init", "-q", "--bare", "-b", "main");
    gitSync(repo, "remote", "add", "origin", bare);
    stageFile(repo, "a.txt");
    expect(git(repo, "commit", "-m", "feat(x): first").status).toBe(0);

    const toMain = git(repo, "push", "origin", "feature/x:main");
    const created = git(repo, "push", "origin", "feature/x");
    stageFile(repo, "b.txt");
    expect(git(repo, "commit", "-m", "feat(x): second").status).toBe(0);
    const fastForward = git(repo, "push", "origin", "feature/x");
    expect(
      git(repo, "commit", "--amend", "-m", "feat(x): amended").status,
    ).toBe(0);
    const forced = git(repo, "push", "--force", "origin", "feature/x");

    expect(toMain.status).not.toBe(0);
    expect(toMain.err).toContain("[protected-branch]");
    expect(
      git(bare, "rev-parse", "--verify", "refs/heads/main").status,
    ).not.toBe(0);
    expect(created.status, created.err).toBe(0);
    expect(fastForward.status, fastForward.err).toBe(0);
    expect(forced.status).not.toBe(0);
    expect(forced.err).toContain("[force-push]");
  });
});

describe("nothing is installed implicitly", () => {
  it("a commit on main is not blocked until core.hooksPath is set", () => {
    const repo = hookRepo("main", false);
    stageFile(repo, "a.txt");
    const free = git(repo, "commit", "-m", "not a conventional message");
    gitSync(repo, "config", "core.hooksPath", HOOKS_PATH);
    stageFile(repo, "b.txt");
    const blocked = git(repo, "commit", "-m", "feat(x): y");

    expect(free.status, free.err).toBe(0);
    expect(blocked.status).not.toBe(0);
    expect(blocked.err).toContain("[protected-branch]");
  });
});

describe("generated merge commit of aidlc-git integrate", () => {
  it("is accepted by the active hooks while a non-conforming commit in the same worktree is refused", async () => {
    const env = makeWorkEnv();
    const base = makeTempDir("aidlc-hooks-root-");
    const hooks = installWrappers(base, "real");
    gitSync(env.repo, "config", "core.hooksPath", hooks);

    const probe = git(
      env.topicDir,
      "commit",
      "--allow-empty",
      "-m",
      "not a conventional message",
    );
    const run = await runGitCli(
      env.topicDir,
      ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID],
      {},
      env.deps,
    );

    expect(probe.status).not.toBe(0);
    expect(probe.err).toContain("[commit-message]");
    expect(run.code, run.err).toBe(0);
    expect(gitSync(env.topicDir, "log", "--merges", "-1", "--format=%s")).toBe(
      `merge(${INTENT_ID}): integrate bolt ${BOLT_ID}`,
    );
  }, 60_000);
});

describe("wrapper files", () => {
  it("each hook is an executable POSIX sh file that runs aidlc-hook git-hook with its own name and its arguments", () => {
    for (const name of NAMES) {
      const file = join(SOURCE_HOOKS, name);
      const text = readFileSync(file, "utf8");
      const syntax = spawnSync("sh", ["-n", file], { encoding: "utf8" });
      // EN: The checkout umask decides the group write bit, so the file mode is not compared exactly: the owner
      // EN: executable bit is required on disk and the mode recorded by git must be the executable file mode 100755.
      // RU: Группа битов записи зависит от umask checkout, поэтому режим файла не сравнивается точно: на диске требуется
      // RU: бит исполнения владельца, а режим, записанный в git, должен быть режимом исполняемого файла 100755.
      expect(statSync(file).mode & 0o100, name).toBe(0o100);
      const staged = gitSync(REPOSITORY_ROOT, "ls-files", "-s", "--", file);
      expect(staged.split(/\s+/)[0], name).toBe("100755");
      expect(text.startsWith("#!/bin/sh\n"), name).toBe(true);
      expect(syntax.status, syntax.stderr).toBe(0);
      expect(text, name).toContain("aidlc-hook");
      expect(text, name).toMatch(new RegExp(`git-hook\\s+${name}\\s+"\\$@"`));
      expect(text, name).not.toMatch(/\beval\b/);
    }
  });

  function runFake(
    name: (typeof NAMES)[number],
    exit: string,
    input: string,
  ): { status: number | null; recorded: { args: string[]; stdin: string } } {
    const root = realpathSync(makeTempDir("aidlc-wrapper-"));
    const hooks = installWrappers(root, "fake");
    const out = join(root, "recorded.json");
    const result = spawnSync(join(hooks, name), ["first arg", "second"], {
      cwd: root,
      encoding: "utf8",
      input,
      env: { ...gitTestEnv(), FAKE_OUT: out, FAKE_EXIT: exit },
    });
    const recorded = existsSync(out)
      ? (JSON.parse(readFileSync(out, "utf8")) as {
          args: string[];
          stdin: string;
        })
      : { args: [], stdin: "" };
    return { status: result.status, recorded };
  }

  it("commit-msg forwards its arguments and standard input and returns the exit code of aidlc-hook", () => {
    const result = runFake("commit-msg", "7", "line one\nline two\n");
    expect(result.status).toBe(7);
    expect(result.recorded.args).toEqual([
      "git-hook",
      "commit-msg",
      "first arg",
      "second",
    ]);
    expect(result.recorded.stdin).toBe("line one\nline two\n");
  });

  it("pre-commit forwards its arguments and standard input and returns the exit code of aidlc-hook", () => {
    const result = runFake("pre-commit", "7", "line one\n");
    expect(result.status).toBe(7);
    expect(result.recorded.args).toEqual([
      "git-hook",
      "pre-commit",
      "first arg",
      "second",
    ]);
    expect(result.recorded.stdin).toBe("line one\n");
  });

  it("pre-push forwards its arguments and standard input and returns the exit code of aidlc-hook", () => {
    const result = runFake("pre-push", "7", "refs/heads/a 1 refs/heads/a 0\n");
    expect(result.status).toBe(7);
    expect(result.recorded.args).toEqual([
      "git-hook",
      "pre-push",
      "first arg",
      "second",
    ]);
    expect(result.recorded.stdin).toBe("refs/heads/a 1 refs/heads/a 0\n");
  });

  it("each hook refuses with exit 1 and guidance when the built aidlc-hook is missing", () => {
    for (const name of NAMES) {
      const root = realpathSync(makeTempDir("aidlc-wrapper-"));
      const hooks = installWrappers(root, "none");
      const result = spawnSync(join(hooks, name), ["x"], {
        cwd: root,
        encoding: "utf8",
        input: "",
        env: gitTestEnv(),
      });
      expect(result.status, name).toBe(1);
      expect(result.stderr, name).toContain("npm ci");
    }
  });
});
