// EN: Tests of story session-bolt-on-topic (AC-1, AC-2, AC-4..AC-6, EC-1..EC-4): with `bolt_branches: when-isolated` a
// EN: bolt started without `--isolated` runs on the topic branch with no branch, no worktree and a stable `base_commit`
// EN: that `aidlc-gate init` takes. Temporary repositories with real git.
// RU: Тесты истории session-bolt-on-topic (AC-1, AC-2, AC-4..AC-6, EC-1..EC-4): при `bolt_branches: when-isolated` болт,
// RU: запущенный без `--isolated`, работает в ветке topic без ветки, без worktree и со стабильным `base_commit`, который
// RU: берет `aidlc-gate init`. Временные репозитории с настоящим git.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import { changedProductionLines } from "../../gate/tests/changed-lines.js";
import {
  OTHER_BOLT,
  PLANNED_BOLT,
  STATE_V2,
  TOPIC_X,
  boltFileOf,
  commitAll,
  gitBlockOf,
  hasBranch,
  headOf,
  headsAndWorktrees,
  makeTopicEnv,
  plannedBoltMd,
  porcelain,
  runGateCli,
  runGitCli,
  workTreeFiles,
  type CliRun,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const BLOCKED_BOLT = "core-blocked-1a2b3c4d";

function boltStart(
  env: TopicEnv,
  id: string = PLANNED_BOLT,
  args: readonly string[] = [],
  cwd: string = env.topicDir,
): Promise<CliRun> {
  return runGitCli(cwd, ["bolt", "start", id, ...args], {}, env.deps);
}

const blockIn = (
  dir: string,
  id: string = PLANNED_BOLT,
): Record<string, unknown> => gitBlockOf(join(dir, boltFileOf(id)));

// EN: The git block of a session bolt of the fixture started at `base`.
// RU: Блок git болта сессии фикстуры, начатого от `base`.
function sessionBlock(
  env: TopicEnv,
  base: string = env.tip,
): Record<string, string | null> {
  return {
    schema: STATE_V2,
    provider: null,
    branch: TOPIC_X,
    worktree: env.topicDir,
    base_commit: base,
  };
}

describe("bolt start of a session bolt", () => {
  it("session-bolt-on-topic#AC-1 without --isolated the bolt runs on the topic branch: refs and worktrees unchanged and the v2 block of a session bolt in the topic work tree", async () => {
    const env = makeTopicEnv();
    const before = headsAndWorktrees(env.repo);
    const run = await boltStart(env);
    expect(run.code, run.err).toBe(0);
    expect(headsAndWorktrees(env.repo)).toEqual(before);
    expect(headOf(env.topicDir)).toBe(env.tip);
    expect(blockIn(env.topicDir)).toEqual(sessionBlock(env));
  });

  it("session-bolt-on-topic#AC-2 aidlc-gate init in the topic worktree takes the recorded base_commit and the changed lines of later topic commits are those of base_commit..HEAD", async () => {
    const env = makeTopicEnv({
      gate: true,
      files: { "src/old.ts": "export const old = 1;\n" },
    });
    const run = await boltStart(env);
    expect(run.code, run.err).toBe(0);
    const recorded = blockIn(env.topicDir)["base_commit"];
    expect(recorded).toBe(env.tip);
    const init = await runGateCli(env.topicDir, [
      "init",
      "--bolt",
      PLANNED_BOLT,
    ]);
    expect(init.code, init.err).toBe(0);
    const state = JSON.parse(
      readFileSync(
        join(
          env.topicDir,
          `memory-bank/bolts/${PLANNED_BOLT}/verification/state.json`,
        ),
        "utf8",
      ),
    ) as { base_commit: string };
    expect(state.base_commit).toBe(recorded);
    writeFiles(env.topicDir, {
      "src/new.ts": "export const one = 1;\nexport const two = 2;\n",
    });
    gitSync(env.topicDir, "add", "src/new.ts");
    gitSync(env.topicDir, "commit", "-q", "-m", "feat(core): add new");
    const changed = await changedProductionLines(
      env.topicDir,
      state.base_commit,
      ["src/**/*.ts"],
    );
    expect([...changed.entries()]).toEqual([["src/new.ts", [1, 2]]]);
    expect(
      gitSync(
        env.topicDir,
        "diff",
        "--name-only",
        `${state.base_commit}..HEAD`,
      ),
    ).toBe("src/new.ts");
  });

  it("session-bolt-on-topic#AC-4 a work tree on a branch other than the topic branch exits 3 naming --isolated and the topic worktree and writes nothing", async () => {
    const env = makeTopicEnv();
    const side = join(env.root, "side");
    gitSync(
      env.repo,
      "worktree",
      "add",
      "-q",
      "-b",
      "feature/side",
      side,
      TOPIC_X,
    );
    const before = headsAndWorktrees(env.repo);
    const sideFiles = workTreeFiles(side);
    const topicFiles = workTreeFiles(env.topicDir);
    const run = await boltStart(env, PLANNED_BOLT, [], side);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("--isolated");
    expect(run.err).toContain(env.topicDir);
    expect(headsAndWorktrees(env.repo)).toEqual(before);
    expect(workTreeFiles(side)).toEqual(sideFiles);
    expect(workTreeFiles(env.topicDir)).toEqual(topicFiles);
  });

  it.each([
    { label: "committed on the topic branch", commit: true },
    { label: "uncommitted in the topic work tree", commit: false },
  ])(
    "session-bolt-on-topic#AC-5 an active session bolt of the intent $label refuses another session bolt with exit 3 naming it and suggesting --isolated",
    async ({ commit }) => {
      const env = makeTopicEnv();
      writeFiles(env.topicDir, {
        [boltFileOf(OTHER_BOLT)]: plannedBoltMd(OTHER_BOLT, {
          status: "in-progress",
          git: sessionBlock(env),
        }),
      });
      if (commit) {
        commitAll(env.topicDir, "docs(core): start the other bolt");
      }
      const before = headsAndWorktrees(env.repo);
      const files = workTreeFiles(env.topicDir);
      const run = await boltStart(env);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(OTHER_BOLT);
      expect(run.err).toContain("--isolated");
      expect(headsAndWorktrees(env.repo)).toEqual(before);
      expect(workTreeFiles(env.topicDir)).toEqual(files);
    },
  );

  it("session-bolt-on-topic#AC-6 a second start of a started session bolt exits 3 already started and the block is unchanged", async () => {
    const env = makeTopicEnv();
    const first = await boltStart(env);
    expect(first.code, first.err).toBe(0);
    expect(blockIn(env.topicDir)).toEqual(sessionBlock(env));
    const bytes = readFileSync(join(env.topicDir, boltFileOf(PLANNED_BOLT)));
    const before = headsAndWorktrees(env.repo);
    const second = await boltStart(env);
    expect(second.code, second.err).toBe(3);
    expect(second.err).toMatch(/already started/i);
    expect(
      readFileSync(join(env.topicDir, boltFileOf(PLANNED_BOLT))).equals(bytes),
    ).toBe(true);
    expect(headsAndWorktrees(env.repo)).toEqual(before);
  });

  it("session-bolt-on-topic#EC-1 uncommitted changes of the topic work tree are allowed and base_commit is the committed HEAD", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      "README.md": "changed\n",
      "scratch.txt": "draft\n",
    });
    const run = await boltStart(env);
    expect(run.code, run.err).toBe(0);
    expect(blockIn(env.topicDir)).toEqual(sessionBlock(env, env.tip));
    expect(headOf(env.topicDir)).toBe(env.tip);
    expect(readFileSync(join(env.topicDir, "README.md"), "utf8")).toBe(
      "changed\n",
    );
    expect(readFileSync(join(env.topicDir, "scratch.txt"), "utf8")).toBe(
      "draft\n",
    );
  });

  it("session-bolt-on-topic#EC-2 an isolated bolt of the same intent can start while a session bolt runs", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      [boltFileOf(OTHER_BOLT)]: plannedBoltMd(OTHER_BOLT, {
        status: "in-progress",
        git: sessionBlock(env),
      }),
    });
    const tip = commitAll(env.topicDir, "docs(core): start the other bolt");
    const run = await boltStart(env, PLANNED_BOLT, ["--isolated"]);
    expect(run.code, run.err).toBe(0);
    expect(
      gitSync(env.repo, "rev-parse", `refs/heads/bolt/${PLANNED_BOLT}`),
    ).toBe(tip);
    expect(blockIn(env.topicDir, OTHER_BOLT)).toEqual(sessionBlock(env));
  });

  it("session-bolt-on-topic#EC-3 a session bolt whose requires_bolts are not integrated exits 3 like an isolated bolt and writes nothing", async () => {
    const env = makeTopicEnv({
      files: {
        [boltFileOf(BLOCKED_BOLT)]: plannedBoltMd(BLOCKED_BOLT, {
          requires: [OTHER_BOLT],
        }),
      },
    });
    const before = headsAndWorktrees(env.repo);
    const files = workTreeFiles(env.topicDir);
    const session = await boltStart(env, BLOCKED_BOLT);
    expect(session.code, session.err).toBe(3);
    expect(session.err).toContain(OTHER_BOLT);
    expect(headsAndWorktrees(env.repo)).toEqual(before);
    expect(workTreeFiles(env.topicDir)).toEqual(files);
    const isolated = await boltStart(env, BLOCKED_BOLT, ["--isolated"]);
    expect(isolated.code, isolated.err).toBe(3);
    expect(isolated.err).toContain(OTHER_BOLT);
    expect(headsAndWorktrees(env.repo)).toEqual(before);
    expect(workTreeFiles(env.topicDir)).toEqual(files);
  });

  it("session-bolt-on-topic#EC-4 bolt_branches always without --isolated takes the isolated path and never writes a session block", async () => {
    const env = makeTopicEnv({ configExtra: ["bolt_branches: always"] });
    const run = await boltStart(env);
    expect(run.code, run.err).toBe(0);
    expect(hasBranch(env.repo, `bolt/${PLANNED_BOLT}`)).toBe(true);
    expect(porcelain(env.topicDir)).toBe("");
    expect(blockIn(env.topicDir)).toEqual({});
  });
});
