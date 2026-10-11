// EN: Tests of story integrate-work-branch (AC-1..AC-4, EC-1..EC-4, EC-8..EC-10): `aidlc-git integrate` on temporary
// EN: repositories with real git, a bare local remote, the git provider and `FakeOrca`; the real `orca` is never started.
// RU: Тесты истории integrate-work-branch (AC-1..AC-4, EC-1..EC-4, EC-8..EC-10): `aidlc-git integrate` во временных
// RU: репозиториях с настоящим git, локальным bare-remote, провайдером git и `FakeOrca`; настоящий `orca` не запускается.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  BOLT_PATH,
  INCEPTION_BRANCH,
  INCEPTION_LOG_PATH,
  INTENT_ID,
  LOG_PATH,
  NOW,
  OPERATIONS_BRANCH,
  REQUIREMENTS_PATH,
  TOPIC,
  WORK_BRANCH,
  commitAll,
  commitMessage,
  gitBlockOf,
  hasBranch,
  headOf,
  makeWorkEnv,
  parseSingleJson,
  porcelain,
  requirementsMd,
  runGitCli,
  worktreeOf,
  eventRows,
  type CliRun,
  type WorkEnv,
  type WorkEnvOptions,
} from "../test-helpers.js";
import { GENERATED } from "../test-helpers.js";

afterEach(cleanupTempDirs);

type Overrides = Record<string, string | null>;

function integrateArgs(overrides: Overrides = {}): string[] {
  const options: Overrides = {
    "--intent": INTENT_ID,
    "--bolt": BOLT_ID,
    ...overrides,
  };
  return [
    "integrate",
    ...Object.entries(options).flatMap(([key, value]) =>
      value === null ? [] : [key, value],
    ),
  ];
}

function runIntegrate(
  env: WorkEnv,
  cwd: string,
  overrides: Overrides = {},
  extra: readonly string[] = [],
): Promise<CliRun> {
  return runGitCli(cwd, [...integrateArgs(overrides), ...extra], {}, env.deps);
}

interface MergeJson {
  readonly intent: string;
  readonly target: { kind: string; id: string };
  readonly mode: string;
  readonly topic: string;
  readonly branch: string;
  readonly merge_commit: string;
  readonly integrated_commit: string;
  readonly record_commit: string;
  readonly removed: boolean;
  readonly paths: { kind: string; path: string }[];
}

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

function mergeOf(run: CliRun): MergeJson {
  return resultOf(run) as unknown as MergeJson;
}

// EN: `<kind> <path>` lines of `git diff --name-status <from>...<to>`, sorted.
// RU: Строки `<вид> <путь>` из `git diff --name-status <from>...<to>`, отсортированные.
function diffLines(repo: string, from: string, to: string): string[] {
  return gitSync(repo, "diff", "--name-status", `${from}...${to}`)
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => line.replace("\t", " "))
    .sort();
}

function parentsOf(repo: string, commit: string): string[] {
  return gitSync(repo, "rev-list", "--parents", "-n", "1", commit)
    .split(" ")
    .slice(1);
}

function committedPaths(dir: string, commit = "HEAD"): string[] {
  return gitSync(
    dir,
    "diff-tree",
    "--no-commit-id",
    "--name-status",
    "-r",
    "--no-renames",
    commit,
  )
    .split("\n")
    .filter((line) => line !== "")
    .sort();
}

function isWorkRemoved(env: WorkEnv): boolean {
  return (
    !existsSync(env.workDir) &&
    worktreeOf(env.repo, WORK_BRANCH) === undefined &&
    !hasBranch(env.repo, WORK_BRANCH)
  );
}

function isIntact(env: WorkEnv): boolean {
  return (
    existsSync(env.workDir) &&
    worktreeOf(env.repo, WORK_BRANCH) === env.workDir &&
    hasBranch(env.repo, WORK_BRANCH)
  );
}

function hasMergeHead(dir: string): boolean {
  try {
    gitSync(dir, "rev-parse", "-q", "--verify", "MERGE_HEAD");
    return true;
  } catch {
    return false;
  }
}

// EN: An operations stage branch with its worktree and a committed change, started from the topic branch.
// RU: Ветка стадии operations с worktree и закоммиченным изменением, начатая от ветки topic.
function addOperations(env: WorkEnv): string {
  const dir = join(env.root, `feature-demo--operations--${INTENT_ID}`);
  gitSync(
    env.repo,
    "worktree",
    "add",
    "-q",
    "-b",
    OPERATIONS_BRANCH,
    dir,
    TOPIC,
  );
  writeFiles(dir, {
    [`memory-bank/intents/${INTENT_ID}/operations-log.md`]: "# Operations\n",
  });
  commitAll(dir, "operations work");
  return dir;
}

// EN: A conflicting change of `shared.txt` and `other.txt` on the topic branch and on the bolt branch.
// RU: Конфликтующее изменение `shared.txt` и `other.txt` в ветке topic и в ветке болта.
function conflictEnv(options: WorkEnvOptions = {}): WorkEnv {
  const env = makeWorkEnv({
    files: { "other.txt": "base\n" },
    ...options,
  });
  writeFiles(env.topicDir, { "shared.txt": "topic\n", "other.txt": "topic\n" });
  commitAll(env.topicDir, "topic change");
  writeFiles(env.workDir, { "shared.txt": "work\n", "other.txt": "work\n" });
  commitAll(env.workDir, "work change");
  return env;
}

describe("integrate of a bolt", () => {
  it("integrate-work-branch AC-1 merges the bolt branch with --no-ff in the topic worktree, records integrated_commit, removes the worktree and deletes the branch", async () => {
    const env = makeWorkEnv();
    const remote = gitSync(env.repo, "ls-remote", "origin");
    const result = await runIntegrate(env, env.topicDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    const json = mergeOf(result);
    expect(parseSingleJson(result.out)).toMatchObject({
      command: "integrate",
      ok: true,
      exit_code: 0,
    });
    expect(json).toMatchObject({
      intent: INTENT_ID,
      target: { kind: "bolt", id: BOLT_ID },
      mode: "local-merge",
      topic: TOPIC,
      branch: WORK_BRANCH,
      removed: true,
    });
    const merge = json.merge_commit;
    expect(parentsOf(env.topicDir, merge)).toEqual([env.preMerge, env.workTip]);
    expect(json.integrated_commit).toBe(merge);
    expect(json.record_commit).toBe(headOf(env.topicDir));
    expect(parentsOf(env.topicDir, json.record_commit)).toEqual([merge]);
    expect(gitBlockOf(join(env.topicDir, BOLT_PATH))["integrated_commit"]).toBe(
      merge,
    );
    expect(isWorkRemoved(env)).toBe(true);
    expect(env.orca.removed).toEqual([]);
    expect(porcelain(env.topicDir)).toBe("");
    expect(gitSync(env.repo, "ls-remote", "origin")).toBe(remote);
  });

  it("integrate-work-branch AC-1 the merge message is the rendered integration message with the paths of the branch diff grouped by module", async () => {
    const env = makeWorkEnv();
    const expected = diffLines(env.repo, env.preMerge, env.workTip);
    expect(expected.length).toBeGreaterThan(2);
    const result = await runIntegrate(env, env.topicDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    const json = mergeOf(result);
    const message = commitMessage(env.topicDir, json.merge_commit);
    const lines = message.split("\n");
    expect(lines[0]).toBe(`merge(${INTENT_ID}): integrate bolt ${BOLT_ID}`);
    expect(message).toContain(`Merge ${WORK_BRANCH} into ${TOPIC}.`);
    const entries = lines
      .filter((line) => line.startsWith("  "))
      .map((line) => line.slice(2))
      .sort();
    expect(entries).toEqual(expected);
    expect(lines).toContain("docs/en:");
    expect(lines).toContain("integrations/x:");
    expect(
      json.paths.map((item) => `${item.kind} ${item.path}`).sort(),
    ).toEqual(expected);
  });

  it("integrate-work-branch AC-1 the text output names the merge commit and the removed branch", async () => {
    const env = makeWorkEnv();
    const result = await runIntegrate(env, env.topicDir);
    expect(result.code, result.err).toBe(0);
    expect(result.out).toContain(gitSync(env.topicDir, "rev-parse", "HEAD^"));
    expect(result.out).toContain(WORK_BRANCH);
  });

  it("integrate-work-branch EC-9 the bolt record is one commit after the merge with bolt.md and the construction log and a git event", async () => {
    const env = makeWorkEnv();
    const result = await runIntegrate(env, env.topicDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    const json = mergeOf(result);
    expect(committedPaths(env.topicDir)).toEqual([
      `M\t${BOLT_PATH}`,
      `M\t${LOG_PATH}`,
    ]);
    expect(commitMessage(env.topicDir).split("\n")[0]).toBe(
      `docs(core): record integration of bolt ${BOLT_ID}`,
    );
    const rows = eventRows(readFileSync(join(env.topicDir, LOG_PATH), "utf8"));
    expect(rows).toContainEqual({
      timestamp: NOW,
      event: "bolt-integrated",
      branch: WORK_BRANCH,
      worktree: env.workDir,
      commit: json.merge_commit,
    });
    expect(json.integrated_commit).not.toBe(json.record_commit);
  });

  it("integrate-work-branch EC-2 a bolt without a recorded git block is found through the branch name built from the ids and removed by the git provider", async () => {
    const env = makeWorkEnv({ block: "none" });
    const result = await runIntegrate(env, env.topicDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    const json = mergeOf(result);
    expect(json.branch).toBe(WORK_BRANCH);
    expect(gitBlockOf(join(env.topicDir, BOLT_PATH))["integrated_commit"]).toBe(
      json.merge_commit,
    );
    expect(isWorkRemoved(env)).toBe(true);
  });

  it("integrate-work-branch EC-10 --summary is part of the merge message", async () => {
    const env = makeWorkEnv();
    const result = await runIntegrate(
      env,
      env.topicDir,
      {
        "--summary": "Adds the core module.",
      },
      ["--json"],
    );
    expect(result.code, result.err).toBe(0);
    const message = commitMessage(env.topicDir, mergeOf(result).merge_commit);
    expect(message).toContain("Adds the core module.");
    expect(message.indexOf("Adds the core module.")).toBeLessThan(
      message.indexOf("docs/en:"),
    );
  });

  it("render-message-templates EC-3 a summary that breaks the commit rules is refused with exit 3 before anything is merged", async () => {
    const env = makeWorkEnv();
    const result = await runIntegrate(env, env.topicDir, {
      "--summary": GENERATED + " by a tool",
    });
    expect(result.code, result.err).toBe(3);
    expect(result.err).toMatch(/forbidden/i);
    expect(headOf(env.topicDir)).toBe(env.preMerge);
    expect(isIntact(env)).toBe(true);
  });
});

describe("integrate of a stage", () => {
  it("integrate-work-branch EC-9 the inception stage record holds inception_integrated_commit and a stage-integrated event in one commit after the merge", async () => {
    const env = makeWorkEnv();
    const result = await runIntegrate(
      env,
      env.topicDir,
      { "--bolt": null, "--stage": "inception" },
      ["--json"],
    );
    expect(result.code, result.err).toBe(0);
    const json = mergeOf(result);
    expect(json).toMatchObject({
      target: { kind: "stage", id: "inception" },
      mode: "local-merge",
      branch: INCEPTION_BRANCH,
      removed: true,
    });
    const merge = json.merge_commit;
    expect(parentsOf(env.topicDir, merge)).toEqual([
      env.preMerge,
      env.inceptionTip,
    ]);
    expect(commitMessage(env.topicDir, merge).split("\n")[0]).toBe(
      `merge(${INTENT_ID}): integrate stage inception`,
    );
    expect(
      gitBlockOf(join(env.topicDir, REQUIREMENTS_PATH))[
        "inception_integrated_commit"
      ],
    ).toBe(merge);
    expect(committedPaths(env.topicDir)).toEqual([
      `A\t${INCEPTION_LOG_PATH}`,
      `M\t${REQUIREMENTS_PATH}`,
    ]);
    expect(commitMessage(env.topicDir).split("\n")[0]).toBe(
      `docs(${INTENT_ID}): record integration of stage inception`,
    );
    expect(
      eventRows(readFileSync(join(env.topicDir, INCEPTION_LOG_PATH), "utf8")),
    ).toContainEqual({
      timestamp: NOW,
      event: "stage-integrated",
      branch: INCEPTION_BRANCH,
      worktree: env.inceptionDir,
      commit: merge,
    });
    expect(existsSync(env.inceptionDir)).toBe(false);
    expect(hasBranch(env.repo, INCEPTION_BRANCH)).toBe(false);
    expect(isIntact(env)).toBe(true);
  });

  it("integrate-work-branch EC-9 the operations stage is found through the branch name built from the topic, the stage and the intent", async () => {
    const env = makeWorkEnv();
    const dir = addOperations(env);
    const result = await runIntegrate(
      env,
      env.topicDir,
      { "--bolt": null, "--stage": "operations" },
      ["--json"],
    );
    expect(result.code, result.err).toBe(0);
    const json = mergeOf(result);
    expect(json.branch).toBe(OPERATIONS_BRANCH);
    expect(
      gitBlockOf(join(env.topicDir, REQUIREMENTS_PATH))[
        "operations_integrated_commit"
      ],
    ).toBe(json.merge_commit);
    expect(commitMessage(env.topicDir, json.merge_commit).split("\n")[0]).toBe(
      `merge(${INTENT_ID}): integrate stage operations`,
    );
    expect(existsSync(dir)).toBe(false);
    expect(hasBranch(env.repo, OPERATIONS_BRANCH)).toBe(false);
  });
});

describe("integrate with an Orca worktree", () => {
  it("integrate-work-branch EC-8 the removal through Orca deletes the branch itself, no branch deletion follows and the run exits 0", async () => {
    const env = makeWorkEnv({ provider: "orca" });
    const result = await runIntegrate(env, env.topicDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    expect(env.orca.removed).toEqual([env.workDir]);
    expect(isWorkRemoved(env)).toBe(true);
    expect(mergeOf(result).removed).toBe(true);
    expect(gitBlockOf(join(env.topicDir, BOLT_PATH))["integrated_commit"]).toBe(
      mergeOf(result).merge_commit,
    );
  });

  it("integrate-work-branch AC-1 a worktree recorded with the provider git is removed by git although the configuration says orca", async () => {
    const env = makeWorkEnv({ provider: "git", configProvider: "orca" });
    const result = await runIntegrate(env, env.topicDir);
    expect(result.code, result.err).toBe(0);
    expect(env.orca.removed).toEqual([]);
    expect(isWorkRemoved(env)).toBe(true);
  });

  it("integrate-work-branch AC-1 a worktree recorded with the provider orca is removed by Orca although the configuration says git", async () => {
    const env = makeWorkEnv({ provider: "orca", configProvider: "git" });
    const result = await runIntegrate(env, env.topicDir);
    expect(result.code, result.err).toBe(0);
    expect(env.orca.removed).toEqual([env.workDir]);
    expect(isWorkRemoved(env)).toBe(true);
  });
});

describe("integrate conflicts", () => {
  it("integrate-work-branch AC-2 a merge conflict aborts the merge, leaves the topic worktree clean on the pre-merge commit and exits 6 listing the files", async () => {
    const env = conflictEnv();
    const pre = headOf(env.topicDir);
    const result = await runIntegrate(env, env.topicDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(6);
    expect(headOf(env.topicDir)).toBe(pre);
    expect(porcelain(env.topicDir)).toBe("");
    expect(hasMergeHead(env.topicDir)).toBe(false);
    const json = parseSingleJson(result.out);
    expect(json).toMatchObject({ ok: false, exit_code: 6 });
    expect(
      (json["result"] as { conflicts: string[] }).conflicts.sort(),
    ).toEqual(["other.txt", "shared.txt"]);
    const problems = json["problems"] as string[];
    expect(problems.join("\n")).toContain("shared.txt");
    expect(problems.join("\n")).toContain("other.txt");
    expect(result.err).toContain("shared.txt");
    expect(isIntact(env)).toBe(true);
    expect(gitBlockOf(join(env.topicDir, BOLT_PATH))["integrated_commit"]).toBe(
      undefined,
    );
  });
});

describe("integrate refusals", () => {
  const dirtyRows: {
    label: string;
    where: "work" | "topic";
    arrange: (dir: string) => void;
  }[] = [
    {
      label: "an untracked file in the work worktree",
      where: "work",
      arrange: (dir) => {
        writeFiles(dir, { "untracked.txt": "x\n" });
      },
    },
    {
      label: "a modified file in the work worktree",
      where: "work",
      arrange: (dir) => {
        writeFiles(dir, { "docs/en/a.md": "modified\n" });
      },
    },
    {
      label: "a modified file in the topic worktree",
      where: "topic",
      arrange: (dir) => {
        writeFiles(dir, { "README.md": "modified\n" });
      },
    },
    {
      label: "a staged file in the topic worktree",
      where: "topic",
      arrange: (dir) => {
        writeFiles(dir, { "staged.txt": "x\n" });
        gitSync(dir, "add", "staged.txt");
      },
    },
  ];

  it.each(dirtyRows)(
    "integrate-work-branch AC-3 $label exits 3 and nothing is merged",
    async ({ where, arrange }) => {
      const env = makeWorkEnv();
      const dir = where === "work" ? env.workDir : env.topicDir;
      arrange(dir);
      const status = porcelain(dir);
      const result = await runIntegrate(env, env.topicDir);
      expect(result.code, result.err).toBe(3);
      expect(result.err).toContain(dir);
      expect(headOf(env.topicDir)).toBe(env.preMerge);
      expect(headOf(env.workDir)).toBe(env.workTip);
      expect(porcelain(dir)).toBe(status);
      expect(isIntact(env)).toBe(true);
    },
  );

  it("integrate-work-branch AC-3 property: any dirty work worktree or topic worktree leaves HEAD of the topic and the work branch unchanged", async () => {
    const dirtiness = ["untracked", "modified", "staged"] as const;
    const dirty = (dir: string, kind: (typeof dirtiness)[number]): void => {
      if (kind === "untracked") {
        writeFiles(dir, { "dirty-untracked.txt": "x\n" });
      } else if (kind === "modified") {
        writeFiles(dir, { "README.md": "modified\n" });
      } else {
        writeFiles(dir, { "dirty-staged.txt": "x\n" });
        gitSync(dir, "add", "dirty-staged.txt");
      }
    };
    const attempt = async (
      work: (typeof dirtiness)[number] | null,
      topic: (typeof dirtiness)[number] | null,
    ): Promise<void> => {
      const env = makeWorkEnv();
      if (work !== null) {
        dirty(env.workDir, work);
      }
      if (topic !== null) {
        dirty(env.topicDir, topic);
      }
      const result = await runIntegrate(env, env.topicDir);
      expect(result.code, result.err).toBe(3);
      expect(headOf(env.topicDir)).toBe(env.preMerge);
      expect(headOf(env.workDir)).toBe(env.workTip);
      expect(isIntact(env)).toBe(true);
    };
    await attempt("untracked", null);
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...dirtiness, null),
        fc.constantFrom(...dirtiness, null),
        async (work, topic) => {
          fc.pre(work !== null || topic !== null);
          await attempt(work, topic);
        },
      ),
      { numRuns: 6 },
    );
  });

  it.each([
    {
      label: "a work branch that does not exist",
      overrides: {},
      arrange: (env: WorkEnv) => {
        gitSync(env.repo, "worktree", "remove", "--force", env.workDir);
        gitSync(env.repo, "branch", "-D", WORK_BRANCH);
      },
      pattern: new RegExp(WORK_BRANCH),
    },
    {
      label: "a work branch without a worktree",
      overrides: {},
      arrange: (env: WorkEnv) => {
        gitSync(env.repo, "worktree", "remove", "--force", env.workDir);
      },
      pattern: new RegExp(WORK_BRANCH),
    },
    {
      label: "a bolt of another intent",
      overrides: { "--bolt": "core-work-9f9f9f9f" },
      arrange: () => undefined,
      pattern: /core-work-9f9f9f9f/,
    },
    {
      label: "an intent that is unknown",
      overrides: {
        "--intent": "ghost-0a0a0a0a",
        "--bolt": "core-work-0a0a0a0a",
      },
      arrange: () => undefined,
      pattern: /ghost-0a0a0a0a/,
    },
    {
      label: "an inception branch that does not exist",
      overrides: { "--bolt": null, "--stage": "inception" },
      arrange: (env: WorkEnv) => {
        gitSync(env.repo, "worktree", "remove", "--force", env.inceptionDir);
        gitSync(env.repo, "branch", "-D", INCEPTION_BRANCH);
      },
      pattern: new RegExp(INCEPTION_BRANCH),
    },
  ])(
    "integrate-work-branch EC-2 $label exits 3 naming the cause and nothing is merged",
    async ({ arrange, overrides, pattern }) => {
      const env = makeWorkEnv();
      arrange(env);
      const result = await runIntegrate(env, env.topicDir, overrides);
      expect(result.code, result.err).toBe(3);
      expect(result.err).toMatch(pattern);
      expect(headOf(env.topicDir)).toBe(env.preMerge);
      expect(porcelain(env.topicDir)).toBe("");
    },
  );

  it.each([
    { label: "both --stage and --bolt", overrides: { "--stage": "inception" } },
    { label: "neither --stage nor --bolt", overrides: { "--bolt": null } },
    {
      label: "a stage other than inception and operations",
      overrides: { "--bolt": null, "--stage": "construction" },
    },
    {
      label: "an intent that is not an id",
      overrides: { "--intent": "../x" },
    },
    { label: "a bolt that is not an id", overrides: { "--bolt": "Bad_Bolt" } },
    { label: "a missing intent", overrides: { "--intent": null } },
  ])(
    "integrate-work-branch EC-1 $label exits 2 and nothing is merged",
    async ({ overrides }) => {
      const env = makeWorkEnv();
      const result = await runIntegrate(env, env.topicDir, overrides);
      expect(result.code, result.err).toBe(2);
      expect(result.err).not.toBe("");
      expect(headOf(env.topicDir)).toBe(env.preMerge);
      expect(isIntact(env)).toBe(true);
    },
  );

  it("integrate-work-branch EC-4 a branch without changes against the topic exits 3 with nothing to integrate and removes nothing", async () => {
    const env = makeWorkEnv({ changes: false, block: "none" });
    const result = await runIntegrate(env, env.topicDir);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("nothing to integrate");
    expect(headOf(env.topicDir)).toBe(env.preMerge);
    expect(isIntact(env)).toBe(true);
  });
});

describe("integrate and the topic worktree", () => {
  it("integrate-work-branch EC-3 the merge runs in the registered topic worktree whatever the current directory is", async () => {
    const env = makeWorkEnv();
    const mainHead = headOf(env.repo);
    const result = await runIntegrate(env, env.repo, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    const json = mergeOf(result);
    expect(headOf(env.topicDir)).toBe(json.record_commit);
    expect(parentsOf(env.topicDir, json.merge_commit)).toEqual([
      env.preMerge,
      env.workTip,
    ]);
    expect(headOf(env.repo)).toBe(mainHead);
    expect(gitSync(env.repo, "rev-parse", "--abbrev-ref", "HEAD")).toBe("main");
    expect(isWorkRemoved(env)).toBe(true);
  });

  it("integrate-work-branch EC-3 a recorded topic worktree that is no longer registered exits 3 and nothing is merged", async () => {
    const env = makeWorkEnv();
    gitSync(env.repo, "worktree", "remove", "--force", env.topicDir);
    const result = await runIntegrate(env, env.repo);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(TOPIC);
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC}`)).toBe(
      env.preMerge,
    );
    expect(isIntact(env)).toBe(true);
  });

  it("integrate-work-branch EC-3 a recorded topic worktree that has another branch checked out exits 3 and nothing is merged", async () => {
    const env = makeWorkEnv();
    writeFiles(env.repo, {
      [REQUIREMENTS_PATH]: requirementsMd({
        topic_branch: TOPIC,
        base_branch: "dev",
        topic_worktree: env.inceptionDir,
        inception_branch: INCEPTION_BRANCH,
        inception_worktree: env.inceptionDir,
        operations_branch: null,
        provider: "git",
      }),
    });
    const result = await runIntegrate(env, env.repo);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(env.inceptionDir);
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC}`)).toBe(
      env.preMerge,
    );
    expect(headOf(env.inceptionDir)).toBe(env.inceptionTip);
    expect(isIntact(env)).toBe(true);
  });
});

describe("integrate with bolt_integration pr", () => {
  const prEnv = (): WorkEnv =>
    makeWorkEnv({ configExtra: ["bolt_integration: pr"] });

  it("integrate-work-branch AC-4 prepares the title and body of an MR/PR to the topic branch without merging or writing anything", async () => {
    const env = prEnv();
    const result = await runIntegrate(
      env,
      env.topicDir,
      { "--summary": "Adds the core module." },
      [
        "--breaking",
        "The core API changed.",
        "--breaking",
        "Old flag removed.",
        "--verification",
        "npm test",
        "--verification",
        "npm run lint",
        "--json",
      ],
    );
    expect(result.code, result.err).toBe(0);
    const json = resultOf(result);
    expect(json).toMatchObject({
      mode: "pr",
      topic: TOPIC,
      branch: WORK_BRANCH,
      title: `merge(${INTENT_ID}): integrate bolt ${BOLT_ID}`,
    });
    expect(json["merge_commit"]).toBeUndefined();
    const body = String(json["body"]);
    for (const section of [
      "## Summary",
      "## Changes per module",
      "## Breaking changes",
      "## Verification",
    ]) {
      expect(body).toContain(section);
    }
    expect(body).toContain("Adds the core module.");
    expect(body).toContain("- The core API changed.");
    expect(body).toContain("- Old flag removed.");
    expect(body).toContain("- npm test");
    expect(body).toContain("- npm run lint");
    for (const line of diffLines(env.repo, env.preMerge, env.workTip)) {
      expect(body).toContain(`  ${line}`);
    }
    expect(headOf(env.topicDir)).toBe(env.preMerge);
    expect(headOf(env.workDir)).toBe(env.workTip);
    expect(porcelain(env.topicDir)).toBe("");
    expect(porcelain(env.workDir)).toBe("");
    expect(isIntact(env)).toBe(true);
  });

  it("integrate-work-branch EC-10 the text output holds the title and the body and without options the sections contain None.", async () => {
    const env = prEnv();
    const result = await runIntegrate(env, env.topicDir);
    expect(result.code, result.err).toBe(0);
    expect(result.out).toContain(
      `merge(${INTENT_ID}): integrate bolt ${BOLT_ID}`,
    );
    expect(result.out).toMatch(/## Breaking changes\n\nNone\./);
    expect(result.out).toMatch(/## Verification\n\nNone\./);
    expect(headOf(env.topicDir)).toBe(env.preMerge);
  });

  it("integrate-work-branch EC-10 a dirty work worktree is refused with exit 3 also in the pr mode", async () => {
    const env = prEnv();
    writeFiles(env.workDir, { "untracked.txt": "x\n" });
    const result = await runIntegrate(env, env.topicDir);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(env.workDir);
  });
});
