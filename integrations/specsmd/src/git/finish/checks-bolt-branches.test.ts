// EN: Tests of story git-finish-checks-and-scans (AC-1) for the remaining gap of finding f-dd5044302d9f: an unmerged
// EN: branch `bolt/<bolt-id>` of a bolt of the intent blocks `aidlc-git intent finish` with exit 3 and a failure of check
// EN: `branch` also when the record of the bolt does not name that branch in `git.branch` (null, or the topic branch of
// EN: a session bolt). Temporary repositories with a bare remote; the command runs in process.
// RU: Тесты истории git-finish-checks-and-scans (AC-1) для оставшегося пробела замечания f-dd5044302d9f: неслитая
// RU: ветка `bolt/<bolt-id>` болта интента блокирует `aidlc-git intent finish` с кодом 3 и нарушением проверки `branch`
// RU: и тогда, когда запись болта не называет эту ветку в `git.branch` (null или ветка topic болта сессии). Временные
// RU: репозитории с bare-remote; команда выполняется в процессе.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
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
  unitBriefMd,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const SESSION = "core-session-1a2b3c4d";
const UNRECORDED = "core-unrecorded-1a2b3c4d";

interface Failure {
  readonly check: string;
  readonly bolt?: string;
  readonly branch?: string;
}

// EN: An empty commit on the topic worktree that carries the trailers of `bolt` (its integration).
// RU: Пустой коммит в worktree topic с трейлерами `bolt` (его интеграция).
function integrate(env: DeliveryEnv, bolt: string): void {
  gitSync(
    env.topicDir,
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    `docs(${UNIT}): complete bolt ${bolt}`,
    "-m",
    boltTrailers(bolt),
  );
}

// EN: A complete intent: a complete session bolt (`git.branch` is the topic branch) and a complete bolt whose block has
// EN: `branch: null`, both integrated by their trailer commits; the unit is complete.
// RU: Завершенный интент: завершенный болт сессии (`git.branch` - ветка topic) и завершенный болт, у блока которого
// RU: `branch: null`, оба интегрированы коммитами с трейлерами; модуль завершен.
function completeIntent(): DeliveryEnv {
  const env = makeDeliveryEnv();
  writeAndCommit(env.topicDir, {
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
    [boltFileOf(UNRECORDED)]: deliveryBoltMd(UNRECORDED, {
      status: "complete",
      git: {
        schema: "aidlc-git-state/v2",
        provider: null,
        branch: null,
        worktree: null,
        base_commit: null,
      },
    }),
  });
  integrate(env, SESSION);
  integrate(env, UNRECORDED);
  return env;
}

// EN: Creates the local branch `name` on a commit that the topic branch does not contain.
// RU: Создает локальную ветку `name` на коммите, которого не содержит ветка topic.
function unmergedBranch(env: DeliveryEnv, name: string): void {
  const commit = gitSync(
    env.repo,
    "commit-tree",
    "-p",
    "origin/dev",
    "-m",
    "feat(core): unmerged work",
    "origin/dev^{tree}",
  );
  gitSync(env.repo, "branch", name, commit);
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

describe("intent finish and unmerged bolt branches not recorded in git.branch", () => {
  it("regression git-finish-checks-and-scans#AC-1 the complete intent without bolt branches passes the checks", async () => {
    const env = completeIntent();
    const run = await finish(env);
    expect(run.code, run.err).toBe(0);
    expect(failuresOf(run)).toEqual([]);
  });

  it("git-finish-checks-and-scans#AC-1 f-dd5044302d9f an unmerged bolt/<bolt-id> of a bolt of the intent whose record has git.branch null is reported as a failure of check branch and exits 3", async () => {
    const env = completeIntent();
    unmergedBranch(env, `bolt/${UNRECORDED}`);
    const run = await finish(env);
    expect(run.code, run.err).toBe(3);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({
        check: "branch",
        branch: `bolt/${UNRECORDED}`,
      }),
    ]);
    expect(run.err).toContain(`bolt/${UNRECORDED}`);
  });

  it("git-finish-checks-and-scans#AC-1 f-dd5044302d9f an unmerged bolt/<bolt-id> of a session bolt whose record names the topic branch is reported as a failure of check branch and exits 3", async () => {
    const env = completeIntent();
    unmergedBranch(env, `bolt/${SESSION}`);
    const run = await finish(env);
    expect(run.code, run.err).toBe(3);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "branch", branch: `bolt/${SESSION}` }),
    ]);
    expect(run.err).toContain(`bolt/${SESSION}`);
  });
});
