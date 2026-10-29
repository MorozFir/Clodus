// EN: Tests of story upstream-sync-policy (AC-1..AC-7, AC-9, EC-1..EC-5): `aidlc-git sync --intent <id>` merges the
// EN: target branch into the topic branch with one `--no-ff` merge commit while no bolt of the intent has an active
// EN: verify loop, aborts a conflicting merge and never moves a bolt branch. Temporary repositories with a bare remote.
// RU: Тесты истории upstream-sync-policy (AC-1..AC-7, AC-9, EC-1..EC-5): `aidlc-git sync --intent <id>` сливает целевую
// RU: ветку в ветку topic одним merge-коммитом `--no-ff`, пока ни у одного болта интента нет активного цикла проверки,
// RU: отменяет конфликтующее слияние и никогда не двигает ветку болта. Временные репозитории с bare-remote.
import { join } from "node:path";
import fc from "fast-check";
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
  REQUIREMENTS_PATH,
  TOPIC_X,
  advanceRemote,
  assertProperty,
  boltRefs,
  breakRemote,
  commitAll,
  commitSessionBolt,
  completeIsolatedBolt,
  firstParentCount,
  headOf,
  intentRequirementsMd,
  makeTopicEnv,
  mergeHeadOf,
  parentsOf,
  porcelain,
  runGitCli,
  trailerMerge,
  trailersOf,
  v2IntentBlock,
  verifyStateJson,
  verifyStatePath,
  type CliRun,
  type TopicEnv,
  type TopicEnvOptions,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const SYNC_SUBJECT = `merge(${INTENT_ID}): merge dev into ${TOPIC_X}`;

function sync(
  env: TopicEnv,
  extra: readonly string[] = [],
  cwd: string = env.topicDir,
): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["sync", "--intent", INTENT_ID, ...extra],
    {},
    env.deps,
  );
}

const topicRef = (env: TopicEnv): string =>
  gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC_X}`);

function shapeOf(env: TopicEnv): Record<string, unknown> {
  return {
    topic: topicRef(env),
    bolts: boltRefs(env.repo),
    status: porcelain(env.topicDir),
  };
}

// EN: The topic fixture with `origin/dev` advanced on the remote by one commit that the topic lacks; returns that tip.
// RU: Фикстура topic, где `origin/dev` на remote продвинута одним коммитом, которого нет в topic; возвращает эту вершину.
function upstreamEnv(options: TopicEnvOptions = {}): {
  env: TopicEnv;
  upstream: string;
} {
  const env = makeTopicEnv(options);
  const upstream = advanceRemote(env.bare, "dev", {
    "upstream.txt": "from dev\n",
  });
  return { env, upstream };
}

// EN: A successful sync: exit 0, one first-parent merge commit with the subject whose second parent is `upstream`.
// RU: Успешный sync: код 0, один merge-коммит первой линии с заголовком, второй родитель которого - `upstream`.
function expectSynced(
  env: TopicEnv,
  run: CliRun,
  pre: string,
  upstream: string,
  subject: string = SYNC_SUBJECT,
): void {
  expect(run.code, run.err).toBe(0);
  expect(firstParentCount(env.topicDir, pre)).toBe(1);
  expect(parentsOf(env.topicDir, headOf(env.topicDir))).toEqual([
    pre,
    upstream,
  ]);
  expect(gitSync(env.topicDir, "log", "-1", "--format=%s")).toBe(subject);
}

describe("sync of the topic branch", () => {
  it("upstream-sync-policy#AC-1 a clean topic without verify loops fetches the remote and adds one --no-ff merge commit whose second parent is origin/dev", async () => {
    const { env, upstream } = upstreamEnv();
    const pre = headOf(env.topicDir);
    const run = await sync(env);
    expectSynced(env, run, pre, upstream);
    expect(gitSync(env.repo, "rev-parse", "refs/remotes/origin/dev")).toBe(
      upstream,
    );
    expect(trailersOf(env.topicDir)).not.toContain("Bolt:");
    expect(porcelain(env.topicDir)).toBe("");
  });

  it("upstream-sync-policy#AC-2 a topic that already contains origin/dev exits 0 with up to date and adds no commit", async () => {
    const env = makeTopicEnv();
    const pre = headOf(env.topicDir);
    const run = await sync(env);
    expect(run.code, run.err).toBe(0);
    expect(run.out + run.err).toMatch(/up to date/i);
    expect(headOf(env.topicDir)).toBe(pre);
  });

  it("upstream-sync-policy#AC-5 a conflict with the target aborts the merge, leaves the topic clean on the pre-merge commit, lists the files and exits 6", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, { "README.md": "topic\n" });
    const pre = commitAll(env.topicDir, "docs(core): change the readme");
    advanceRemote(env.bare, "dev", { "README.md": "upstream\n" });
    const run = await sync(env);
    expect(run.code, run.err).toBe(6);
    expect(porcelain(env.topicDir)).toBe("");
    expect(headOf(env.topicDir)).toBe(pre);
    expect(mergeHeadOf(env.topicDir)).toBeUndefined();
    expect(run.out + run.err).toContain("README.md");
  });

  it.each([
    {
      label: "a dirty topic worktree",
      code: 3,
      arrange: (env: TopicEnv) => {
        writeFiles(env.topicDir, { "scratch.txt": "draft\n" });
        return env.topicDir;
      },
    },
    {
      label: "a current branch other than the topic branch",
      code: 3,
      arrange: (env: TopicEnv) => {
        const side = join(env.root, "side");
        gitSync(env.repo, "worktree", "add", "-q", "-b", "feature/side", side);
        return side;
      },
    },
    {
      label: "a fetch failure",
      code: 5,
      arrange: (env: TopicEnv) => {
        breakRemote(env.repo);
        return env.topicDir;
      },
    },
  ])(
    "upstream-sync-policy#AC-6 $label exits $code and nothing is merged",
    async ({ code, arrange }) => {
      const { env } = upstreamEnv();
      const cwd = arrange(env);
      const before = shapeOf(env);
      const head = headOf(cwd);
      const run = await sync(env, [], cwd);
      expect(run.code, run.err).toBe(code);
      expect(shapeOf(env)).toEqual(before);
      expect(headOf(cwd)).toBe(head);
    },
  );

  it("upstream-sync-policy#AC-6 with --no-fetch the existing refs/remotes/origin/dev is merged without a fetch", async () => {
    const env = makeTopicEnv();
    const local = gitSync(
      env.repo,
      "commit-tree",
      "-p",
      "refs/remotes/origin/dev",
      "-m",
      "feat(core): upstream work",
      `${env.tip}^{tree}`,
    );
    gitSync(env.repo, "update-ref", "refs/remotes/origin/dev", local);
    breakRemote(env.repo);
    const pre = headOf(env.topicDir);
    const run = await sync(env, ["--no-fetch"]);
    expectSynced(env, run, pre, local);
  });

  it("upstream-sync-policy#AC-7 a successful sync changes no bolt/<bolt-id> branch of the intent", async () => {
    const { env, upstream } = upstreamEnv();
    await completeIsolatedBolt(env, PLANNED_BOLT, { phase: "complete" });
    await completeIsolatedBolt(env, OTHER_BOLT, { phase: "aborted" });
    const bolts = boltRefs(env.repo);
    expect(bolts.split("\n")).toHaveLength(2);
    const pre = headOf(env.topicDir);
    const run = await sync(env);
    expectSynced(env, run, pre, upstream);
    expect(boltRefs(env.repo)).toBe(bolts);
  });
});

describe("sync and the verify loops of the intent", () => {
  it.each([
    {
      label: "the topic worktree",
      arrange: (env: TopicEnv) => {
        writeFiles(env.topicDir, {
          [verifyStatePath(PLANNED_BOLT)]: verifyStateJson(
            PLANNED_BOLT,
            "implementing",
          ),
        });
        commitAll(env.topicDir, "docs(core): record the verify loop");
        return Promise.resolve([[PLANNED_BOLT, "implementing"]]);
      },
    },
    {
      label: "the recorded worktree of an isolated bolt",
      arrange: async (env: TopicEnv) => {
        const started = await runGitCli(
          env.topicDir,
          ["bolt", "start", PLANNED_BOLT, "--isolated"],
          {},
          env.deps,
        );
        expect(started.code, started.err).toBe(0);
        const dir = join(env.root, `bolt-${PLANNED_BOLT}`);
        writeFiles(dir, {
          [verifyStatePath(PLANNED_BOLT)]: verifyStateJson(
            PLANNED_BOLT,
            "verifying",
          ),
        });
        return [[PLANNED_BOLT, "verifying"]];
      },
    },
    {
      label: "the topic worktree and an isolated worktree for two bolts",
      arrange: async (env: TopicEnv) => {
        await commitSessionBolt(env, OTHER_BOLT, {
          status: "in-progress",
          phase: "triaging",
        });
        await completeIsolatedBolt(env, PLANNED_BOLT, { phase: "locking" });
        return [
          [OTHER_BOLT, "triaging"],
          [PLANNED_BOLT, "locking"],
        ];
      },
    },
  ])(
    "upstream-sync-policy#AC-3 an active verify loop read from $label exits 3 naming each bolt with its phase and the need of a stable base_commit and test lock",
    async ({ arrange }) => {
      const { env } = upstreamEnv();
      const named = await arrange(env);
      const before = shapeOf(env);
      const run = await sync(env);
      expect(run.code, run.err).toBe(3);
      for (const [bolt = "", phase = ""] of named) {
        expect(run.err).toContain(bolt);
        expect(run.err).toContain(phase);
      }
      expect(run.err).toContain("base_commit");
      expect(run.err).toMatch(/test lock/i);
      expect(shapeOf(env)).toEqual(before);
    },
  );

  it("upstream-sync-policy#AC-4 an unintegrated isolated bolt whose verify loop has started exits 3 naming the bolt and nothing is merged", async () => {
    const { env } = upstreamEnv();
    await completeIsolatedBolt(env, PLANNED_BOLT, { phase: "test-authoring" });
    const before = shapeOf(env);
    const run = await sync(env);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(PLANNED_BOLT);
    expect(shapeOf(env)).toEqual(before);
  });

  it("upstream-sync-policy#AC-9 a bolt whose verify loop is complete but whose isolated branch is not integrated does not refuse sync", async () => {
    const { env, upstream } = upstreamEnv();
    await completeIsolatedBolt(env, PLANNED_BOLT, { phase: "complete" });
    const pre = headOf(env.topicDir);
    const run = await sync(env);
    expectSynced(env, run, pre, upstream);
  });

  it("upstream-sync-policy#EC-1 a bolt whose verify loop is aborted and whose branch is not integrated does not refuse sync", async () => {
    const { env, upstream } = upstreamEnv();
    await completeIsolatedBolt(env, PLANNED_BOLT, { phase: "aborted" });
    const pre = headOf(env.topicDir);
    const run = await sync(env);
    expectSynced(env, run, pre, upstream);
  });

  it.each([
    { label: "invalid JSON", text: "{ not json\n" },
    {
      label: "an unknown phase",
      text: verifyStateJson(PLANNED_BOLT, "dancing"),
    },
  ])(
    "upstream-sync-policy#EC-2 a state.json with $label exits 3 naming the file (fail closed)",
    async ({ text }) => {
      const { env } = upstreamEnv();
      writeFiles(env.topicDir, { [verifyStatePath(PLANNED_BOLT)]: text });
      commitAll(env.topicDir, "docs(core): record a broken verify loop state");
      const before = shapeOf(env);
      const run = await sync(env);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(verifyStatePath(PLANNED_BOLT));
      expect(shapeOf(env)).toEqual(before);
    },
  );

  it("upstream-sync-policy#EC-3 a removed bolt worktree with its branch present has its state.json read from the branch tip", async () => {
    const { env } = upstreamEnv();
    const bolt = await completeIsolatedBolt(env, PLANNED_BOLT, {
      phase: "implementing",
    });
    gitSync(env.repo, "worktree", "remove", "--force", bolt.dir);
    const before = shapeOf(env);
    const run = await sync(env);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(PLANNED_BOLT);
    expect(run.err).toContain("implementing");
    expect(shapeOf(env)).toEqual(before);
  });

  it("upstream-sync-policy#EC-4 a complete session bolt and integrated isolated bolts let sync proceed", async () => {
    const { env, upstream } = upstreamEnv();
    const bolt = await completeIsolatedBolt(env, PLANNED_BOLT, {
      phase: "complete",
    });
    trailerMerge(env.topicDir, bolt.branch, PLANNED_BOLT);
    gitSync(env.repo, "worktree", "remove", "--force", bolt.dir);
    gitSync(env.repo, "branch", "-D", bolt.branch);
    await commitSessionBolt(env, OTHER_BOLT, { phase: "complete" });
    const pre = headOf(env.topicDir);
    const run = await sync(env);
    expectSynced(env, run, pre, upstream);
  });
});

describe("sync with a local-only target branch", () => {
  // EN: The intent targets `main`, which exists only locally; `main` gains a commit the topic lacks.
  // RU: Интент нацелен на `main`, которая есть только локально; `main` получает коммит, которого нет в topic.
  function localTargetEnv(): { env: TopicEnv; target: string } {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      [REQUIREMENTS_PATH]: intentRequirementsMd(
        v2IntentBlock(env.topicDir, { target_branch: "main" }),
      ),
    });
    commitAll(env.topicDir, "docs(core): target main");
    const dir = join(env.root, "main-wt");
    gitSync(env.repo, "worktree", "add", "-q", dir, "main");
    writeFiles(dir, { "local.txt": "local target\n" });
    const target = commitAll(dir, "feat(core): local target work");
    gitSync(env.repo, "worktree", "remove", "--force", dir);
    return { env, target };
  }

  it("upstream-sync-policy#EC-5 with --no-fetch a local-only target merges refs/heads/<target>", async () => {
    const { env, target } = localTargetEnv();
    const pre = headOf(env.topicDir);
    const run = await sync(env, ["--no-fetch"]);
    expectSynced(
      env,
      run,
      pre,
      target,
      `merge(${INTENT_ID}): merge main into ${TOPIC_X}`,
    );
  });

  it("upstream-sync-policy#EC-5 without --no-fetch a target missing on the remote exits 3 naming the missing remote branch", async () => {
    const { env } = localTargetEnv();
    const before = shapeOf(env);
    const run = await sync(env);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("origin/main");
    expect(shapeOf(env)).toEqual(before);
  });
});

describe("sync properties", () => {
  it("upstream-sync-policy#AC-3 property: any refused sync leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause", async () => {
    const causes = [
      "loop-topic",
      "loop-bolt-worktree",
      "conflict",
      "dirty-topic",
      "other-branch",
      "fetch-failure",
    ] as const;
    const codes: Record<(typeof causes)[number], number> = {
      "loop-topic": 3,
      "loop-bolt-worktree": 3,
      conflict: 6,
      "dirty-topic": 3,
      "other-branch": 3,
      "fetch-failure": 5,
    };
    await assertProperty(
      fc.asyncProperty(fc.constantFrom(...causes), async (cause) => {
        const env = makeTopicEnv();
        await completeIsolatedBolt(env, OTHER_BOLT, {
          phase: cause === "loop-bolt-worktree" ? "verifying" : "complete",
        });
        let cwd = env.topicDir;
        if (cause === "loop-topic") {
          writeFiles(env.topicDir, {
            [verifyStatePath(PLANNED_BOLT)]: verifyStateJson(
              PLANNED_BOLT,
              "implementing",
            ),
          });
          commitAll(env.topicDir, "docs(core): record the verify loop");
        }
        if (cause === "conflict") {
          writeFiles(env.topicDir, { "README.md": "topic\n" });
          commitAll(env.topicDir, "docs(core): change the readme");
        }
        advanceRemote(env.bare, "dev", {
          "README.md": cause === "conflict" ? "upstream\n" : "init\n",
          "upstream.txt": "from dev\n",
        });
        if (cause === "dirty-topic") {
          writeFiles(env.topicDir, { "scratch.txt": "draft\n" });
        }
        if (cause === "other-branch") {
          cwd = join(env.root, "side");
          gitSync(env.repo, "worktree", "add", "-q", "-b", "feature/side", cwd);
        }
        if (cause === "fetch-failure") {
          breakRemote(env.repo);
        }
        const before = shapeOf(env);
        const run = await sync(env, [], cwd);
        expect({ cause, code: run.code }).toEqual({
          cause,
          code: codes[cause],
        });
        expect(shapeOf(env)).toEqual(before);
        expect(mergeHeadOf(env.topicDir)).toBeUndefined();
      }),
      { numRuns: 2, examples: causes.map((cause) => [cause]) },
    );
  }, 240_000);
});
