// EN: Tests of story integration-state-from-git (AC-1, AC-2, AC-3 for `bolt start`) and of decision 7 of checkpoint 3:
// EN: the dependency check of `aidlc-git bolt start` derives the integration of a required bolt from the history of the
// EN: topic branch (an exact `Bolt` trailer or the historical subject) and ignores a leftover `integrated_commit`.
// RU: Тесты истории integration-state-from-git (AC-1, AC-2, AC-3 для `bolt start`) и решения 7 контрольной точки 3:
// RU: проверка зависимостей `aidlc-git bolt start` выводит интеграцию требуемого болта из истории ветки topic (точный
// RU: трейлер `Bolt` или исторический заголовок) и игнорирует оставшийся `integrated_commit`.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  OTHER_BOLT,
  PLANNED_BOLT,
  boltFileOf,
  boltTrailers,
  commitAll,
  hasBranch,
  headsAndWorktrees,
  makeTopicEnv,
  plannedBoltMd,
  runGitCli,
  type CliRun,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

// EN: The fixture in which the planned bolt requires the other bolt of the intent.
// RU: Фикстура, в которой запланированный болт требует другой болт интента.
function dependentEnv(): TopicEnv {
  return makeTopicEnv({
    files: {
      [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT, {
        requires: [OTHER_BOLT],
      }),
    },
  });
}

function startIsolated(env: TopicEnv): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["bolt", "start", PLANNED_BOLT, "--isolated"],
    {},
    env.deps,
  );
}

// EN: A `--no-ff` merge of a side branch with one file into the topic branch, with the given message paragraphs.
// RU: Слияние `--no-ff` боковой ветки с одним файлом в ветку topic с заданными абзацами сообщения.
function mergeSide(env: TopicEnv, ...paragraphs: string[]): string {
  gitSync(env.topicDir, "checkout", "-q", "-b", "side");
  writeFiles(env.topicDir, { "src/side.ts": "export const side = 1;\n" });
  commitAll(env.topicDir, "feat(core): side work");
  gitSync(env.topicDir, "checkout", "-q", "feature/x");
  gitSync(
    env.topicDir,
    "merge",
    "-q",
    "--no-ff",
    ...paragraphs.flatMap((paragraph) => ["-m", paragraph]),
    "side",
  );
  return gitSync(env.topicDir, "rev-parse", "HEAD");
}

function commitOnTopic(env: TopicEnv, ...paragraphs: string[]): void {
  writeFiles(env.topicDir, { "src/done.ts": "export const done = 1;\n" });
  gitSync(env.topicDir, "add", "-A");
  gitSync(
    env.topicDir,
    "commit",
    "-q",
    ...paragraphs.flatMap((paragraph) => ["-m", paragraph]),
  );
}

describe("bolt start dependency check from git", () => {
  it.each([
    {
      label: "the integration merge with the trailer Bolt of the required bolt",
      arrange: (env: TopicEnv) => {
        mergeSide(
          env,
          `merge(${INTENT_ID}): integrate bolt ${OTHER_BOLT}`,
          boltTrailers(OTHER_BOLT),
        );
      },
    },
    {
      label:
        "a merge with another subject and the trailer Bolt of the required bolt",
      arrange: (env: TopicEnv) => {
        mergeSide(env, "chore(core): merge side", boltTrailers(OTHER_BOLT));
      },
    },
    {
      label:
        "the completion commit of a session bolt with the trailers (decision 7)",
      arrange: (env: TopicEnv) => {
        commitOnTopic(
          env,
          `docs(core): complete bolt ${OTHER_BOLT}`,
          boltTrailers(OTHER_BOLT),
        );
      },
    },
  ])(
    "integration-state-from-git#AC-1 a required bolt integrated by $label reachable from the topic passes the dependency check",
    async ({ arrange }) => {
      const env = dependentEnv();
      arrange(env);
      const run = await startIsolated(env);
      expect(run.code, run.err).toBe(0);
      expect(hasBranch(env.repo, `bolt/${PLANNED_BOLT}`)).toBe(true);
    },
  );

  it("integration-state-from-git#AC-4 a required bolt merged with the historical subject of its intent and no trailer passes the dependency check", async () => {
    const env = dependentEnv();
    mergeSide(env, `merge(${INTENT_ID}): integrate bolt ${OTHER_BOLT}`);
    const run = await startIsolated(env);
    expect(run.code, run.err).toBe(0);
    expect(hasBranch(env.repo, `bolt/${PLANNED_BOLT}`)).toBe(true);
  });

  it("integration-state-from-git#AC-2 a leftover integrated_commit of the required bolt at the topic tip that the topic contains is ignored without a trailer commit: exit 3 naming the bolt", async () => {
    const env = dependentEnv();
    writeFiles(env.topicDir, {
      [boltFileOf(OTHER_BOLT)]: plannedBoltMd(OTHER_BOLT, {
        status: "complete",
        git: {
          schema: "aidlc-git-state/v2",
          provider: "git",
          branch: `bolt/${OTHER_BOLT}`,
          worktree: "/gone/other",
          base_commit: env.tip,
          integrated_commit: env.tip,
        },
      }),
    });
    commitAll(env.topicDir, "docs(core): record the other bolt");
    const before = headsAndWorktrees(env.repo);
    const run = await startIsolated(env);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(OTHER_BOLT);
    expect(headsAndWorktrees(env.repo)).toEqual(before);
  });

  it.each([
    { label: "no commit names it", arrange: () => undefined },
    {
      label: "only a trailer with a suffix names it",
      arrange: (env: TopicEnv) => {
        commitOnTopic(env, "feat(core): x", `Bolt: ${OTHER_BOLT}-x`);
      },
    },
    {
      label: "the trailer is on a commit the topic does not contain",
      arrange: (env: TopicEnv) => {
        gitSync(
          env.repo,
          "commit-tree",
          "-p",
          env.tip,
          "-m",
          `docs(core): complete bolt ${OTHER_BOLT}\n\n${boltTrailers(OTHER_BOLT)}`,
          `${env.tip}^{tree}`,
        );
      },
    },
  ])(
    "regression integration-state-from-git#AC-1 a required bolt for which $label exits 3 naming it as not integrated into the topic branch",
    async ({ arrange }) => {
      const env = dependentEnv();
      arrange(env);
      const before = headsAndWorktrees(env.repo);
      const run = await startIsolated(env);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(OTHER_BOLT);
      expect(run.err).toMatch(/not integrated/);
      expect(headsAndWorktrees(env.repo)).toEqual(before);
    },
  );
});
