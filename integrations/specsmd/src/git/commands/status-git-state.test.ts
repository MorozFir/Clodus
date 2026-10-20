// EN: Tests of story integration-state-from-git (AC-2, AC-5, EC-5 for `status`) and of decision 7 of checkpoint 3:
// EN: `aidlc-git status` derives the state of every bolt from the history of the topic branch, reports the commit found
// EN: as `merge_commit`, ignores a leftover `integrated_commit` and reports `unknown` when the history walk fails.
// RU: Тесты истории integration-state-from-git (AC-2, AC-5, EC-5 для `status`) и решения 7 контрольной точки 3:
// RU: `aidlc-git status` выводит состояние каждого болта из истории ветки topic, сообщает найденный коммит как
// RU: `merge_commit`, игнорирует оставшийся `integrated_commit` и сообщает `unknown`, если обход истории не удался.
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  STATE_V2,
  TOPIC_X,
  boltFileOf,
  commitAll,
  commitSessionBolt,
  completeIsolatedBolt,
  dropCommitObject,
  makeTopicEnv,
  parseSingleJson,
  plannedBoltMd,
  runGitCli,
  trailerMerge,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const MERGED = "core-merged-1a2b3c4d";
const OPEN = "core-open-1a2b3c4d";
const AFTER = "core-after-1a2b3c4d";
const SESSION = "core-session-1a2b3c4d";
const GONE = "core-gone-1a2b3c4d";
const LEFTOVER = "core-leftover-1a2b3c4d";

interface BoltJson {
  readonly bolt: string;
  readonly state: string;
  readonly branch: string | null;
  readonly merge_commit?: string | null;
}

interface StatusRun {
  readonly code: number;
  readonly err: string;
  readonly json: Record<string, unknown>;
  readonly bolts: BoltJson[];
  readonly warnings: string[];
}

async function status(env: TopicEnv): Promise<StatusRun> {
  const run = await runGitCli(
    env.topicDir,
    ["status", "--intent", INTENT_ID, "--json"],
    {},
    env.deps,
  );
  const json = parseSingleJson(run.out);
  const result = (json["result"] ?? {}) as {
    intents?: { bolts: BoltJson[] }[];
    warnings?: string[];
  };
  return {
    code: run.code,
    err: run.err,
    json,
    bolts: result.intents?.[0]?.bolts ?? [],
    warnings: result.warnings ?? [],
  };
}

const entryOf = (run: StatusRun, id: string): BoltJson | undefined =>
  run.bolts.find((item) => item.bolt === id);

function planned(...ids: string[]): Record<string, string> {
  return Object.fromEntries(
    ids.map((id) => [boltFileOf(id), plannedBoltMd(id)]),
  );
}

// EN: An isolated bolt merged into the topic with the integration merge and then removed; returns the merge.
// RU: Изолированный болт, слитый в topic слиянием интеграции и затем удаленный; возвращает слияние.
async function mergedBolt(env: TopicEnv, id: string): Promise<string> {
  const bolt = await completeIsolatedBolt(env, id, { keepLog: false });
  const merge = trailerMerge(env.topicDir, bolt.branch, id);
  gitSync(env.repo, "worktree", "remove", "--force", bolt.dir);
  gitSync(env.repo, "branch", "-D", bolt.branch);
  return merge;
}

describe("status from git", () => {
  it("integration-state-from-git#AC-5 the five kinds of bolts are integrated, unmerged, unmerged, integrated and missing, integrated entries report merge_commit and no integrated_commit is reported", async () => {
    const env = makeTopicEnv({
      files: planned(MERGED, OPEN, AFTER, SESSION),
    });
    const merged = await mergedBolt(env, MERGED);
    await completeIsolatedBolt(env, OPEN, { keepLog: false });
    const after = await completeIsolatedBolt(env, AFTER, { keepLog: false });
    trailerMerge(env.topicDir, after.branch, AFTER);
    writeFiles(after.dir, {
      [`src/${AFTER}-late.ts`]: "export const late = 1;\n",
    });
    commitAll(after.dir, "feat(core): late work");
    const session = await commitSessionBolt(env, SESSION);
    writeFiles(env.topicDir, {
      [boltFileOf(GONE)]: plannedBoltMd(GONE, {
        status: "in-progress",
        git: {
          schema: STATE_V2,
          provider: "git",
          branch: `bolt/${GONE}`,
          worktree: join(env.root, `bolt-${GONE}`),
          base_commit: env.tip,
        },
      }),
    });
    commitAll(env.topicDir, "docs(core): record a bolt whose branch is gone");
    const run = await status(env);
    expect(run.code, run.err).toBe(0);
    expect(entryOf(run, MERGED)).toMatchObject({
      state: "integrated",
      merge_commit: merged,
    });
    expect(entryOf(run, OPEN)).toMatchObject({ state: "unmerged" });
    expect(entryOf(run, AFTER)).toMatchObject({ state: "unmerged" });
    expect(entryOf(run, SESSION)).toMatchObject({
      state: "integrated",
      merge_commit: session,
      branch: TOPIC_X,
    });
    expect(entryOf(run, GONE)).toMatchObject({ state: "missing" });
    expect(JSON.stringify(run.json)).not.toContain("integrated_commit");
  });

  it("integration-state-from-git#AC-2 a leftover integrated_commit at the topic tip that the topic contains, without a trailer commit, is ignored: the bolt is not integrated", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      [boltFileOf(LEFTOVER)]: plannedBoltMd(LEFTOVER, {
        status: "complete",
        git: {
          schema: STATE_V2,
          provider: "git",
          branch: `bolt/${LEFTOVER}`,
          worktree: join(env.root, `bolt-${LEFTOVER}`),
          base_commit: env.tip,
          integrated_commit: env.tip,
        },
      }),
    });
    commitAll(env.topicDir, "docs(core): record a leftover integration field");
    const run = await status(env);
    expect(run.code, run.err).toBe(0);
    const entry = entryOf(run, LEFTOVER);
    expect(entry).toBeDefined();
    expect(entry?.state).not.toBe("integrated");
    expect(entry?.merge_commit ?? null).toBeNull();
    expect(entry).not.toHaveProperty("integrated_commit");
  });

  it("integration-state-from-git#EC-5 a history walk that fails gives the state unknown with a warning naming the bolt", async () => {
    const env = makeTopicEnv({ files: planned(MERGED) });
    await mergedBolt(env, MERGED);
    dropCommitObject(env.repo, env.tip);
    const run = await status(env);
    expect(run.code, run.err).toBe(0);
    expect(entryOf(run, MERGED)).toMatchObject({ state: "unknown" });
    expect(run.warnings.some((text) => text.includes(MERGED))).toBe(true);
  });
});
