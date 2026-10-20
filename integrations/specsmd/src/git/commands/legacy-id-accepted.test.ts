// EN: Tests of story legacy-path-removal (AC-6, EC-1): intent and bolt ids without a hash (`verification-agents`,
// EN: `model-selection`) are accepted as before once their records hold blocks of schema `aidlc-git-state/v2`, in the
// EN: shapes that the conversion of this repository produces (`topic_branch: null`, bolt blocks of nulls, historical
// EN: `integrate bolt` merges without trailers): `status` and `status --intent` take them and report their complete
// EN: bolts as integrated. A planned bolt without a `git:` block is accepted by `bolt start` and receives a v2 block.
// EN: Temporary repositories with a bare remote.
// RU: Тесты истории legacy-path-removal (AC-6, EC-1): id интентов и болтов без хеша (`verification-agents`,
// RU: `model-selection`) принимаются как прежде, когда их записи содержат блоки схемы `aidlc-git-state/v2` в формах,
// RU: которые дает преобразование этого репозитория (`topic_branch: null`, блоки болтов из null, исторические слияния
// RU: `integrate bolt` без трейлеров): `status` и `status --intent` их принимают и сообщают их завершенные болты как
// RU: интегрированные. Запланированный болт без блока `git:` принимается `bolt start` и получает блок v2.
// RU: Временные репозитории с bare-remote.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  CONVERTED_BOLT_BLOCK,
  PLANNED_BOLT,
  STATE_V2,
  TOPIC_X,
  boltFileOf,
  boltTrailers,
  commitAll,
  convertedIntentBlock,
  gitBlockOf,
  historicalMerge,
  historyBoltMd,
  historyIntentMd,
  intentFileOf,
  intentRequirementsMd,
  makeHistoryRepo,
  makeTopicEnv,
  oldWorkBranchName,
  parseSingleJson,
  plannedBoltMd,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const FINISHED = "verification-agents";
const FINISHED_BOLT = "verification-core";
const OPEN = "model-selection";
const OPEN_BOLTS = ["model-config-catalog", "model-resolution-cli"] as const;

interface StatusBolt {
  readonly bolt: string;
  readonly state: string;
  readonly branch: string | null;
  readonly merge_commit: string | null;
}

interface StatusIntent {
  readonly intent: string;
  readonly bolts: StatusBolt[];
}

function intentsOf(out: string): StatusIntent[] {
  return (parseSingleJson(out)["result"] as { intents: StatusIntent[] })
    .intents;
}

const textOf = (dir: string, path: string): string =>
  readFileSync(join(dir, path), "utf8");

describe("legacy ids with converted records", () => {
  it("legacy-path-removal#AC-6 the finished intent verification-agents with a converted block is accepted by status --intent and its bolt verification-core is integrated by its historical merge", async () => {
    const { repo } = makeHistoryRepo();
    const branch = oldWorkBranchName(
      "feature/verification",
      FINISHED_BOLT,
      FINISHED,
    );
    const merge = historicalMerge(repo, FINISHED, FINISHED_BOLT, branch);
    writeFiles(repo, {
      [intentFileOf(FINISHED)]: historyIntentMd(FINISHED, {
        git: convertedIntentBlock("main"),
      }),
      [boltFileOf(FINISHED_BOLT)]: historyBoltMd(FINISHED_BOLT, FINISHED, {
        workBranch: branch,
        git: { ...CONVERTED_BOLT_BLOCK },
      }),
    });
    commitAll(repo, "docs(memory-bank): record the legacy intent");
    const run = await runGitCli(repo, [
      "status",
      "--intent",
      FINISHED,
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    const intents = intentsOf(run.out);
    expect(intents.map((intent) => intent.intent)).toEqual([FINISHED]);
    expect(intents[0]?.bolts).toEqual([
      expect.objectContaining({
        bolt: FINISHED_BOLT,
        state: "integrated",
        merge_commit: merge,
      }),
    ]);
  });

  it("legacy-path-removal#AC-6 the intent model-selection in status units-defined with a converted block is accepted by status and status --intent, and its complete bolts are integrated by their historical merges", async () => {
    const { repo } = makeHistoryRepo({ target: "dev" });
    const merges: Record<string, string> = {};
    const files: Record<string, string> = {
      [intentFileOf(OPEN)]: historyIntentMd(OPEN, {
        status: "units-defined",
        git: convertedIntentBlock("dev"),
      }),
    };
    for (const bolt of OPEN_BOLTS) {
      const branch = oldWorkBranchName("feature/model-selection", bolt, OPEN);
      merges[bolt] = historicalMerge(repo, OPEN, bolt, branch);
      files[boltFileOf(bolt)] = historyBoltMd(bolt, OPEN, {
        workBranch: branch,
        git: { ...CONVERTED_BOLT_BLOCK },
      });
    }
    writeFiles(repo, files);
    commitAll(repo, "docs(memory-bank): record the legacy intent");
    for (const argv of [
      ["status", "--json"],
      ["status", "--intent", OPEN, "--json"],
    ]) {
      const run = await runGitCli(repo, argv);
      expect(run.code, `${argv.join(" ")}: ${run.err}`).toBe(0);
      const intent = intentsOf(run.out).find((item) => item.intent === OPEN);
      expect(intent, argv.join(" ")).toBeDefined();
      expect(
        [...(intent?.bolts ?? [])].sort((a, b) => a.bolt.localeCompare(b.bolt)),
        argv.join(" "),
      ).toEqual(
        OPEN_BOLTS.map(
          (bolt): unknown =>
            expect.objectContaining({
              bolt,
              branch: null,
              state: "integrated",
              merge_commit: merges[bolt],
            }) as unknown,
        ),
      );
    }
  });
});

describe("a planned bolt without a git block", () => {
  it("regression legacy-path-removal#EC-1 a planned bolt without a git block is accepted by bolt start and receives a v2 block", async () => {
    const env = makeTopicEnv();
    expect(textOf(env.repo, boltFileOf(PLANNED_BOLT))).not.toMatch(/^git:/m);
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
      [intentFileOf(FINISHED)]: intentRequirementsMd(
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
