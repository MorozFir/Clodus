// EN: Tests of story integration-state-from-git (AC-2, AC-6, AC-7 for `intent finish`) and of the deferred finding
// EN: f-dd5044302d9f: `aidlc-git intent finish` checks the integration of every complete bolt from the history of the
// EN: topic branch and checks only the branches recorded in `git.branch` of the bolts of the intent.
// RU: Тесты истории integration-state-from-git (AC-2, AC-6, AC-7 для `intent finish`) и отложенного замечания
// RU: f-dd5044302d9f: `aidlc-git intent finish` проверяет интеграцию каждого завершенного болта по истории ветки topic
// RU: и проверяет только ветки, записанные в `git.branch` болтов интента.
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  TOPIC,
  UNIT,
  UNIT_BRIEF_PATH,
  boltFileOf,
  boltTrailers,
  deliveryBoltMd,
  makeDeliveryEnv,
  parseSingleJson,
  runGitCli,
  trailerMerge,
  unitBriefMd,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const ISO = "core-iso-1a2b3c4d";
const SESSION = "core-session-1a2b3c4d";
const NOPE = "core-nope-1a2b3c4d";
const LEFT = "core-left-1a2b3c4d";

interface Failure {
  readonly check: string;
  readonly bolt?: string;
  readonly branch?: string;
}

interface CompleteIntent {
  readonly env: DeliveryEnv;
  /** EN: Integration merge of the isolated bolt. RU: Слияние интеграции изолированного болта. */
  readonly merge: string;
}

// EN: A complete intent: an isolated bolt merged with the integration merge (branch and worktree removed) and a complete
// EN: session bolt whose completion commit carries the trailers; the unit is complete, the docs are mirrored.
// RU: Завершенный интент: изолированный болт, слитый слиянием интеграции (ветка и worktree удалены), и завершенный
// RU: болт сессии, коммит завершения которого несет трейлеры; модуль завершен, документация зеркальна.
function completeIntent(): CompleteIntent {
  const env = makeDeliveryEnv();
  const branch = `bolt/${ISO}`;
  const dir = join(env.root, `bolt-${ISO}`);
  gitSync(env.repo, "worktree", "add", "-q", "-b", branch, dir, TOPIC);
  writeFiles(dir, {
    "src/iso.ts": "export const iso = 1;\n",
    "docs/en/iso.md": "# Iso\n",
    "docs/ru/iso.md": "# Изо\n",
    [boltFileOf(ISO)]: deliveryBoltMd(ISO, {
      status: "complete",
      git: {
        schema: "aidlc-git-state/v2",
        provider: "git",
        branch,
        worktree: dir,
        base_commit: env.base,
      },
    }),
  });
  gitSync(dir, "add", "-A");
  gitSync(
    dir,
    "commit",
    "-q",
    "-m",
    `docs(${UNIT}): complete bolt ${ISO}`,
    "-m",
    boltTrailers(ISO),
  );
  const merge = trailerMerge(env.topicDir, branch, ISO);
  gitSync(env.repo, "worktree", "remove", "--force", dir);
  gitSync(env.repo, "branch", "-D", branch);
  writeFiles(env.topicDir, {
    "src/session.ts": "export const session = 1;\n",
    [UNIT_BRIEF_PATH]: unitBriefMd(UNIT, "complete"),
    [boltFileOf(SESSION)]: deliveryBoltMd(SESSION, {
      status: "complete",
      git: {
        schema: "aidlc-git-state/v2",
        provider: null,
        branch: TOPIC,
        worktree: env.topicDir,
        base_commit: env.base,
      },
    }),
  });
  gitSync(env.topicDir, "add", "-A");
  gitSync(
    env.topicDir,
    "commit",
    "-q",
    "-m",
    `docs(${UNIT}): complete bolt ${SESSION}`,
    "-m",
    boltTrailers(SESSION),
  );
  return { env, merge };
}

function finish(env: DeliveryEnv): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["intent", "finish", INTENT_ID, "--no-fetch", "--json"],
    {},
    env.deps,
  );
}

const failuresOf = (run: CliRun): Failure[] =>
  (parseSingleJson(run.out)["failures"] ?? []) as Failure[];

// EN: A commit with `message` that no branch of the fixture contains.
// RU: Коммит с `message`, которого не содержит ни одна ветка фикстуры.
function foreignCommit(
  env: DeliveryEnv,
  message = "feat(core): foreign",
): string {
  return gitSync(
    env.repo,
    "commit-tree",
    "-p",
    "origin/dev",
    "-m",
    message,
    "origin/dev^{tree}",
  );
}

describe("intent finish integration check from git", () => {
  it("integration-state-from-git#AC-6 an intent whose complete bolts are all integrated by trailer passes the bolt checks", async () => {
    const { env } = completeIntent();
    const run = await finish(env);
    expect(run.code, run.err).toBe(0);
  });

  it("integration-state-from-git#AC-6 a complete bolt whose only trailer commit is not reachable exits 3 with a failure of check integration naming it", async () => {
    const { env } = completeIntent();
    foreignCommit(
      env,
      `docs(core): complete bolt ${NOPE}\n\n${boltTrailers(NOPE)}`,
    );
    writeAndCommit(env.topicDir, {
      [boltFileOf(NOPE)]: deliveryBoltMd(NOPE, {
        status: "complete",
        git: {
          schema: "aidlc-git-state/v2",
          provider: "git",
          branch: `bolt/${NOPE}`,
          worktree: join(env.root, "gone"),
          base_commit: env.base,
        },
      }),
    });
    const run = await finish(env);
    expect(run.code, run.err).toBe(3);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "integration", bolt: NOPE }),
    ]);
  });

  it("integration-state-from-git#AC-2 a complete bolt with a leftover integrated_commit that HEAD contains and no trailer commit exits 3 with a failure of check integration naming it", async () => {
    const { env, merge } = completeIntent();
    writeAndCommit(env.topicDir, {
      [boltFileOf(LEFT)]: deliveryBoltMd(LEFT, {
        status: "complete",
        git: {
          schema: "aidlc-git-state/v2",
          provider: "git",
          branch: `bolt/${LEFT}`,
          worktree: join(env.root, "gone"),
          base_commit: env.base,
          integrated_commit: merge,
        },
      }),
    });
    const run = await finish(env);
    expect(run.code, run.err).toBe(3);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "integration", bolt: LEFT }),
    ]);
  });
});

describe("intent finish branch check", () => {
  it("integration-state-from-git#AC-7 an unmerged bolt/<id> of another intent and an unrecorded old-form work branch naming this intent are not reported", async () => {
    const { env } = completeIntent();
    gitSync(env.repo, "branch", "bolt/other-work-9f8e7d6c", foreignCommit(env));
    gitSync(
      env.repo,
      "branch",
      `${TOPIC}--construction--core-more--${INTENT_ID}`,
      foreignCommit(env),
    );
    const run = await finish(env);
    expect(run.code, run.err).toBe(0);
    expect(failuresOf(run)).toEqual([]);
  });

  it("integration-state-from-git#AC-7 f-dd5044302d9f a recorded bolt/<bolt-id> of the intent that HEAD does not contain is reported as a failure of check branch", async () => {
    const { env } = completeIntent();
    gitSync(env.repo, "branch", `bolt/${ISO}`, foreignCommit(env));
    const run = await finish(env);
    expect(run.code, run.err).toBe(3);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "branch", branch: `bolt/${ISO}` }),
    ]);
  });
});
