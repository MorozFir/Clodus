// EN: Tests of `aidlc-git release start` and `release finish` (release-and-hotfix-flow AC-1, AC-2, AC-4, EC-1..EC-4):
// EN: temporary repositories with real git, a bare local remote, the git provider and `FakeOrca`.
// RU: Тесты `aidlc-git release start` и `release finish` (release-and-hotfix-flow AC-1, AC-2, AC-4, EC-1..EC-4):
// RU: временные репозитории с настоящим git, локальным bare-remote, провайдером git и `FakeOrca`.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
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
  type DeliveryOptions,
} from "../test-helpers.js";
import { GENERATED } from "../test-helpers.js";

afterEach(cleanupTempDirs);

function runRelease(
  env: DeliveryEnv,
  args: readonly string[],
  cwd = env.repo,
): Promise<CliRun> {
  return runGitCli(cwd, ["release", ...args], {}, env.deps);
}

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

const BRANCH = "release/1.2.0";
const TAG = "v1.2.0";

// EN: A release branch with a worktree and one commit, as `release start` leaves it after the work of the release.
// RU: Ветка release с worktree и одним коммитом, какой ее оставляет `release start` после работы над релизом.
function startedRelease(options: DeliveryOptions = {}): {
  env: DeliveryEnv;
  dir: string;
} {
  const env = makeDeliveryEnv(options);
  const dir = addBranchWorktree(env, BRANCH, "origin/dev", {
    VERSION: "1.2.0\n",
    "docs/en/release.md": "# Release\n",
  });
  return { env, dir };
}

const filesOf = (dir: string, target: string): string =>
  join(dir, `memory-bank/releases/1.2.0/to-${target}.md`);

describe("release start", () => {
  it("release-and-hotfix-flow AC-1 creates release/<version> from origin/dev with its worktree and prints provider, branch, worktree and base commit", async () => {
    const env = makeDeliveryEnv();
    const advanced = advanceRemote(env.bare, "dev", { "newer.txt": "n\n" });
    const run = await runRelease(env, [
      "start",
      "--version",
      "1.2.0",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(parseSingleJson(run.out)).toMatchObject({
      command: "release start",
      ok: true,
      exit_code: 0,
    });
    const dir = join(env.root, "release-1.2.0");
    expect(resultOf(run)).toEqual({
      kind: "release",
      branch: BRANCH,
      worktree: dir,
      provider: "git",
      base_commit: advanced,
    });
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${BRANCH}`)).toBe(
      advanced,
    );
    expect(worktreeOf(env.repo, BRANCH)).toBe(dir);
    expect(headOf(dir)).toBe(advanced);
    expect(porcelain(dir)).toBe("");
  });

  it("release-and-hotfix-flow AC-1 the text output names the provider, the branch, the worktree and the base commit", async () => {
    const env = makeDeliveryEnv();
    const run = await runRelease(env, ["start", "--version", "1.2.0"]);
    expect(run.code, run.err).toBe(0);
    for (const text of [
      "git",
      BRANCH,
      join(env.root, "release-1.2.0"),
      env.base,
    ]) {
      expect(run.out).toContain(text);
    }
  });

  it("release-and-hotfix-flow EC-2 the base is <remote>/<base_branch> of the configuration", async () => {
    const env = makeDeliveryEnv({ configExtra: ["base_branch: develop"] });
    gitSync(env.repo, "push", "-q", "origin", "main:develop");
    const develop = advanceRemote(env.bare, "develop", { "d.txt": "d\n" });
    const run = await runRelease(env, [
      "start",
      "--version",
      "1.2.0",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(resultOf(run)["base_commit"]).toBe(develop);
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${BRANCH}`)).toBe(
      develop,
    );
  });

  it("release-and-hotfix-flow AC-1 with the Orca provider the worktree is created through Orca from origin/dev", async () => {
    const env = makeDeliveryEnv({ provider: "orca" });
    const run = await runRelease(env, [
      "start",
      "--version",
      "1.2.0",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(env.orca.createCalls).toHaveLength(1);
    expect(env.orca.createCalls[0]).toMatchObject({
      name: BRANCH,
      baseBranch: "origin/dev",
    });
    expect(resultOf(run)).toMatchObject({
      kind: "release",
      branch: BRANCH,
      provider: "orca",
      worktree: env.orca.created[0]?.path,
      base_commit: env.base,
    });
    expect(worktreeOf(env.repo, BRANCH)).toBe(env.orca.created[0]?.path);
  });

  it.each([
    { label: "1.2 without a patch", version: "1.2" },
    { label: "v1.2.0 with a prefix", version: "v1.2.0" },
    { label: "01.2.3 with a leading zero", version: "01.2.3" },
    { label: "1.2.0-rc.1 with a pre-release suffix", version: "1.2.0-rc.1" },
    { label: "an empty string", version: "" },
  ])(
    "release-and-hotfix-flow AC-4 the invalid version $label exits 3 naming the value and creates nothing",
    async ({ version }) => {
      const env = makeDeliveryEnv();
      const before = repoShape(env.repo);
      const run = await runRelease(env, ["start", "--version", version]);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(`"${version}"`);
      expect(repoShape(env.repo)).toEqual(before);
    },
  );

  it("release-and-hotfix-flow EC-1 a missing --version exits 2", async () => {
    const env = makeDeliveryEnv();
    const run = await runRelease(env, ["start"]);
    expect(run.code).toBe(2);
    expect(run.err).toContain("--version");
  });

  it.each([
    {
      label: "a local branch release/1.2.0",
      arrange: (env: DeliveryEnv) => {
        gitSync(env.repo, "branch", BRANCH, "origin/dev");
      },
    },
    {
      label: "a branch release/1.2.0 on the remote",
      arrange: (env: DeliveryEnv) => {
        pushToRemote(env.bare, BRANCH, { "r.txt": "r\n" });
      },
    },
    {
      label: "a local tag v1.2.0",
      arrange: (env: DeliveryEnv) => {
        gitSync(env.repo, "tag", TAG, "origin/dev");
      },
    },
    {
      label: "a directory at the worktree path",
      arrange: (env: DeliveryEnv) => {
        mkdirSync(join(env.root, "release-1.2.0"));
      },
    },
  ])(
    "release-and-hotfix-flow AC-4 $label exits 3 and creates nothing",
    async ({ arrange }) => {
      const env = makeDeliveryEnv();
      arrange(env);
      const before = repoShape(env.repo);
      const run = await runRelease(env, ["start", "--version", "1.2.0"]);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toMatch(/1\.2\.0/);
      const after = repoShape(env.repo);
      expect(
        after.branches.filter((name) => name.startsWith("release/")),
      ).toEqual(before.branches.filter((name) => name.startsWith("release/")));
      expect(after.worktrees).toEqual(before.worktrees);
      expect(env.orca.calls).toEqual([]);
    },
  );

  it("release-and-hotfix-flow EC-2 a base branch that does not exist on the remote exits 3 naming origin/develop", async () => {
    const env = makeDeliveryEnv({ configExtra: ["base_branch: develop"] });
    const before = repoShape(env.repo);
    const run = await runRelease(env, ["start", "--version", "1.2.0"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("origin/develop");
    expect(repoShape(env.repo)).toEqual(before);
  });

  it("release-and-hotfix-flow EC-2 a failing git fetch exits 5 and creates nothing", async () => {
    const env = makeDeliveryEnv();
    breakRemote(env.repo);
    const before = repoShape(env.repo);
    const run = await runRelease(env, ["start", "--version", "1.2.0"]);
    expect(run.code, run.err).toBe(5);
    expect(run.err).toContain("fetch");
    expect(repoShape(env.repo)).toEqual(before);
  });

  it("release-and-hotfix-flow EC-2 the branch of a remote that was pruned is free again after the fetch", async () => {
    const env = makeDeliveryEnv();
    gitSync(env.repo, "update-ref", `refs/remotes/origin/${BRANCH}`, env.base);
    const run = await runRelease(env, ["start", "--version", "1.2.0"]);
    expect(run.code, run.err).toBe(0);
    expect(hasBranch(env.repo, BRANCH)).toBe(true);
  });
});

describe("release finish", () => {
  it("release-and-hotfix-flow AC-2 creates the annotated local tag v<version> on the branch tip and writes the MR/PR files to main and dev", async () => {
    const { env, dir } = startedRelease();
    const tip = headOf(dir);
    const remoteBefore = refsOf(env.bare);
    const run = await runRelease(env, [
      "finish",
      "--version",
      "1.2.0",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(parseSingleJson(run.out)).toMatchObject({
      command: "release finish",
      ok: true,
      exit_code: 0,
    });
    expect(tagInfo(env.repo, TAG)).toEqual({
      type: "tag",
      commit: tip,
      message: "release 1.2.0",
    });
    expect(headOf(dir)).toBe(tip);
    const main = filesOf(dir, "main");
    const dev = filesOf(dir, "dev");
    expect(resultOf(run)).toEqual({
      kind: "release",
      branch: BRANCH,
      tag: TAG,
      files: [main, dev],
      merge_requests: [
        {
          target: "main",
          title: "merge(release-1.2.0): merge release/1.2.0 into main",
          file: main,
        },
        {
          target: "dev",
          title: "merge(release-1.2.0): merge release/1.2.0 into dev",
          file: dev,
        },
      ],
    });
    expect(porcelain(dir).split("\n").sort()).toEqual([
      "?? memory-bank/releases/1.2.0/to-dev.md",
      "?? memory-bank/releases/1.2.0/to-main.md",
    ]);
    expect(refsOf(env.bare)).toBe(remoteBefore);
  });

  it("release-and-hotfix-flow AC-2 each file names source, target, title and tag and lists the changes against its target", async () => {
    const { env, dir } = startedRelease();
    const run = await runRelease(env, [
      "finish",
      "--version",
      "1.2.0",
      "--json",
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
        `merge(release-1.2.0): merge release/1.2.0 into ${target}`,
      );
      expect(document.get("tag")).toBe(TAG);
      const body = document.body.toString("utf8");
      expect(body).toContain("## Changes per module");
      expect(body).toContain("  A VERSION");
      expect(body).toContain("  A docs/en/release.md");
    }
  });

  it("release-and-hotfix-flow EC-4 the file of main lists the changes of the branch and not those that main gained meanwhile", async () => {
    const { env, dir } = startedRelease();
    advanceRemote(env.bare, "main", { "only-main.txt": "m\n" });
    const run = await runRelease(env, [
      "finish",
      "--version",
      "1.2.0",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const bodyOf = (target: string): string =>
      FrontmatterDocument.parse(
        readFileSync(filesOf(dir, target)),
      ).body.toString("utf8");
    expect(bodyOf("dev")).toContain("  A VERSION");
    expect(bodyOf("main")).toContain("  A VERSION");
    expect(bodyOf("main")).not.toContain("only-main.txt");
  });

  it("release-and-hotfix-flow EC-4 --summary, --breaking and --verification fill the sections of both files", async () => {
    const { env, dir } = startedRelease();
    const run = await runRelease(env, [
      "finish",
      "--version",
      "1.2.0",
      "--summary",
      "Release 1.2.0 of the tool.",
      "--breaking",
      "Config key a is renamed",
      "--verification",
      "Ran the release checks",
    ]);
    expect(run.code, run.err).toBe(0);
    for (const target of ["main", "dev"]) {
      const body = FrontmatterDocument.parse(
        readFileSync(filesOf(dir, target)),
      ).body.toString("utf8");
      expect(body).toContain("## Summary\n\nRelease 1.2.0 of the tool.\n");
      expect(body).toContain(
        "## Breaking changes\n\n- Config key a is renamed\n",
      );
      expect(body).toContain("## Verification\n\n- Ran the release checks\n");
    }
  });

  it("release-and-hotfix-flow EC-3 without --version the current branch must be the release branch", async () => {
    const { env, dir } = startedRelease();
    const fromMain = await runRelease(env, ["finish"], env.repo);
    expect(fromMain.code, fromMain.err).toBe(3);
    expect(tagInfo(env.repo, TAG)).toBeUndefined();
    const fromRelease = await runRelease(env, ["finish", "--json"], dir);
    expect(fromRelease.code, fromRelease.err).toBe(0);
    expect(resultOf(fromRelease)).toMatchObject({ branch: BRANCH, tag: TAG });
    expect(tagInfo(env.repo, TAG)?.commit).toBe(headOf(dir));
  });

  it("release-and-hotfix-flow EC-3 with --version the registered worktree of the branch is found whatever the current directory is", async () => {
    const { env, dir } = startedRelease();
    const run = await runRelease(
      env,
      ["finish", "--version", "1.2.0", "--json"],
      env.topicDir,
    );
    expect(run.code, run.err).toBe(0);
    expect(existsSync(filesOf(dir, "main"))).toBe(true);
    expect(existsSync(join(env.topicDir, "memory-bank/releases"))).toBe(false);
  });

  it.each([
    {
      label: "a worktree with an untracked file",
      arrange: (_env: DeliveryEnv, dir: string) => {
        writeFiles(dir, { "stray.txt": "s\n" });
      },
      version: "1.2.0",
    },
    {
      label: "a worktree with a modified file",
      arrange: (_env: DeliveryEnv, dir: string) => {
        writeFiles(dir, { VERSION: "changed\n" });
      },
      version: "1.2.0",
    },
    {
      label: "a branch that does not exist",
      arrange: () => undefined,
      version: "9.9.9",
    },
    {
      label: "a tag that already exists",
      arrange: (env: DeliveryEnv) => {
        gitSync(env.repo, "tag", TAG, "origin/dev");
      },
      version: "1.2.0",
    },
    {
      label: "a branch without a registered worktree",
      arrange: (env: DeliveryEnv, dir: string) => {
        gitSync(env.repo, "worktree", "remove", "--force", dir);
      },
      version: "1.2.0",
    },
    {
      label: "an invalid version",
      arrange: () => undefined,
      version: "1.2",
    },
  ])(
    "release-and-hotfix-flow EC-3 $label exits 3 and writes nothing",
    async ({ arrange, version }) => {
      const { env, dir } = startedRelease();
      arrange(env, dir);
      const before = repoShape(env.repo);
      const run = await runRelease(env, ["finish", "--version", version]);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(version);
      expect(repoShape(env.repo)).toEqual(before);
      expect(existsSync(join(dir, "memory-bank/releases"))).toBe(false);
      expect(tagInfo(env.repo, `v${version}`)?.type).not.toBe("tag");
    },
  );

  it("release-and-hotfix-flow AC-4 an existing tag is left as it was", async () => {
    const { env } = startedRelease();
    gitSync(env.repo, "tag", TAG, "origin/dev");
    const before = tagInfo(env.repo, TAG);
    const run = await runRelease(env, ["finish", "--version", "1.2.0"]);
    expect(run.code, run.err).toBe(3);
    expect(tagInfo(env.repo, TAG)).toEqual(before);
  });

  it("release-and-hotfix-flow AC-4 a second finish exits 3 because the tag exists", async () => {
    const { env } = startedRelease();
    const first = await runRelease(env, ["finish", "--version", "1.2.0"]);
    expect(first.code, first.err).toBe(0);
    const second = await runRelease(env, ["finish", "--version", "1.2.0"]);
    expect(second.code, second.err).toBe(3);
    expect(second.err).toContain(TAG);
  });

  it("release-and-hotfix-flow EC-4 a failed file write deletes the tag again", async () => {
    const { env, dir } = startedRelease();
    writeAndCommit(dir, {
      "memory-bank/releases": "a file where a directory is needed\n",
    });
    const tip = headOf(dir);
    const run = await runRelease(env, ["finish", "--version", "1.2.0"]);
    expect(run.code).toBe(1);
    expect(run.err).toContain("memory-bank/releases");
    expect(run.err).toContain(TAG);
    expect(tagInfo(env.repo, TAG)).toBeUndefined();
    expect(headOf(dir)).toBe(tip);
    expect(porcelain(dir)).toBe("");
  });

  it("release-and-hotfix-flow EC-4 a summary with a forbidden pattern exits 3 and neither the tag nor a file is created", async () => {
    const { env, dir } = startedRelease();
    const run = await runRelease(env, [
      "finish",
      "--version",
      "1.2.0",
      "--summary",
      GENERATED + " by a tool",
    ]);
    expect(run.code, run.err).toBe(3);
    expect(tagInfo(env.repo, TAG)).toBeUndefined();
    expect(existsSync(join(dir, "memory-bank/releases"))).toBe(false);
  });

  it("release-and-hotfix-flow EC-4 a failing git fetch exits 5 and --no-fetch skips it", async () => {
    const { env, dir } = startedRelease();
    breakRemote(env.repo);
    const failed = await runRelease(env, ["finish", "--version", "1.2.0"]);
    expect(failed.code, failed.err).toBe(5);
    expect(tagInfo(env.repo, TAG)).toBeUndefined();
    expect(existsSync(join(dir, "memory-bank/releases"))).toBe(false);
    const skipped = await runRelease(env, [
      "finish",
      "--version",
      "1.2.0",
      "--no-fetch",
    ]);
    expect(skipped.code, skipped.err).toBe(0);
    expect(tagInfo(env.repo, TAG)?.type).toBe("tag");
  });
});
