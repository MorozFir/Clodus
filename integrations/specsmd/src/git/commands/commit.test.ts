// EN: Tests of story commit-stage-artifacts (AC-1..AC-4, EC-1..EC-7): `aidlc-git commit` on the worktrees of a bolt and of
// EN: the inception and operations stages, on temporary repositories with real git and a bare local remote.
// RU: Тесты истории commit-stage-artifacts (AC-1..AC-4, EC-1..EC-7): `aidlc-git commit` в worktree болта и стадий
// RU: inception и operations во временных репозиториях с настоящим git и локальным bare-remote.
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  BOLT_PATH,
  INTENT_ID,
  LOG_PATH,
  OPERATIONS_BRANCH,
  REQUIREMENTS_PATH,
  TOPIC,
  WORK_BRANCH,
  boltMd,
  commitMessage,
  headOf,
  makeWorkEnv,
  parseSingleJson,
  porcelain,
  requirementsMd,
  runGitCli,
  type CliRun,
  type WorkEnv,
  type WorkEnvOptions,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const PLAN_PATH = `memory-bank/bolts/${BOLT_ID}/vc-01-plan.md`;

interface Snapshot {
  readonly head: string;
  readonly index: string;
  readonly status: string;
}

function snapshot(dir: string): Snapshot {
  return {
    head: headOf(dir),
    index: gitSync(dir, "ls-files", "-s"),
    status: porcelain(dir),
  };
}

// EN: The bolt worktree with the git block of the bolt not yet committed (as `bolt start` leaves it) and the pending
// EN: changes of a stage: a plan file (bolt directory), a source file (owned path) and an entry of the construction log (unit
// EN: directory); outside the stage paths a tracked file is modified and an untracked file exists.
// RU: Worktree болта с еще не закоммиченным блоком git болта (как оставляет `bolt start`) и ожидающими изменениями стадии:
// RU: файл плана (каталог болта), исходный файл (owned path) и запись журнала construction (каталог модуля); вне путей
// RU: стадии изменен отслеживаемый файл и есть неотслеживаемый файл.
function stageEnv(options: WorkEnvOptions = {}): WorkEnv {
  const env = makeWorkEnv({ changes: false, block: "uncommitted", ...options });
  writeFiles(env.workDir, {
    [PLAN_PATH]: "plan\n",
    "integrations/x/src/a.ts": "export const a = 1;\n",
    [LOG_PATH]: "# Construction Log\n\nentry\n",
    "README.md": "changed outside the stage paths\n",
    "scratch.txt": "untracked\n",
  });
  return env;
}

function commitArgs(overrides: Record<string, string | null> = {}): string[] {
  const options: Record<string, string | null> = {
    "--intent": INTENT_ID,
    "--stage": "implement",
    "--bolt": BOLT_ID,
    "--summary": "Implemented the core.",
    ...overrides,
  };
  return [
    "commit",
    ...Object.entries(options).flatMap(([key, value]) =>
      value === null ? [] : [key, value],
    ),
  ];
}

function runCommit(
  env: WorkEnv,
  cwd: string,
  overrides: Record<string, string | null> = {},
  extra: readonly string[] = [],
): Promise<CliRun> {
  return runGitCli(cwd, [...commitArgs(overrides), ...extra], {}, env.deps);
}

interface CommitJson {
  readonly intent: string;
  readonly bolt?: string;
  readonly stage: string;
  readonly branch: string;
  readonly commit: string;
  readonly paths: { kind: string; path: string }[];
  readonly warnings: string[];
}

function resultOf(run: CliRun): CommitJson {
  return parseSingleJson(run.out)["result"] as CommitJson;
}

// EN: Paths of the last commit as `git diff-tree` reports them.
// RU: Пути последнего коммита в виде, который сообщает `git diff-tree`.
function committedPaths(dir: string): string[] {
  return gitSync(
    dir,
    "diff-tree",
    "--no-commit-id",
    "--name-status",
    "-r",
    "--no-renames",
    "HEAD",
  )
    .split("\n")
    .filter((line) => line !== "");
}

const STAGE_PATHS = [
  "A\tintegrations/x/src/a.ts",
  `M\t${BOLT_PATH}`,
  `A\t${PLAN_PATH}`,
  `M\t${LOG_PATH}`,
];

const STAGE_LIST = [
  "integrations/x:",
  "  A integrations/x/src/a.ts",
  "memory-bank/bolts:",
  `  M ${BOLT_PATH}`,
  `  A ${PLAN_PATH}`,
  "memory-bank/intents:",
  `  M ${LOG_PATH}`,
].join("\n");

describe("commit of a bolt stage", () => {
  it("commit-stage-artifacts AC-1 the recorded branch with changes in the stage paths gets one commit with the rendered message and only those paths", async () => {
    const env = stageEnv();
    const before = headOf(env.workDir);
    const result = await runCommit(env, env.workDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    expect(gitSync(env.workDir, "rev-parse", "HEAD^")).toBe(before);
    expect(committedPaths(env.workDir)).toEqual(STAGE_PATHS);
    expect(commitMessage(env.workDir)).toBe(
      `docs(core): record stage implement of bolt ${BOLT_ID}\n\nImplemented the core.\n\n${STAGE_LIST}\n`,
    );
    const json = parseSingleJson(result.out);
    expect(json).toMatchObject({ command: "commit", ok: true, exit_code: 0 });
    expect(resultOf(result)).toMatchObject({
      intent: INTENT_ID,
      bolt: BOLT_ID,
      stage: "implement",
      branch: WORK_BRANCH,
      commit: headOf(env.workDir),
      paths: [
        { kind: "A", path: "integrations/x/src/a.ts" },
        { kind: "M", path: BOLT_PATH },
        { kind: "A", path: PLAN_PATH },
        { kind: "M", path: LOG_PATH },
      ],
    });
  });

  it("commit-stage-artifacts AC-1 the text output names the commit and every committed path", async () => {
    const env = stageEnv();
    const result = await runCommit(env, env.workDir);
    expect(result.code, result.err).toBe(0);
    expect(result.out).toContain(headOf(env.workDir));
    expect(result.out).toContain("integrations/x/src/a.ts");
    expect(result.out).toContain(PLAN_PATH);
  });

  it("commit-stage-artifacts AC-4 changes outside the stage paths stay uncommitted and are listed as a warning", async () => {
    const env = stageEnv();
    const result = await runCommit(env, env.workDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    expect(porcelain(env.workDir)).toBe(" M README.md\n?? scratch.txt");
    const { warnings } = resultOf(result);
    expect(warnings.some((text) => text.includes("README.md"))).toBe(true);
    expect(warnings.some((text) => text.includes("scratch.txt"))).toBe(true);
    expect(result.err).toContain("README.md");
    expect(result.err).toContain("scratch.txt");
  });

  it("commit-stage-artifacts AC-4 without changes outside the stage paths the warnings are empty", async () => {
    const env = stageEnv();
    gitSync(env.workDir, "checkout", "--", "README.md");
    rmSync(join(env.workDir, "scratch.txt"));
    const result = await runCommit(env, env.workDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    expect(resultOf(result).warnings).toEqual([]);
    expect(porcelain(env.workDir)).toBe("");
  });

  it("commit-stage-artifacts EC-4 a file staged outside the stage paths is not committed, stays staged and is listed in the warning", async () => {
    const env = stageEnv();
    gitSync(env.workDir, "add", "scratch.txt");
    const result = await runCommit(env, env.workDir, {}, ["--json"]);
    expect(result.code, result.err).toBe(0);
    expect(committedPaths(env.workDir)).toEqual(STAGE_PATHS);
    expect(gitSync(env.workDir, "diff", "--cached", "--name-only")).toBe(
      "scratch.txt",
    );
    expect(
      resultOf(result).warnings.some((text) => text.includes("scratch.txt")),
    ).toBe(true);
    expect(
      resultOf(result).paths.some((item) => item.path === "scratch.txt"),
    ).toBe(false);
  });

  it("commit-stage-artifacts EC-6 a construction stage includes the unit directory and not the requirements.md of the intent", async () => {
    const env = stageEnv();
    writeFiles(env.workDir, {
      [REQUIREMENTS_PATH]: `${requirementsMd({ topic_branch: TOPIC })}\nedited\n`,
      [`memory-bank/intents/${INTENT_ID}/units/core/unit-brief.md`]: "# Unit\n",
    });
    const result = await runCommit(env, env.workDir);
    expect(result.code, result.err).toBe(0);
    const paths = committedPaths(env.workDir).map(
      (line) => line.split("\t")[1],
    );
    expect(paths).toContain(
      `memory-bank/intents/${INTENT_ID}/units/core/unit-brief.md`,
    );
    expect(paths).not.toContain(REQUIREMENTS_PATH);
    expect(porcelain(env.workDir)).toContain(REQUIREMENTS_PATH);
  });

  it("commit-stage-artifacts EC-6 the stage complete renders the completion message and adds the requirements.md of the intent", async () => {
    const env = stageEnv();
    writeFiles(env.workDir, {
      [REQUIREMENTS_PATH]: `${requirementsMd({ topic_branch: TOPIC })}\nedited\n`,
    });
    const result = await runCommit(env, env.workDir, {
      "--stage": "complete",
      "--summary": "All stories pass.",
    });
    expect(result.code, result.err).toBe(0);
    const message = commitMessage(env.workDir);
    expect(message.split("\n")[0]).toBe(`docs(core): complete bolt ${BOLT_ID}`);
    expect(message).toContain("All stories pass.");
    expect(message.split("\n")).toContain(`  M ${REQUIREMENTS_PATH}`);
    expect(
      committedPaths(env.workDir).map((line) => line.split("\t")[1]),
    ).toContain(REQUIREMENTS_PATH);
  });

  it("commit-stage-artifacts EC-7 the committed message equals the rendered message byte for byte, comment lines included", async () => {
    const env = stageEnv();
    const summary = "First line\n# kept as is\nlast line  with  spaces";
    const result = await runCommit(env, env.workDir, { "--summary": summary });
    expect(result.code, result.err).toBe(0);
    expect(commitMessage(env.workDir)).toBe(
      `docs(core): record stage implement of bolt ${BOLT_ID}\n\n${summary}\n\n${STAGE_LIST}\n`,
    );
  });

  it("commit-stage-artifacts EC-6 an owned_paths entry that matches no file does not prevent the commit of the other stage paths", async () => {
    const env = stageEnv();
    rmSync(join(env.workDir, "integrations"), { recursive: true });
    const result = await runCommit(env, env.workDir);
    expect(result.code, result.err).toBe(0);
    expect(committedPaths(env.workDir)).toEqual([
      `M\t${BOLT_PATH}`,
      `A\t${PLAN_PATH}`,
      `M\t${LOG_PATH}`,
    ]);
  });

  it("commit-stage-artifacts EC-6 the owned_paths entries select the files of a glob", async () => {
    const env = stageEnv();
    writeFiles(env.workDir, {
      "integrations/x/src/deep/b.ts": "b\n",
      "integrations/x/other/c.ts": "c\n",
    });
    const result = await runCommit(env, env.workDir);
    expect(result.code, result.err).toBe(0);
    const paths = committedPaths(env.workDir).map(
      (line) => line.split("\t")[1],
    );
    expect(paths).toContain("integrations/x/src/deep/b.ts");
    expect(paths).not.toContain("integrations/x/other/c.ts");
    expect(porcelain(env.workDir)).toContain("integrations/x/other/c.ts");
  });
});

describe("commit refusals", () => {
  it("commit-stage-artifacts AC-2 a protected branch is refused with exit 3 and nothing is committed", async () => {
    const env = makeWorkEnv({ changes: false, block: "none" });
    writeFiles(env.repo, {
      [BOLT_PATH]: boltMd({ provider: "git", branch: WORK_BRANCH }),
      [PLAN_PATH]: "plan\n",
    });
    const before = snapshot(env.repo);
    const result = await runCommit(env, env.repo);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toMatch(/main/);
    expect(snapshot(env.repo)).toEqual(before);
    expect(gitSync(env.repo, "diff", "--cached", "--name-only")).toBe("");
  });

  it("commit-stage-artifacts AC-2 a branch other than the recorded one is refused with exit 3 naming both and nothing is committed", async () => {
    const env = makeWorkEnv({ changes: false, block: "none" });
    writeFiles(env.topicDir, {
      [BOLT_PATH]: boltMd({ provider: "git", branch: WORK_BRANCH }),
      [PLAN_PATH]: "plan\n",
    });
    const before = snapshot(env.topicDir);
    const result = await runCommit(env, env.topicDir);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(TOPIC);
    expect(result.err).toContain(WORK_BRANCH);
    expect(snapshot(env.topicDir)).toEqual(before);
  });

  it("commit-stage-artifacts AC-3 no changes in the stage paths exit 3 with nothing to commit even if other files changed", async () => {
    const env = makeWorkEnv({ changes: false, block: "committed" });
    writeFiles(env.workDir, { "scratch.txt": "untracked\n" });
    const before = snapshot(env.workDir);
    const result = await runCommit(env, env.workDir);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("nothing to commit");
    expect(snapshot(env.workDir)).toEqual(before);
  });

  it.each([
    {
      label: "a detached HEAD",
      pattern: /detached/i,
      arrange: (env: WorkEnv) => {
        gitSync(env.workDir, "checkout", "-q", "--detach");
        return { cwd: env.workDir, overrides: {} };
      },
    },
    {
      label: "an unknown bolt",
      pattern: /ghost-1a2b3c4d/,
      arrange: (env: WorkEnv) => ({
        cwd: env.workDir,
        overrides: { "--bolt": "ghost-1a2b3c4d" },
      }),
    },
    {
      label: "a bolt of another intent",
      pattern: /other-9f9f9f9f/,
      arrange: (env: WorkEnv) => {
        writeFileSync(
          join(env.workDir, BOLT_PATH),
          boltMd(
            { provider: "git", branch: WORK_BRANCH },
            { intent: "other-9f9f9f9f" },
          ),
        );
        return { cwd: env.workDir, overrides: {} };
      },
    },
    {
      label: "a bolt without a recorded branch",
      pattern: /branch/i,
      arrange: (env: WorkEnv) => {
        writeFileSync(join(env.workDir, BOLT_PATH), boltMd());
        return { cwd: env.workDir, overrides: {} };
      },
    },
    {
      label: "an inception stage without a recorded branch",
      pattern: /inception/i,
      arrange: (env: WorkEnv) => {
        writeFileSync(
          join(env.inceptionDir, REQUIREMENTS_PATH),
          requirementsMd({ topic_branch: TOPIC, inception_branch: null }),
        );
        return {
          cwd: env.inceptionDir,
          overrides: { "--stage": "inception", "--bolt": null },
        };
      },
    },
  ])(
    "commit-stage-artifacts EC-1 $label is refused with exit 3 naming the cause and nothing is committed",
    async ({ arrange, pattern }) => {
      const env = stageEnv();
      writeFiles(env.inceptionDir, {
        [`memory-bank/intents/${INTENT_ID}/inception-log.md`]: "# Log\n",
      });
      const { cwd, overrides } = arrange(env);
      const before = snapshot(cwd);
      const result = await runCommit(env, cwd, overrides);
      expect(result.code, result.err).toBe(3);
      expect(result.err).toMatch(pattern);
      expect(snapshot(cwd)).toEqual(before);
    },
  );

  it.each([
    {
      label: "a stage other than inception and operations without --bolt",
      overrides: { "--bolt": null },
    },
    {
      label: "a stage that is not a slug",
      overrides: { "--stage": "Bad Stage" },
    },
    { label: "an empty summary", overrides: { "--summary": "" } },
    { label: "a missing summary", overrides: { "--summary": null } },
    { label: "a missing stage", overrides: { "--stage": null } },
    { label: "a missing intent", overrides: { "--intent": null } },
    { label: "an intent that is not an id", overrides: { "--intent": "../x" } },
    { label: "a bolt that is not an id", overrides: { "--bolt": "Bad_Bolt" } },
  ])(
    "commit-stage-artifacts EC-2 $label exits 2 and nothing is committed",
    async ({ overrides }) => {
      const env = stageEnv();
      const before = snapshot(env.workDir);
      const result = await runCommit(env, env.workDir, overrides);
      expect(result.code, result.err).toBe(2);
      expect(result.err).not.toBe("");
      expect(snapshot(env.workDir)).toEqual(before);
    },
  );

  it.each([
    {
      label: "a summary that matches a forbidden pattern",
      extra: ["commit:", "  forbidden_patterns:", "    - forbidden-word"],
      summary: "contains forbidden-word inside",
      pattern: /forbidden/i,
    },
    {
      label: "a type that commit.types does not allow",
      extra: ["commit:", "  types: [feat, fix]"],
      summary: "Implemented the core.",
      pattern: /docs|types/i,
    },
  ])(
    "commit-stage-artifacts EC-3 $label exits 3 with the problems and leaves the index and the history unchanged",
    async ({ extra, summary, pattern }) => {
      const env = stageEnv({ configExtra: extra });
      const before = snapshot(env.workDir);
      const result = await runCommit(env, env.workDir, {
        "--summary": summary,
      });
      expect(result.code, result.err).toBe(3);
      expect(result.err).toMatch(pattern);
      expect(snapshot(env.workDir)).toEqual(before);
    },
  );

  it.each([
    { label: "an absolute path", entry: "/etc/hosts" },
    { label: "a parent segment", entry: "../outside/file.txt" },
    { label: "a magic prefix", entry: ":(exclude)README.md" },
    { label: "a leading dash", entry: "--all" },
    { label: "a NUL character", entry: "src/a\0b.ts" },
  ])(
    "commit-stage-artifacts EC-5 an owned_paths entry with $label exits 3 naming the entry and stages nothing",
    async ({ entry }) => {
      const env = stageEnv();
      writeFileSync(
        join(env.workDir, BOLT_PATH),
        boltMd(
          { provider: "git", branch: WORK_BRANCH },
          { ownedPaths: ["integrations/x/src/**", entry] },
        ),
      );
      const before = snapshot(env.workDir);
      const result = await runCommit(env, env.workDir);
      expect(result.code, result.err).toBe(3);
      expect(result.err).toContain(entry.split("\0")[0] ?? "");
      expect(snapshot(env.workDir)).toEqual(before);
      expect(gitSync(env.workDir, "diff", "--cached", "--name-only")).toBe("");
    },
  );
});

describe("commit of an inception or operations stage", () => {
  function operationsEnv(): { env: WorkEnv; dir: string } {
    const env = makeWorkEnv({ changes: false, block: "committed" });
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
    writeFileSync(
      join(dir, REQUIREMENTS_PATH),
      requirementsMd({
        topic_branch: TOPIC,
        base_branch: "dev",
        operations_branch: OPERATIONS_BRANCH,
        operations_worktree: dir,
        operations_provider: "git",
        provider: "git",
      }),
    );
    return { env, dir };
  }

  it("commit-stage-artifacts AC-1 the inception stage commits the intent directory with the message docs(<intent-id>): record stage inception", async () => {
    const env = makeWorkEnv({ changes: false, block: "committed" });
    writeFiles(env.inceptionDir, {
      [`memory-bank/intents/${INTENT_ID}/inception-log.md`]: "# Log\n",
      [`memory-bank/intents/${INTENT_ID}/stories/s1.md`]: "# Story\n",
      [PLAN_PATH]: "outside the intent directory\n",
      "README.md": "changed\n",
    });
    const result = await runCommit(
      env,
      env.inceptionDir,
      { "--stage": "inception", "--bolt": null, "--summary": "Stories added." },
      ["--json"],
    );
    expect(result.code, result.err).toBe(0);
    expect(commitMessage(env.inceptionDir)).toBe(
      [
        `docs(${INTENT_ID}): record stage inception`,
        "",
        "Stories added.",
        "",
        "memory-bank/intents:",
        `  A memory-bank/intents/${INTENT_ID}/inception-log.md`,
        `  A memory-bank/intents/${INTENT_ID}/stories/s1.md`,
        "",
      ].join("\n"),
    );
    expect(porcelain(env.inceptionDir)).toBe(` M README.md\n?? ${PLAN_PATH}`);
    expect(resultOf(result)).toMatchObject({
      intent: INTENT_ID,
      stage: "inception",
      branch: `${TOPIC}--inception--${INTENT_ID}`,
    });
    expect(resultOf(result).bolt).toBeUndefined();
  });

  it("commit-stage-artifacts AC-1 the operations stage commits the intent directory on the recorded operations branch", async () => {
    const { env, dir } = operationsEnv();
    writeFiles(dir, {
      [`memory-bank/intents/${INTENT_ID}/operations-log.md`]: "# Log\n",
    });
    const result = await runCommit(env, dir, {
      "--stage": "operations",
      "--bolt": null,
      "--summary": "Operations recorded.",
    });
    expect(result.code, result.err).toBe(0);
    const message = commitMessage(dir);
    expect(message.split("\n")[0]).toBe(
      `docs(${INTENT_ID}): record stage operations`,
    );
    expect(message).toContain("Operations recorded.");
    expect(message.split("\n")).toContain(
      `  A memory-bank/intents/${INTENT_ID}/operations-log.md`,
    );
    expect(porcelain(dir)).toBe("");
  });

  it("commit-stage-artifacts AC-2 the operations stage on the inception branch is refused with exit 3", async () => {
    const { env } = operationsEnv();
    writeFiles(env.inceptionDir, {
      [`memory-bank/intents/${INTENT_ID}/operations-log.md`]: "# Log\n",
    });
    const before = snapshot(env.inceptionDir);
    const result = await runCommit(env, env.inceptionDir, {
      "--stage": "operations",
      "--bolt": null,
      "--summary": "Operations recorded.",
    });
    expect(result.code, result.err).toBe(3);
    expect(result.err).toMatch(/operations/i);
    expect(snapshot(env.inceptionDir)).toEqual(before);
  });
});
