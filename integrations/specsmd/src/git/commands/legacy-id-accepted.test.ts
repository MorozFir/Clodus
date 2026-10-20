// EN: Tests of story legacy-path-removal (AC-6, EC-1): intent and bolt ids without a hash (`verification-agents`,
// EN: `model-selection`) are accepted as before once their records are migrated: `status --intent`, `bolt start` and
// EN: `intent finish` take them; a planned bolt without a `git:` block keeps no block through the migration and
// EN: receives a v2 block at `bolt start`. Temporary repositories with a bare remote.
// RU: Тесты истории legacy-path-removal (AC-6, EC-1): id интентов и болтов без хеша (`verification-agents`,
// RU: `model-selection`) принимаются как прежде после миграции их записей: `status --intent`, `bolt start` и
// RU: `intent finish` их принимают; запланированный болт без блока `git:` проходит миграцию без блока и получает блок
// RU: v2 при `bolt start`. Временные репозитории с bare-remote.
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  PLANNED_BOLT,
  STATE_V2,
  TOPIC_X,
  boltFileOf,
  boltTrailers,
  commitAll,
  gitBlockOf,
  intentRequirementsMd,
  makeTopicEnv,
  parseSingleJson,
  plannedBoltMd,
  runGitCli,
  type TopicEnv,
} from "../test-helpers.js";
import {
  boltPath,
  boltText,
  hasBlock,
  historicalMerge,
  intentText,
  makeMigrationRepo,
  migrate,
  oldWorkBranch,
  recordFiles,
  requirementsPath,
  textOf,
} from "../migrate/test-helpers.js";

afterEach(cleanupTempDirs);

const FINISHED = "verification-agents";
const FINISHED_BOLT = "verification-core";
const OPEN = "model-selection";
const OPEN_BOLT = "model-resolution-cli";

interface StatusBolt {
  readonly bolt: string;
  readonly state: string;
}

function boltsOf(out: string): StatusBolt[] {
  const result = parseSingleJson(out)["result"] as {
    intents: { bolts: StatusBolt[] }[];
  };
  return result.intents[0]?.bolts ?? [];
}

// EN: The branch model fixture plus the unhashed intent `model-selection` with a v1 block on the topic branch and its
// EN: planned unhashed bolt.
// RU: Фикстура модели веток и интент без хеша `model-selection` с блоком v1 на ветке topic и его запланированным
// RU: болтом без хеша.
function openLegacyIntent(): TopicEnv {
  const env = makeTopicEnv();
  writeFiles(env.repo, {
    [requirementsPath(OPEN)]: intentRequirementsMd(
      {
        topic_branch: TOPIC_X,
        base_branch: "dev",
        topic_worktree: env.repo,
        inception_branch: null,
        operations_branch: null,
      },
      OPEN,
    ),
    [boltFileOf(OPEN_BOLT)]: plannedBoltMd(OPEN_BOLT, { intent: OPEN }),
  });
  commitAll(env.repo, "docs(memory-bank): record the legacy intent");
  return env;
}

describe("legacy ids after the migration", () => {
  it("legacy-path-removal#AC-6 after migrate the finished intent verification-agents and its bolt verification-core are accepted by status --intent and the bolt is integrated", async () => {
    const { repo } = makeMigrationRepo();
    historicalMerge(
      repo,
      FINISHED,
      FINISHED_BOLT,
      oldWorkBranch("feature/verification", "verification-core", FINISHED),
    );
    recordFiles(repo, {
      [requirementsPath(FINISHED)]: intentText(FINISHED),
      [boltPath(FINISHED_BOLT)]: boltText(FINISHED_BOLT, FINISHED),
    });
    const migrated = await migrate(repo);
    expect(migrated.code, migrated.err).toBe(0);
    const run = await runGitCli(repo, [
      "status",
      "--intent",
      FINISHED,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(boltsOf(run.out)).toEqual([
      expect.objectContaining({ bolt: FINISHED_BOLT, state: "integrated" }),
    ]);
  });

  it("legacy-path-removal#AC-6 after migrate the open intent model-selection is accepted by status --intent and by bolt start of its planned bolt model-resolution-cli", async () => {
    const env = openLegacyIntent();
    const migrated = await migrate(env.repo);
    expect(migrated.code, migrated.err).toBe(0);
    commitAll(env.repo, "chore(memory-bank): migrate git blocks");
    expect(gitBlockOf(join(env.repo, requirementsPath(OPEN)))).toEqual({
      schema: STATE_V2,
      topic_branch: TOPIC_X,
      target_branch: "dev",
      topic_worktree: env.repo,
    });
    const status = await runGitCli(
      env.repo,
      ["status", "--intent", OPEN, "--json"],
      {},
      env.deps,
    );
    expect(status.code, status.err).toBe(0);
    const started = await runGitCli(
      env.repo,
      ["bolt", "start", OPEN_BOLT],
      {},
      env.deps,
    );
    expect(started.code, started.err).toBe(0);
    expect(gitBlockOf(join(env.repo, boltFileOf(OPEN_BOLT)))).toEqual(
      expect.objectContaining({ schema: STATE_V2, branch: TOPIC_X }),
    );
  });
});

describe("a planned bolt without a git block", () => {
  it("legacy-path-removal#EC-1 a planned bolt without a git block keeps no block through migrate and receives a v2 block at bolt start", async () => {
    const env = makeTopicEnv();
    const before = textOf(env.repo, boltFileOf(PLANNED_BOLT));
    const migrated = await migrate(env.repo);
    expect(migrated.code, migrated.err).toBe(0);
    expect(hasBlock(env.repo, boltFileOf(PLANNED_BOLT))).toBe(false);
    expect(textOf(env.repo, boltFileOf(PLANNED_BOLT))).toBe(before);
    const started = await runGitCli(
      env.repo,
      ["bolt", "start", PLANNED_BOLT, "--isolated"],
      {},
      env.deps,
    );
    expect(started.code, started.err).toBe(0);
    const worktree = gitSync(env.repo, "worktree", "list", "--porcelain")
      .split("\n\n")
      .find((block) => block.includes(`branch refs/heads/bolt/${PLANNED_BOLT}`))
      ?.split("\n")[0]
      ?.slice("worktree ".length);
    expect(worktree).toBeDefined();
    expect(gitBlockOf(join(worktree ?? "", boltFileOf(PLANNED_BOLT)))).toEqual(
      expect.objectContaining({
        schema: STATE_V2,
        branch: `bolt/${PLANNED_BOLT}`,
      }),
    );
  });
});

describe("legacy ids with a v2 block", () => {
  it("regression legacy-path-removal#AC-6 status --intent, session bolt start and intent finish accept the unhashed intent verification-agents with a v2 block", async () => {
    const env = makeTopicEnv();
    writeFiles(env.repo, {
      [requirementsPath(FINISHED)]: intentRequirementsMd(
        {
          schema: STATE_V2,
          topic_branch: TOPIC_X,
          target_branch: "dev",
          topic_worktree: env.repo,
        },
        FINISHED,
      ),
      [boltFileOf(FINISHED_BOLT)]: plannedBoltMd(FINISHED_BOLT, {
        intent: FINISHED,
      }),
    });
    commitAll(env.repo, "docs(memory-bank): record the legacy intent");
    const status = await runGitCli(
      env.repo,
      ["status", "--intent", FINISHED, "--json"],
      {},
      env.deps,
    );
    expect(status.code, status.err).toBe(0);
    const started = await runGitCli(
      env.repo,
      ["bolt", "start", FINISHED_BOLT],
      {},
      env.deps,
    );
    expect(started.code, started.err).toBe(0);
    writeFiles(env.repo, { "src/verification.ts": "export const v = 1;\n" });
    writeFiles(env.repo, {
      [boltFileOf(FINISHED_BOLT)]: textOf(
        env.repo,
        boltFileOf(FINISHED_BOLT),
      ).replace(/^status: .*$/m, "status: complete"),
    });
    gitSync(env.repo, "add", "-A");
    gitSync(
      env.repo,
      "commit",
      "-q",
      "-m",
      `docs(core): complete bolt ${FINISHED_BOLT}`,
      "-m",
      boltTrailers(FINISHED_BOLT, FINISHED),
    );
    const finish = await runGitCli(
      env.repo,
      ["intent", "finish", FINISHED, "--no-fetch", "--json"],
      {},
      env.deps,
    );
    expect(finish.code, finish.err).toBe(0);
  });
});
