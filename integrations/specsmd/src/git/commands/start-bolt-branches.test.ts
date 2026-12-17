// EN: Tests of story short-bolt-branches (AC-1, AC-2, AC-4, AC-7, AC-8, EC-1..EC-4): an isolated bolt gets the branch
// EN: `bolt/<bolt-id>` from the topic tip and a worktree of the configured provider, `id check` reports that branch, and
// EN: `aidlc-gate init` takes the recorded base. Temporary repositories; Orca is `FakeOrca`.
// RU: Тесты истории short-bolt-branches (AC-1, AC-2, AC-4, AC-7, AC-8, EC-1..EC-4): изолированный болт получает ветку
// RU: `bolt/<bolt-id>` от вершины topic и worktree настроенного провайдера, `id check` сообщает об этой ветке, а
// RU: `aidlc-gate init` берет записанную базу. Временные репозитории; Orca - `FakeOrca`.
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  OTHER_BOLT,
  PLANNED_BOLT,
  STATE_V2,
  TOPIC_X,
  boltFileOf,
  gitBlockOf,
  hasBranch,
  headsAndWorktrees,
  makeRepoWithRemote,
  makeTopicEnv,
  parseSingleJson,
  plannedBoltMd,
  porcelain,
  runGateCli,
  runGitCli,
  worktreeOf,
  type CliRun,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const boltBranch = (id: string): string => `bolt/${id}`;

function boltStart(
  env: TopicEnv,
  args: readonly string[] = [],
  id: string = PLANNED_BOLT,
): Promise<CliRun> {
  return runGitCli(env.topicDir, ["bolt", "start", id, ...args], {}, env.deps);
}

// EN: The isolated start of `id` with the git provider: branch at the topic tip, worktree `<root>/bolt-<id>`, the v2 block
// EN: in that worktree without `integrated_commit`, the topic branch and its work tree untouched.
// RU: Изолированный запуск `id` с провайдером git: ветка на вершине topic, worktree `<root>/bolt-<id>`, блок v2 в этом
// RU: worktree без `integrated_commit`, ветка topic и ее рабочее дерево не тронуты.
function expectIsolatedGit(
  env: TopicEnv,
  run: CliRun,
  id = PLANNED_BOLT,
): void {
  expect(run.code, run.err).toBe(0);
  const branch = boltBranch(id);
  const path = join(env.root, `bolt-${id}`);
  expect(gitSync(env.repo, "rev-parse", `refs/heads/${branch}`)).toBe(env.tip);
  expect(worktreeOf(env.repo, branch)).toBe(path);
  expect(gitBlockOf(join(path, boltFileOf(id)))).toEqual({
    schema: STATE_V2,
    provider: "git",
    branch,
    worktree: path,
    base_commit: env.tip,
  });
  expect(gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC_X}`)).toBe(env.tip);
  expect(porcelain(env.topicDir)).toBe("");
}

describe("bolt start --isolated", () => {
  it("short-bolt-branches#AC-1 creates bolt/<bolt-id> at the topic tip with a git provider worktree and records the v2 block without integrated_commit", async () => {
    const env = makeTopicEnv();
    const run = await boltStart(env, ["--isolated"]);
    expectIsolatedGit(env, run);
  });

  it("short-bolt-branches#AC-1 with the Orca provider the worktree of bolt/<bolt-id> is created through Orca", async () => {
    const env = makeTopicEnv({ provider: "orca" });
    const run = await boltStart(env, ["--isolated"]);
    expect(run.code, run.err).toBe(0);
    const branch = boltBranch(PLANNED_BOLT);
    expect(env.orca.createCalls).toHaveLength(1);
    expect(env.orca.createCalls[0]).toMatchObject({ name: branch });
    const path = env.orca.created[0]?.path ?? "";
    expect(worktreeOf(env.repo, branch)).toBe(path);
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${branch}`)).toBe(
      env.tip,
    );
    expect(gitBlockOf(join(path, boltFileOf(PLANNED_BOLT)))).toEqual({
      schema: STATE_V2,
      provider: "orca",
      branch,
      worktree: path,
      base_commit: env.tip,
    });
  });

  it("short-bolt-branches#AC-2 with bolt_branches always a bolt start without --isolated gives the isolated result", async () => {
    const env = makeTopicEnv({ configExtra: ["bolt_branches: always"] });
    const run = await boltStart(env);
    expectIsolatedGit(env, run);
  });

  it("short-bolt-branches#AC-4 a second start of a bolt whose branch exists exits 3 already started naming the branch and the worktree and creates nothing", async () => {
    const env = makeTopicEnv();
    const first = await boltStart(env, ["--isolated"]);
    expect(first.code, first.err).toBe(0);
    const before = headsAndWorktrees(env.repo);
    const entries = readdirSync(env.root).sort();
    const second = await boltStart(env, ["--isolated"]);
    expect(second.code, second.err).toBe(3);
    expect(second.err).toMatch(/already started/i);
    expect(second.err).toContain(boltBranch(PLANNED_BOLT));
    expect(second.err).toContain(join(env.root, `bolt-${PLANNED_BOLT}`));
    expect(headsAndWorktrees(env.repo)).toEqual(before);
    expect(readdirSync(env.root).sort()).toEqual(entries);
  });

  it("short-bolt-branches#EC-1 a bolt/<bolt-id> longer than name_max_length exits 3 naming the bolt id and creates nothing", async () => {
    const env = makeTopicEnv({ configExtra: ["name_max_length: 20"] });
    const before = headsAndWorktrees(env.repo);
    const run = await boltStart(env, ["--isolated"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(PLANNED_BOLT);
    expect(headsAndWorktrees(env.repo)).toEqual(before);
    expect(readdirSync(env.root)).toEqual([]);
  });

  it("short-bolt-branches#EC-2 an existing worktree path of the git provider exits 3 and the branch is not created", async () => {
    const env = makeTopicEnv();
    const path = join(env.root, `bolt-${PLANNED_BOLT}`);
    mkdirSync(path);
    const before = headsAndWorktrees(env.repo);
    const run = await boltStart(env, ["--isolated"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(path);
    expect(hasBranch(env.repo, boltBranch(PLANNED_BOLT))).toBe(false);
    expect(headsAndWorktrees(env.repo)).toEqual(before);
    expect(readdirSync(path)).toEqual([]);
  });

  it("short-bolt-branches#EC-3 a legacy bolt id without a hash is accepted and gets bolt/<legacy-id>", async () => {
    const env = makeTopicEnv({
      files: { [boltFileOf("legacy-work")]: plannedBoltMd("legacy-work") },
    });
    const run = await boltStart(env, ["--isolated"], "legacy-work");
    expectIsolatedGit(env, run, "legacy-work");
  });

  it("short-bolt-branches#EC-4 --isolated with bolt_branches always gives the same result without a warning", async () => {
    const env = makeTopicEnv({ configExtra: ["bolt_branches: always"] });
    const run = await boltStart(env, ["--isolated"]);
    expectIsolatedGit(env, run);
    expect(run.err).not.toMatch(/^warn/m);
  });
});

describe("id check and gate init of an isolated bolt", () => {
  it("short-bolt-branches#AC-7 id check reports a bolt taken by its branch bolt/<bolt-id> built from the id and leaves other ids free", async () => {
    const { repo } = makeRepoWithRemote();
    gitSync(repo, "branch", boltBranch(PLANNED_BOLT), "main");
    const check = (id: string): Promise<CliRun> =>
      runGitCli(repo, [
        "id",
        "check",
        "--kind",
        "bolt",
        "--id",
        id,
        "--intent",
        INTENT_ID,
        "--no-fetch",
        "--json",
      ]);
    const taken = await check(PLANNED_BOLT);
    expect(taken.code, taken.err).toBe(4);
    const result = parseSingleJson(taken.out)["result"] as {
      status: string;
      locations: string[];
    };
    expect(result.status).toBe("taken");
    expect(
      result.locations.some((location) =>
        location.includes(boltBranch(PLANNED_BOLT)),
      ),
    ).toBe(true);
    const free = await check(OTHER_BOLT);
    expect(free.code, free.err).toBe(0);
  });

  it("short-bolt-branches#AC-8 aidlc-gate init in the isolated worktree succeeds with the recorded base_commit as the loop base", async () => {
    const env = makeTopicEnv({ gate: true });
    const run = await boltStart(env, ["--isolated"]);
    expect(run.code, run.err).toBe(0);
    const path = join(env.root, `bolt-${PLANNED_BOLT}`);
    const recorded = gitBlockOf(join(path, boltFileOf(PLANNED_BOLT)))[
      "base_commit"
    ];
    expect(recorded).toBe(env.tip);
    const init = await runGateCli(path, ["init", "--bolt", PLANNED_BOLT]);
    expect(init.code, init.err).toBe(0);
    const state = JSON.parse(
      readFileSync(
        join(path, `memory-bank/bolts/${PLANNED_BOLT}/verification/state.json`),
        "utf8",
      ),
    ) as { base_commit: string };
    expect(state.base_commit).toBe(recorded);
  });
});
