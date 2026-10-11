// EN: Tests of `aidlc-git hotfix start` and `hotfix finish` (release-and-hotfix-flow AC-3, AC-4, EC-1..EC-4): temporary
// EN: repositories with real git, a bare local remote with `main` and `dev`, the git provider and `FakeOrca`.
// RU: Тесты `aidlc-git hotfix start` и `hotfix finish` (release-and-hotfix-flow AC-3, AC-4, EC-1..EC-4): временные
// RU: репозитории с настоящим git, локальным bare-remote с `main` и `dev`, провайдером git и `FakeOrca`.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  addBranchWorktree,
  advanceRemote,
  breakRemote,
  hasBranch,
  headOf,
  makeDeliveryEnv,
  parseSingleJson,
  porcelain,
  pushToRemote,
  refsOf,
  repoShape,
  runGitCli,
  tagInfo,
  worktreeOf,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

function runHotfix(
  env: DeliveryEnv,
  args: readonly string[],
  cwd = env.repo,
): Promise<CliRun> {
  return runGitCli(cwd, ["hotfix", ...args], {}, env.deps);
}

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

const BRANCH = "hotfix/login-fix";
const TAG = "v1.2.1";

// EN: A fixture whose `origin/main` is one commit ahead of `origin/dev`, so that the two bases are told apart.
// RU: Фикстура, у которой `origin/main` на один коммит впереди `origin/dev`, чтобы отличать две базы.
function env(): { env: DeliveryEnv; mainTip: string } {
  const fixture = makeDeliveryEnv();
  const mainTip = advanceRemote(fixture.bare, "main", {
    "released.txt": "r\n",
  });
  gitSync(fixture.repo, "fetch", "-q", "origin");
  return { env: fixture, mainTip };
}

function startedHotfix(): { env: DeliveryEnv; dir: string; mainTip: string } {
  const fixture = env();
  const dir = addBranchWorktree(fixture.env, BRANCH, "origin/main", {
    "fix.txt": "fixed\n",
    "docs/en/fix.md": "# Fix\n",
  });
  return { env: fixture.env, dir, mainTip: fixture.mainTip };
}

const filesOf = (dir: string, target: string): string =>
  join(dir, `memory-bank/hotfixes/login-fix/to-${target}.md`);

describe("hotfix start", () => {
  it("release-and-hotfix-flow AC-3 creates hotfix/<name> from origin/main with its worktree and reports provider, branch, worktree and base commit", async () => {
    const { env: fixture, mainTip } = env();
    const run = await runHotfix(fixture, [
      "start",
      "--name",
      "login-fix",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(parseSingleJson(run.out)).toMatchObject({
      command: "hotfix start",
      ok: true,
      exit_code: 0,
    });
    const dir = join(fixture.root, "hotfix-login-fix");
    expect(resultOf(run)).toEqual({
      kind: "hotfix",
      branch: BRANCH,
      worktree: dir,
      provider: "git",
      base_commit: mainTip,
    });
    expect(mainTip).not.toBe(fixture.base);
    expect(gitSync(fixture.repo, "rev-parse", `refs/heads/${BRANCH}`)).toBe(
      mainTip,
    );
    expect(worktreeOf(fixture.repo, BRANCH)).toBe(dir);
    expect(porcelain(dir)).toBe("");
  });

  it("release-and-hotfix-flow AC-3 the text output names the provider, the branch, the worktree and the base commit", async () => {
    const { env: fixture, mainTip } = env();
    const run = await runHotfix(fixture, ["start", "--name", "login-fix"]);
    expect(run.code, run.err).toBe(0);
    for (const text of [
      "git",
      BRANCH,
      join(fixture.root, "hotfix-login-fix"),
      mainTip,
    ]) {
      expect(run.out).toContain(text);
    }
  });

  it("release-and-hotfix-flow EC-2 the fetch runs first: the base is the origin/main of the remote at the time of the call", async () => {
    const fixture = makeDeliveryEnv();
    const advanced = advanceRemote(fixture.bare, "main", { "late.txt": "l\n" });
    const run = await runHotfix(fixture, [
      "start",
      "--name",
      "login-fix",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(resultOf(run)["base_commit"]).toBe(advanced);
  });

  it("release-and-hotfix-flow AC-3 with the Orca provider the worktree is created through Orca from origin/main", async () => {
    const fixture = makeDeliveryEnv({ provider: "orca" });
    const run = await runHotfix(fixture, [
      "start",
      "--name",
      "login-fix",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(fixture.orca.createCalls[0]).toMatchObject({
      name: BRANCH,
      baseBranch: "origin/main",
    });
    expect(resultOf(run)).toMatchObject({
      provider: "orca",
      worktree: fixture.orca.created[0]?.path,
    });
  });

  it.each([
    { label: "uppercase letters and an underscore", name: "Bad_Name" },
    { label: "a slash", name: "a/b" },
    { label: "an ordinal prefix", name: "001-login" },
    { label: "a leading dash", name: "-login" },
    { label: "an empty string", name: "" },
  ])(
    "release-and-hotfix-flow EC-2 the name with $label exits 2 and creates nothing",
    async ({ name }) => {
      const { env: fixture } = env();
      const before = repoShape(fixture.repo);
      const run = await runHotfix(fixture, ["start", `--name=${name}`]);
      expect(run.code, run.err).toBe(2);
      expect(repoShape(fixture.repo)).toEqual(before);
    },
  );

  it("release-and-hotfix-flow EC-2 a missing --name exits 2", async () => {
    const { env: fixture } = env();
    const run = await runHotfix(fixture, ["start"]);
    expect(run.code).toBe(2);
    expect(run.err).toContain("--name");
  });

  it.each([
    {
      label: "a local branch hotfix/login-fix",
      arrange: (fixture: DeliveryEnv) => {
        gitSync(fixture.repo, "branch", BRANCH, "origin/main");
      },
    },
    {
      label: "a branch hotfix/login-fix on the remote",
      arrange: (fixture: DeliveryEnv) => {
        pushToRemote(fixture.bare, BRANCH, { "h.txt": "h\n" });
      },
    },
  ])(
    "release-and-hotfix-flow AC-4 $label exits 3 and creates nothing",
    async ({ arrange }) => {
      const { env: fixture } = env();
      arrange(fixture);
      const before = repoShape(fixture.repo);
      const run = await runHotfix(fixture, ["start", "--name", "login-fix"]);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(BRANCH);
      expect(repoShape(fixture.repo).worktrees).toEqual(before.worktrees);
      expect(fixture.orca.calls).toEqual([]);
    },
  );

  it("release-and-hotfix-flow EC-2 a remote without main exits 3 naming origin/main", async () => {
    const { env: fixture } = env();
    gitSync(fixture.bare, "update-ref", "-d", "refs/heads/main");
    const before = repoShape(fixture.repo);
    const run = await runHotfix(fixture, ["start", "--name", "login-fix"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("origin/main");
    expect(hasBranch(fixture.repo, BRANCH)).toBe(false);
    expect(repoShape(fixture.repo).worktrees).toEqual(before.worktrees);
  });

  it("release-and-hotfix-flow EC-2 a failing git fetch exits 5 and creates nothing", async () => {
    const { env: fixture } = env();
    breakRemote(fixture.repo);
    const before = repoShape(fixture.repo);
    const run = await runHotfix(fixture, ["start", "--name", "login-fix"]);
    expect(run.code, run.err).toBe(5);
    expect(repoShape(fixture.repo)).toEqual(before);
  });
});

describe("hotfix finish", () => {
  it("release-and-hotfix-flow AC-3 creates the annotated local tag v<version> and writes the MR/PR files to main and dev", async () => {
    const { env: fixture, dir } = startedHotfix();
    const tip = headOf(dir);
    const remoteBefore = refsOf(fixture.bare);
    const run = await runHotfix(fixture, [
      "finish",
      "--version",
      "1.2.1",
      "--name",
      "login-fix",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(parseSingleJson(run.out)).toMatchObject({
      command: "hotfix finish",
      ok: true,
      exit_code: 0,
    });
    expect(tagInfo(fixture.repo, TAG)).toEqual({
      type: "tag",
      commit: tip,
      message: "hotfix 1.2.1",
    });
    const main = filesOf(dir, "main");
    const dev = filesOf(dir, "dev");
    expect(resultOf(run)).toEqual({
      kind: "hotfix",
      branch: BRANCH,
      tag: TAG,
      files: [main, dev],
      merge_requests: [
        {
          target: "main",
          title: "merge(hotfix-login-fix): merge hotfix/login-fix into main",
          file: main,
        },
        {
          target: "dev",
          title: "merge(hotfix-login-fix): merge hotfix/login-fix into dev",
          file: dev,
        },
      ],
    });
    expect(porcelain(dir).split("\n").sort()).toEqual([
      "?? memory-bank/hotfixes/login-fix/to-dev.md",
      "?? memory-bank/hotfixes/login-fix/to-main.md",
    ]);
    expect(refsOf(fixture.bare)).toBe(remoteBefore);
  });

  it("release-and-hotfix-flow AC-3 each file names source, target, title and tag", async () => {
    const { env: fixture, dir } = startedHotfix();
    const run = await runHotfix(fixture, [
      "finish",
      "--version",
      "1.2.1",
      "--name",
      "login-fix",
    ]);
    expect(run.code, run.err).toBe(0);
    for (const target of ["main", "dev"]) {
      const document = FrontmatterDocument.parse(
        readFileSync(filesOf(dir, target)),
      );
      expect(document.get("schema")).toBe("aidlc-merge-request/v1");
      expect(document.get("source")).toBe(BRANCH);
      expect(document.get("target")).toBe(target);
      expect(document.get("title")).toBe(
        `merge(hotfix-login-fix): merge hotfix/login-fix into ${target}`,
      );
      expect(document.get("tag")).toBe(TAG);
    }
  });

  it("release-and-hotfix-flow EC-4 the changes of each file are taken against its own target: dev also lacks the commit that main gained", async () => {
    const { env: fixture, dir } = startedHotfix();
    const run = await runHotfix(fixture, [
      "finish",
      "--version",
      "1.2.1",
      "--name",
      "login-fix",
    ]);
    expect(run.code, run.err).toBe(0);
    const bodyOf = (target: string): string =>
      FrontmatterDocument.parse(
        readFileSync(filesOf(dir, target)),
      ).body.toString("utf8");
    expect(bodyOf("main")).toContain("  A fix.txt");
    expect(bodyOf("main")).not.toContain("released.txt");
    expect(bodyOf("dev")).toContain("  A fix.txt");
    expect(bodyOf("dev")).toContain("  A released.txt");
  });

  it("release-and-hotfix-flow EC-4 --summary, --breaking and --verification fill the sections of both files", async () => {
    const { env: fixture, dir } = startedHotfix();
    const run = await runHotfix(fixture, [
      "finish",
      "--version",
      "1.2.1",
      "--name",
      "login-fix",
      "--summary",
      "Fixes the login.",
      "--breaking",
      "None for users",
      "--verification",
      "Reproduced and fixed",
    ]);
    expect(run.code, run.err).toBe(0);
    for (const target of ["main", "dev"]) {
      const body = FrontmatterDocument.parse(
        readFileSync(filesOf(dir, target)),
      ).body.toString("utf8");
      expect(body).toContain("## Summary\n\nFixes the login.\n");
      expect(body).toContain("## Breaking changes\n\n- None for users\n");
      expect(body).toContain("## Verification\n\n- Reproduced and fixed\n");
    }
  });

  it("release-and-hotfix-flow EC-3 without --name the current branch must be the hotfix branch", async () => {
    const { env: fixture, dir } = startedHotfix();
    const fromMain = await runHotfix(fixture, ["finish", "--version", "1.2.1"]);
    expect(fromMain.code, fromMain.err).toBe(3);
    expect(tagInfo(fixture.repo, TAG)).toBeUndefined();
    const fromHotfix = await runHotfix(
      fixture,
      ["finish", "--version", "1.2.1", "--json"],
      dir,
    );
    expect(fromHotfix.code, fromHotfix.err).toBe(0);
    expect(resultOf(fromHotfix)).toMatchObject({ branch: BRANCH, tag: TAG });
  });

  it("release-and-hotfix-flow EC-3 a missing --version exits 2", async () => {
    const { env: fixture, dir } = startedHotfix();
    const run = await runHotfix(fixture, ["finish", "--name", "login-fix"]);
    expect(run.code).toBe(2);
    expect(run.err).toContain("--version");
    expect(existsSync(join(dir, "memory-bank/hotfixes"))).toBe(false);
  });

  it("release-and-hotfix-flow EC-3 an invalid name exits 2", async () => {
    const { env: fixture } = startedHotfix();
    const run = await runHotfix(fixture, [
      "finish",
      "--version",
      "1.2.1",
      "--name",
      "Bad_Name",
    ]);
    expect(run.code).toBe(2);
    expect(tagInfo(fixture.repo, TAG)).toBeUndefined();
  });

  it.each([
    {
      label: "a worktree with an untracked file",
      arrange: (_fixture: DeliveryEnv, dir: string) => {
        writeFiles(dir, { "stray.txt": "s\n" });
      },
      name: "login-fix",
      version: "1.2.1",
    },
    {
      label: "a branch that does not exist",
      arrange: () => undefined,
      name: "other-fix",
      version: "1.2.1",
    },
    {
      label: "a tag that already exists",
      arrange: (fixture: DeliveryEnv) => {
        gitSync(fixture.repo, "tag", TAG, "origin/dev");
      },
      name: "login-fix",
      version: "1.2.1",
    },
    {
      label: "a branch without a registered worktree",
      arrange: (fixture: DeliveryEnv, dir: string) => {
        gitSync(fixture.repo, "worktree", "remove", "--force", dir);
      },
      name: "login-fix",
      version: "1.2.1",
    },
    {
      label: "an invalid SemVer",
      arrange: () => undefined,
      name: "login-fix",
      version: "1.2.1-rc.1",
    },
  ])(
    "release-and-hotfix-flow AC-4 $label exits 3 and writes nothing",
    async ({ arrange, name, version }) => {
      const { env: fixture, dir } = startedHotfix();
      arrange(fixture, dir);
      const before = repoShape(fixture.repo);
      const run = await runHotfix(fixture, [
        "finish",
        "--version",
        version,
        "--name",
        name,
      ]);
      expect(run.code, run.err).toBe(3);
      expect(repoShape(fixture.repo)).toEqual(before);
      expect(existsSync(join(dir, "memory-bank/hotfixes"))).toBe(false);
      expect(tagInfo(fixture.repo, `v${version}`)?.type).not.toBe("tag");
    },
  );

  it("release-and-hotfix-flow EC-4 a failed file write deletes the tag again", async () => {
    const { env: fixture, dir } = startedHotfix();
    writeAndCommit(dir, {
      "memory-bank/hotfixes": "a file where a directory is needed\n",
    });
    const run = await runHotfix(fixture, [
      "finish",
      "--version",
      "1.2.1",
      "--name",
      "login-fix",
    ]);
    expect(run.code).toBe(1);
    expect(run.err).toContain("memory-bank/hotfixes");
    expect(run.err).toContain(TAG);
    expect(tagInfo(fixture.repo, TAG)).toBeUndefined();
    expect(porcelain(dir)).toBe("");
  });

  it("release-and-hotfix-flow EC-4 a failing git fetch exits 5 and --no-fetch skips it", async () => {
    const { env: fixture, dir } = startedHotfix();
    breakRemote(fixture.repo);
    const args = ["finish", "--version", "1.2.1", "--name", "login-fix"];
    const failed = await runHotfix(fixture, args);
    expect(failed.code, failed.err).toBe(5);
    expect(tagInfo(fixture.repo, TAG)).toBeUndefined();
    expect(existsSync(join(dir, "memory-bank/hotfixes"))).toBe(false);
    const skipped = await runHotfix(fixture, [...args, "--no-fetch"]);
    expect(skipped.code, skipped.err).toBe(0);
  });
});
