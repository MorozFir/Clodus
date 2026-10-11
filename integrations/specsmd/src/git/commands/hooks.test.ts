// EN: Tests of story install-git-hooks (AC-1..AC-4, EC-1..EC-3, EC-6): `aidlc-git hooks install|uninstall|status` on
// EN: temporary repositories with the isolated git environment; the repository of this project is never touched.
// RU: Тесты истории install-git-hooks (AC-1..AC-4, EC-1..EC-3, EC-6): `aidlc-git hooks install|uninstall|status` во
// RU: временных репозиториях с изолированным окружением git; репозиторий этого проекта не затрагивается.
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  gitTestEnv,
  makeRepo,
  makeTempDir,
} from "../../shared/test-helpers.js";
import {
  assertProperty,
  parseSingleJson,
  runGitCli,
  type CliRun,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const HOOKS = "integrations/specsmd/githooks";
const MARKER = "aidlc.hooksInstalled";
const NAMES = ["commit-msg", "pre-commit", "pre-push"] as const;

// EN: A repository that tracks the three hook files; `skip` leaves files out, `plain` leaves the directory out.
// RU: Репозиторий с тремя файлами хуков; `skip` пропускает файлы, `plain` пропускает весь каталог.
function hooksRepo(
  options: { skip?: readonly string[]; plain?: boolean } = {},
): string {
  const files: Record<string, string> = {};
  if (options.plain !== true) {
    for (const name of NAMES) {
      if (!(options.skip ?? []).includes(name)) {
        files[`${HOOKS}/${name}`] = "#!/bin/sh\nexit 0\n";
      }
    }
  }
  const repo = realpathSync(makeRepo(files));
  for (const name of NAMES) {
    if (!(options.skip ?? []).includes(name) && options.plain !== true) {
      chmodSync(join(repo, HOOKS, name), 0o755);
    }
  }
  return repo;
}

function globalConfig(value: string): string {
  const file = join(makeTempDir("aidlc-global-"), "gitconfig");
  writeFileSync(file, `[core]\n\thooksPath = ${value}\n`);
  return file;
}

// EN: `git config` of the repository with the same isolated environment as the command under test.
// RU: `git config` репозитория с тем же изолированным окружением, что у проверяемой команды.
function config(
  repo: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv = {},
): { status: number | null; stdout: string } {
  const result = spawnSync("git", ["config", ...args], {
    cwd: repo,
    encoding: "utf8",
    env: { ...gitTestEnv(), ...env },
  });
  return { status: result.status, stdout: result.stdout.trim() };
}

const local = (repo: string, key: string): string | undefined => {
  const result = config(repo, ["--local", "--get", key]);
  return result.status === 0 ? result.stdout : undefined;
};

const localConfigText = (repo: string): string =>
  readFileSync(join(repo, ".git", "config"), "utf8");

const text = (run: CliRun): string => `${run.out}\n${run.err}`;

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

const hooks = (
  repo: string,
  action: string,
  extra: readonly string[] = [],
  env: NodeJS.ProcessEnv = {},
): Promise<CliRun> => runGitCli(repo, ["hooks", action, ...extra], env);

describe("hooks install", () => {
  it("install-git-hooks AC-1 sets core.hooksPath to integrations/specsmd/githooks in the local scope and records the marker", async () => {
    const repo = hooksRepo();
    const run = await hooks(repo, "install");
    expect(run.code, run.err).toBe(0);
    expect(local(repo, "core.hooksPath")).toBe(HOOKS);
    expect(local(repo, MARKER)).toBe(HOOKS);
  });

  it("install-git-hooks EC-1 writes the setting where the linked worktrees of the repository see it", async () => {
    const repo = hooksRepo();
    const linked = join(makeTempDir("aidlc-linked-"), "wt");
    gitSync(repo, "worktree", "add", "-q", "-b", "feature/w", linked);
    const run = await hooks(repo, "install");
    expect(run.code, run.err).toBe(0);
    expect(config(linked, ["--get", "core.hooksPath"]).stdout).toBe(HOOKS);
  });

  it("install-git-hooks EC-1 is idempotent: the second run exits 0 and changes nothing", async () => {
    const repo = hooksRepo();
    const first = await hooks(repo, "install");
    const snapshot = localConfigText(repo);
    const second = await hooks(repo, "install");
    expect(first.code, first.err).toBe(0);
    expect(second.code, second.err).toBe(0);
    expect(localConfigText(repo)).toBe(snapshot);
    expect(local(repo, "core.hooksPath")).toBe(HOOKS);
  });

  it("install-git-hooks AC-2 refuses another local core.hooksPath with exit 3 naming it and changes nothing", async () => {
    const repo = hooksRepo();
    gitSync(repo, "config", "core.hooksPath", "/opt/other-hooks");
    const snapshot = localConfigText(repo);
    const run = await hooks(repo, "install");
    expect(run.code).toBe(3);
    expect(text(run)).toContain("/opt/other-hooks");
    expect(localConfigText(repo)).toBe(snapshot);
  });

  it("install-git-hooks AC-2 treats a value of the global scope as another core.hooksPath", async () => {
    const repo = hooksRepo();
    const global = globalConfig("/opt/global-hooks");
    const before = readFileSync(global, "utf8");
    const snapshot = localConfigText(repo);
    const run = await hooks(repo, "install", [], { GIT_CONFIG_GLOBAL: global });
    expect(run.code).toBe(3);
    expect(text(run)).toContain("/opt/global-hooks");
    expect(localConfigText(repo)).toBe(snapshot);
    expect(readFileSync(global, "utf8")).toBe(before);
  });

  it("install-git-hooks AC-2 treats a value of the worktree scope as another core.hooksPath", async () => {
    const repo = hooksRepo();
    gitSync(repo, "config", "extensions.worktreeConfig", "true");
    gitSync(repo, "config", "--worktree", "core.hooksPath", "/opt/wt-hooks");
    const snapshot = localConfigText(repo);
    const run = await hooks(repo, "install");
    expect(run.code).toBe(3);
    expect(text(run)).toContain("/opt/wt-hooks");
    expect(localConfigText(repo)).toBe(snapshot);
  });

  it("install-git-hooks AC-2 property: for any foreign core.hooksPath the command exits 3 and every configuration scope stays byte-identical", async () => {
    const repo = hooksRepo();
    const global = globalConfig("/opt/global-hooks");
    const values = fc
      .stringMatching(/^[/]?[a-z][a-z0-9_./-]{0,24}$/)
      .filter((value) => !value.includes("githooks"));
    await assertProperty(
      fc.asyncProperty(values, async (value) => {
        gitSync(repo, "config", "--local", "core.hooksPath", value);
        const localBefore = localConfigText(repo);
        const globalBefore = readFileSync(global, "utf8");
        const run = await hooks(repo, "install", [], {
          GIT_CONFIG_GLOBAL: global,
        });
        expect(run.code).toBe(3);
        expect(localConfigText(repo)).toBe(localBefore);
        expect(readFileSync(global, "utf8")).toBe(globalBefore);
      }),
      { numRuns: 20 },
    );
  });

  it("install-git-hooks EC-1 refuses with exit 3 when the hooks directory is missing", async () => {
    const repo = hooksRepo({ plain: true });
    const snapshot = localConfigText(repo);
    const run = await hooks(repo, "install");
    expect(run.code).toBe(3);
    expect(localConfigText(repo)).toBe(snapshot);
  });

  it("install-git-hooks EC-1 refuses with exit 3 when one of the three hook files is missing and names it", async () => {
    const repo = hooksRepo({ skip: ["pre-push"] });
    const snapshot = localConfigText(repo);
    const run = await hooks(repo, "install");
    expect(run.code).toBe(3);
    expect(text(run)).toContain("pre-push");
    expect(localConfigText(repo)).toBe(snapshot);
  });

  it("install-git-hooks EC-1 refuses with exit 3 outside a repository", async () => {
    const dir = realpathSync(makeTempDir("aidlc-norepo-"));
    const run = await runGitCli(dir, ["hooks", "install"], {
      GIT_CEILING_DIRECTORIES: dir,
    });
    expect(run.code).toBe(3);
  });
});

describe("hooks uninstall", () => {
  it("install-git-hooks AC-3 removes core.hooksPath and the marker when the setting points to the tracked hooks", async () => {
    const repo = hooksRepo();
    expect((await hooks(repo, "install")).code).toBe(0);
    const run = await hooks(repo, "uninstall");
    expect(run.code, run.err).toBe(0);
    expect(local(repo, "core.hooksPath")).toBeUndefined();
    expect(local(repo, MARKER)).toBeUndefined();
  });

  it("install-git-hooks EC-2 treats an absolute path and a value with a trailing slash that resolve to the tracked hooks as ours", async () => {
    const absolute = hooksRepo();
    gitSync(absolute, "config", "core.hooksPath", join(absolute, HOOKS));
    const slash = hooksRepo();
    gitSync(slash, "config", "core.hooksPath", `${HOOKS}/`);
    const first = await hooks(absolute, "uninstall");
    const second = await hooks(slash, "uninstall");
    expect(first.code, first.err).toBe(0);
    expect(second.code, second.err).toBe(0);
    expect(local(absolute, "core.hooksPath")).toBeUndefined();
    expect(local(slash, "core.hooksPath")).toBeUndefined();
  });

  it("install-git-hooks AC-3 refuses a foreign core.hooksPath with exit 3 and changes nothing", async () => {
    const repo = hooksRepo();
    gitSync(repo, "config", "core.hooksPath", "/opt/other-hooks");
    const snapshot = localConfigText(repo);
    const run = await hooks(repo, "uninstall");
    expect(run.code).toBe(3);
    expect(text(run)).toContain("/opt/other-hooks");
    expect(localConfigText(repo)).toBe(snapshot);
  });

  it("install-git-hooks EC-2 exits 0 with nothing to uninstall when core.hooksPath is unset", async () => {
    const repo = hooksRepo();
    const snapshot = localConfigText(repo);
    const run = await hooks(repo, "uninstall");
    expect(run.code, run.err).toBe(0);
    expect(text(run)).toContain("nothing to uninstall");
    expect(localConfigText(repo)).toBe(snapshot);
  });

  it("install-git-hooks EC-2 refuses a value of ours that comes from the global scope and does not change it", async () => {
    const repo = hooksRepo();
    const global = globalConfig(HOOKS);
    const before = readFileSync(global, "utf8");
    const run = await hooks(repo, "uninstall", [], {
      GIT_CONFIG_GLOBAL: global,
    });
    expect(run.code).toBe(3);
    expect(readFileSync(global, "utf8")).toBe(before);
  });
});

describe("hooks status", () => {
  async function status(
    repo: string,
    env: NodeJS.ProcessEnv = {},
  ): Promise<{ run: CliRun; result: Record<string, unknown> }> {
    const run = await hooks(repo, "status", ["--json"], env);
    return { run, result: resultOf(run) };
  }

  it("install-git-hooks EC-3 reports installed with exit 0 after install", async () => {
    const repo = hooksRepo();
    expect((await hooks(repo, "install")).code).toBe(0);
    const { run, result } = await status(repo);
    expect(run.code, run.err).toBe(0);
    expect(result["state"]).toBe("installed");
    expect(result["hooks_path"]).toBe(HOOKS);
    expect(result["expected"]).toBe(HOOKS);
    expect(result["problems"]).toEqual([]);
  });

  it("install-git-hooks EC-3 reports not-installed with exit 0 when nothing is set and there is no marker", async () => {
    const repo = hooksRepo();
    const { run, result } = await status(repo);
    expect(run.code, run.err).toBe(0);
    expect(result["state"]).toBe("not-installed");
    expect(result["expected"]).toBe(HOOKS);
  });

  it("install-git-hooks EC-3 reports foreign with exit 0 for another core.hooksPath without the marker", async () => {
    const repo = hooksRepo();
    gitSync(repo, "config", "core.hooksPath", "/opt/other-hooks");
    const { run, result } = await status(repo);
    expect(run.code, run.err).toBe(0);
    expect(result["state"]).toBe("foreign");
    expect(result["hooks_path"]).toBe("/opt/other-hooks");
  });

  it("install-git-hooks EC-3 reports changed with exit 3 naming the value when the marker is present and core.hooksPath points elsewhere", async () => {
    const repo = hooksRepo();
    expect((await hooks(repo, "install")).code).toBe(0);
    gitSync(repo, "config", "core.hooksPath", "/opt/other-hooks");
    const { run, result } = await status(repo);
    expect(run.code).toBe(3);
    expect(result["state"]).toBe("changed");
    expect(result["hooks_path"]).toBe("/opt/other-hooks");
    expect(JSON.stringify(result["problems"])).toContain("/opt/other-hooks");
  });

  it("install-git-hooks EC-3 reports missing with exit 3 when the marker is present and core.hooksPath is unset", async () => {
    const repo = hooksRepo();
    expect((await hooks(repo, "install")).code).toBe(0);
    gitSync(repo, "config", "--unset", "core.hooksPath");
    const { run, result } = await status(repo);
    expect(run.code).toBe(3);
    expect(result["state"]).toBe("missing");
  });

  it("install-git-hooks EC-3 reports incomplete with exit 3 naming a hook file that is missing", async () => {
    const repo = hooksRepo();
    expect((await hooks(repo, "install")).code).toBe(0);
    rmSync(join(repo, HOOKS, "pre-push"));
    const { run, result } = await status(repo);
    expect(run.code).toBe(3);
    expect(result["state"]).toBe("incomplete");
    expect(JSON.stringify(result["problems"])).toContain("pre-push");
  });

  it("install-git-hooks EC-3 reports incomplete with exit 3 naming a hook file that is not executable", async () => {
    const repo = hooksRepo();
    expect((await hooks(repo, "install")).code).toBe(0);
    chmodSync(join(repo, HOOKS, "commit-msg"), 0o644);
    const { run, result } = await status(repo);
    expect(run.code).toBe(3);
    expect(result["state"]).toBe("incomplete");
    expect(JSON.stringify(result["problems"])).toContain("commit-msg");
  });

  it("install-git-hooks AC-4 leaves a fresh clone without core.hooksPath and reports not-installed", async () => {
    const origin = hooksRepo();
    expect((await hooks(origin, "install")).code).toBe(0);
    const clone = join(makeTempDir("aidlc-clone-"), "clone");
    gitSync(origin, "clone", "-q", origin, clone);
    const { run, result } = await status(clone);
    expect(config(clone, ["--get", "core.hooksPath"]).status).not.toBe(0);
    expect(run.code, run.err).toBe(0);
    expect(result["state"]).toBe("not-installed");
  });
});

describe("hooks usage", () => {
  it("install-git-hooks EC-6 exits 2 for a missing and for an unknown subcommand while a valid subcommand works", async () => {
    const repo = hooksRepo();
    const bare = await runGitCli(repo, ["hooks"]);
    const unknown = await runGitCli(repo, ["hooks", "frobnicate"]);
    const valid = await hooks(repo, "status");
    expect(bare.code).toBe(2);
    expect(unknown.code).toBe(2);
    expect(valid.code, valid.err).toBe(0);
  });
});
