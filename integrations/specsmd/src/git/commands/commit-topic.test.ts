// EN: Tests of stories remove-stage-branches (AC-3..AC-5, EC-1..EC-4) and session-bolt-on-topic (AC-3): `aidlc-git commit`
// EN: commits the inception and operations stages and the stages of a session bolt on the topic branch; the completion
// EN: commit carries the trailers `Bolt:` and `Intent:`. Temporary repositories with real git.
// RU: Тесты историй remove-stage-branches (AC-3..AC-5, EC-1..EC-4) и session-bolt-on-topic (AC-3): `aidlc-git commit`
// RU: коммитит стадии inception и operations и стадии болта сессии в ветке topic; коммит завершения содержит трейлеры
// RU: `Bolt:` и `Intent:`. Временные репозитории с настоящим git.
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  gitTestEnv,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  LOG_PATH,
  PLANNED_BOLT,
  STATE_V2,
  TOPIC_X,
  boltFileOf,
  commitMessage,
  headOf,
  makeTopicEnv,
  parseSingleJson,
  plannedBoltMd,
  porcelain,
  runGitCli,
  type CliRun,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const INTENT_DIR = `memory-bank/intents/${INTENT_ID}`;
const THIRD_BOLT = "core-third-1a2b3c4d";
const FOREIGN_BOLT = "other-work-9f9f9f9f";

function commit(
  env: TopicEnv,
  args: readonly string[],
  cwd: string = env.topicDir,
): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["commit", "--intent", INTENT_ID, ...args, "--json"],
    {},
    env.deps,
  );
}

const stageCommit = (
  env: TopicEnv,
  stage: string,
  cwd?: string,
): Promise<CliRun> =>
  commit(env, ["--stage", stage, "--summary", `Stage ${stage} recorded.`], cwd);

// EN: Paths of a commit, sorted.
// RU: Пути коммита по порядку.
function committedPaths(dir: string, revision = "HEAD"): string[] {
  return gitSync(
    dir,
    "diff-tree",
    "--no-commit-id",
    "--name-only",
    "-r",
    "--no-renames",
    revision,
  )
    .split("\n")
    .filter((line) => line !== "")
    .sort();
}

function warningsOf(run: CliRun): string[] {
  return (parseSingleJson(run.out)["result"] as { warnings: string[] })
    .warnings;
}

function snapshot(dir: string): {
  head: string;
  index: string;
  status: string;
} {
  return {
    head: headOf(dir),
    index: gitSync(dir, "ls-files", "-s"),
    status: porcelain(dir),
  };
}

// EN: The commit is one new commit on the topic branch on top of `parent`.
// RU: Коммит - один новый коммит в ветке topic поверх `parent`.
function expectOneCommitOnTopic(env: TopicEnv, parent: string): void {
  expect(gitSync(env.topicDir, "symbolic-ref", "HEAD")).toBe(
    `refs/heads/${TOPIC_X}`,
  );
  expect(gitSync(env.topicDir, "rev-parse", "HEAD^")).toBe(parent);
  expect(gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC_X}`)).toBe(
    headOf(env.topicDir),
  );
}

describe("inception and operations commits on the topic branch", () => {
  it("remove-stage-branches#AC-3 commit --stage inception on the topic branch commits exactly the intent directory and the bolt.md files of the intent's bolts", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      [`${INTENT_DIR}/inception-log.md`]: "# Inception Log\n",
      [`${INTENT_DIR}/stories/s1.md`]: "# Story 1\n",
      [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT, {
        requires: [THIRD_BOLT],
      }),
      [boltFileOf(THIRD_BOLT)]: plannedBoltMd(THIRD_BOLT),
      "README.md": "changed outside the stage paths\n",
    });
    const run = await stageCommit(env, "inception");
    expect(run.code, run.err).toBe(0);
    expectOneCommitOnTopic(env, env.tip);
    expect(committedPaths(env.topicDir)).toEqual(
      [
        `${INTENT_DIR}/inception-log.md`,
        `${INTENT_DIR}/stories/s1.md`,
        boltFileOf(PLANNED_BOLT),
        boltFileOf(THIRD_BOLT),
      ].sort(),
    );
    expect(porcelain(env.topicDir)).toBe(" M README.md");
  });

  it("remove-stage-branches#AC-4 commit --stage operations on the topic branch commits only paths under the intent directory", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      [`${INTENT_DIR}/operations-log.md`]: "# Operations Log\n",
      [LOG_PATH]: "# Construction Log\n\nentry\n",
      [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT, {
        status: "complete",
      }),
      "README.md": "changed outside the stage paths\n",
    });
    const run = await stageCommit(env, "operations");
    expect(run.code, run.err).toBe(0);
    expectOneCommitOnTopic(env, env.tip);
    const paths = committedPaths(env.topicDir);
    expect(paths).toEqual([LOG_PATH, `${INTENT_DIR}/operations-log.md`].sort());
    expect(paths.every((path) => path.startsWith(`${INTENT_DIR}/`))).toBe(true);
    expect(porcelain(env.topicDir).split("\n").sort()).toEqual(
      [" M README.md", ` M ${boltFileOf(PLANNED_BOLT)}`].sort(),
    );
  });

  it.each(["inception", "operations"])(
    "remove-stage-branches#AC-5 commit --stage %s on a branch other than the recorded topic branch exits 3 naming the topic branch and commits nothing",
    async (stage) => {
      const env = makeTopicEnv();
      gitSync(env.topicDir, "checkout", "-q", "-b", "feature/side");
      writeFiles(env.topicDir, {
        [`${INTENT_DIR}/${stage}-log.md`]: "# Log\n",
      });
      const before = snapshot(env.topicDir);
      const run = await stageCommit(env, stage);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(TOPIC_X);
      expect(snapshot(env.topicDir)).toEqual(before);
      expect(gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC_X}`)).toBe(
        env.tip,
      );
    },
  );

  it("remove-stage-branches#EC-1 an inception commit leaves the changed bolt.md of another intent's bolt unstaged and names it in a warning", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      [`${INTENT_DIR}/inception-log.md`]: "# Inception Log\n",
      [boltFileOf(FOREIGN_BOLT)]: plannedBoltMd(FOREIGN_BOLT, {
        intent: "other-9f9f9f9f",
      }),
    });
    const run = await stageCommit(env, "inception");
    expect(run.code, run.err).toBe(0);
    expectOneCommitOnTopic(env, env.tip);
    expect(committedPaths(env.topicDir)).toEqual([
      `${INTENT_DIR}/inception-log.md`,
    ]);
    expect(porcelain(env.topicDir)).toBe(`?? ${boltFileOf(FOREIGN_BOLT)}`);
    expect(gitSync(env.topicDir, "diff", "--cached", "--name-only")).toBe("");
    expect(
      warningsOf(run).some((text) => text.includes(boltFileOf(FOREIGN_BOLT))),
    ).toBe(true);
  });

  it("remove-stage-branches#EC-2 commit --stage inception without changes in the stage paths exits 3 with nothing to commit in the stage paths", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, { "README.md": "changed outside\n" });
    const before = snapshot(env.topicDir);
    const run = await stageCommit(env, "inception");
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("nothing to commit in the stage paths");
    expect(snapshot(env.topicDir)).toEqual(before);
  });

  it("remove-stage-branches#EC-3 legacy-path-removal#AC-2 an intent block that still holds inception_branch is refused with exit 3 and the instruction to convert its git block, and nothing is committed", async () => {
    const env = makeTopicEnv({
      intentBlock: {
        topic_branch: TOPIC_X,
        base_branch: "dev",
        topic_worktree: "/gone/topic",
        inception_branch: `${TOPIC_X}--inception--${INTENT_ID}`,
        inception_worktree: "/gone/inception",
        operations_branch: null,
        provider: "git",
      },
    });
    writeFiles(env.topicDir, {
      [`${INTENT_DIR}/stories/s1.md`]: "# Story 1\n",
    });
    const before = snapshot(env.topicDir);
    const run = await stageCommit(env, "inception");
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(
      `intent ${INTENT_ID} has no git block of schema aidlc-git-state/v2; convert its git block to schema aidlc-git-state/v2`,
    );
    expect(snapshot(env.topicDir)).toEqual(before);
  });

  it("remove-stage-branches#EC-4 commit --stage construction without --bolt exits 2 while an intent stage without --bolt is committed on the topic branch", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      [`${INTENT_DIR}/operations-log.md`]: "# Operations Log\n",
    });
    const before = snapshot(env.topicDir);
    const refused = await stageCommit(env, "construction");
    expect(refused.code, refused.err).toBe(2);
    expect(refused.err).toContain("construction");
    expect(snapshot(env.topicDir)).toEqual(before);
    const accepted = await stageCommit(env, "operations");
    expect(accepted.code, accepted.err).toBe(0);
    expectOneCommitOnTopic(env, env.tip);
  });
});

// EN: Trailers of a commit message as `git interpret-trailers --parse` prints them.
// RU: Трейлеры сообщения коммита в том виде, как их печатает `git interpret-trailers --parse`.
function parsedTrailers(message: string): string[] {
  const result = spawnSync("git", ["interpret-trailers", "--parse"], {
    input: message,
    encoding: "utf8",
    env: gitTestEnv(),
  });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout.split("\n").filter((line) => line !== "");
}

describe("commits of a session bolt on the topic branch", () => {
  it("session-bolt-on-topic#AC-3 the stages of a session bolt are committed on the topic branch and the complete commit ends with the trailers Bolt and Intent", async () => {
    const env = makeTopicEnv();
    const session = {
      schema: STATE_V2,
      provider: null,
      branch: TOPIC_X,
      worktree: env.topicDir,
      base_commit: env.tip,
    };
    writeFiles(env.topicDir, {
      [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT, {
        status: "in-progress",
        git: session,
      }),
      "src/a.ts": "export const a = 1;\n",
      [LOG_PATH]: "# Construction Log\n\nimplement\n",
    });
    const implement = await commit(env, [
      "--bolt",
      PLANNED_BOLT,
      "--stage",
      "implement",
      "--summary",
      "Implemented the core.",
    ]);
    expect(implement.code, implement.err).toBe(0);
    expectOneCommitOnTopic(env, env.tip);
    const afterImplement = headOf(env.topicDir);
    expect(committedPaths(env.topicDir)).toContain("src/a.ts");

    writeFiles(env.topicDir, {
      [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT, {
        status: "complete",
        git: session,
      }),
    });
    const complete = await commit(env, [
      "--bolt",
      PLANNED_BOLT,
      "--stage",
      "complete",
      "--summary",
      "All stories pass.",
    ]);
    expect(complete.code, complete.err).toBe(0);
    expectOneCommitOnTopic(env, afterImplement);
    const message = commitMessage(env.topicDir);
    const lines = message.trimEnd().split("\n");
    expect(lines.slice(-2)).toEqual([
      `Bolt: ${PLANNED_BOLT}`,
      `Intent: ${INTENT_ID}`,
    ]);
    expect(parsedTrailers(message)).toEqual(
      expect.arrayContaining([`Bolt: ${PLANNED_BOLT}`, `Intent: ${INTENT_ID}`]),
    );
  });
});
