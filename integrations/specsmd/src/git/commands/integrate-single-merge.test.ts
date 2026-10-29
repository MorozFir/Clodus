// EN: Tests of story single-merge-integration (AC-1..AC-8, EC-1..EC-5) and of the deferred finding f-0336f767e732:
// EN: `aidlc-git integrate` of a bolt started with `bolt start --isolated` writes exactly one `--no-ff` merge commit with
// EN: the trailers `Bolt:`/`Intent:` and no record commit, refuses while a verify loop is active, and a session bolt has
// EN: no merge. Temporary repositories with real git, the git provider and `FakeOrca`.
// RU: Тесты истории single-merge-integration (AC-1..AC-8, EC-1..EC-5) и отложенного замечания f-0336f767e732:
// RU: `aidlc-git integrate` болта, запущенного через `bolt start --isolated`, пишет ровно один merge-коммит `--no-ff` с
// RU: трейлерами `Bolt:`/`Intent:` и без коммита записи, отказывает, пока активен цикл проверки, а у болта сессии слияния
// RU: нет. Временные репозитории с настоящим git, провайдер git и `FakeOrca`.
import { existsSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import type { GitCliDeps } from "../cli.js";
import {
  INTENT_ID,
  LOG_PATH,
  OTHER_BOLT,
  PLANNED_BOLT,
  TOPIC_X,
  assertProperty,
  boltFileOf,
  boltRefs,
  boltTrailers,
  boltWorkFiles,
  commitAll,
  commitSessionBolt,
  completeIsolatedBolt,
  eventRows,
  firstParentCount,
  fixedClock,
  hasBranch,
  headOf,
  makeRealTempDir,
  makeTopicEnv,
  mergeHeadOf,
  parentsOf,
  parseSingleJson,
  plannedBoltMd,
  porcelain,
  runGitCli,
  trailersOf,
  verifyStateJson,
  verifyStatePath,
  worktreeList,
  worktreeOf,
  type CliRun,
  type IsolatedBolt,
  type TopicEnv,
} from "../test-helpers.js";
import { FakeOrca } from "../worktree/test-helpers.js";

afterEach(cleanupTempDirs);

const ALIEN_BOLT = "core-alien-9f8e7d6c";
const ALIEN_INTENT = "beta-9f8e7d6c";

function integrate(
  env: TopicEnv,
  id: string,
  options: { cwd?: string; deps?: GitCliDeps; extra?: readonly string[] } = {},
): Promise<CliRun> {
  return runGitCli(
    options.cwd ?? env.topicDir,
    [
      "integrate",
      "--intent",
      INTENT_ID,
      "--bolt",
      id,
      "--json",
      ...(options.extra ?? []),
    ],
    {},
    options.deps ?? env.deps,
  );
}

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

const topicRef = (env: TopicEnv): string =>
  gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC_X}`);

// EN: The git block of a `bolt.md` at a revision of the topic worktree.
// RU: Блок git файла `bolt.md` на ревизии worktree topic.
function blockAt(env: TopicEnv, revision: string, id: string): unknown {
  const text = gitSync(env.topicDir, "show", `${revision}:${boltFileOf(id)}`);
  return FrontmatterDocument.parse(`${text}\n`).get("git");
}

// EN: True when the tree of a revision holds the text anywhere (`git grep`).
// RU: Истина, если дерево ревизии где-либо содержит текст (`git grep`).
function treeContains(dir: string, revision: string, text: string): boolean {
  try {
    gitSync(dir, "grep", "-q", "-F", text, revision);
    return true;
  } catch {
    return false;
  }
}

// EN: An Orca double whose first removal fails, as a removal that breaks after the merge.
// RU: Двойник Orca, первое удаление которого завершается ошибкой, как удаление, сломавшееся после слияния.
class FailingFirstRemoval extends FakeOrca {
  private failed = false;

  override remove(path: string): Promise<void> {
    if (!this.failed) {
      this.failed = true;
      return Promise.reject(new Error("orca worktree remove failed"));
    }
    return super.remove(path);
  }
}

// EN: Topic HEAD, every bolt ref, the worktrees and the status of the topic worktree, compared around a refusal.
// RU: HEAD topic, все ссылки болтов, worktree и статус worktree topic, сравниваемые до и после отказа.
function shapeOf(env: TopicEnv): Record<string, unknown> {
  return {
    topic: topicRef(env),
    bolts: boltRefs(env.repo),
    worktrees: worktreeList(env.repo).map((entry) => entry.path),
    status: porcelain(env.topicDir),
  };
}

describe("integration of an isolated bolt", () => {
  it.each([
    { label: "only in the bolt worktree", record: "worktree" as const },
    { label: "also in the topic tree", record: "topic" as const },
  ])(
    "single-merge-integration#AC-1 f-0336f767e732 with the bolt record $label integrate exits 0 and adds exactly one first-parent commit whose second parent is the former bolt tip",
    async ({ record }) => {
      const env = makeTopicEnv();
      const bolt = await completeIsolatedBolt(env, PLANNED_BOLT, { record });
      const pre = headOf(env.topicDir);
      const run = await integrate(env, PLANNED_BOLT);
      expect(run.code, run.err).toBe(0);
      expect(firstParentCount(env.topicDir, pre)).toBe(1);
      const head = headOf(env.topicDir);
      expect(parentsOf(env.topicDir, head)).toEqual([pre, bolt.tip]);
      expect(topicRef(env)).toBe(head);
    },
  );

  it("single-merge-integration#AC-2 the merge commit has the subject merge(<intent-id>): integrate bolt <bolt-id> and exactly the trailers Bolt and Intent", async () => {
    const env = makeTopicEnv();
    await completeIsolatedBolt(env, PLANNED_BOLT);
    const run = await integrate(env, PLANNED_BOLT);
    expect(run.code, run.err).toBe(0);
    expect(gitSync(env.topicDir, "log", "-1", "--format=%s")).toBe(
      `merge(${INTENT_ID}): integrate bolt ${PLANNED_BOLT}`,
    );
    expect(trailersOf(env.topicDir, "HEAD")).toBe(
      `Bolt: ${PLANNED_BOLT}\nIntent: ${INTENT_ID}`,
    );
  });

  it("single-merge-integration#AC-3 after the integration the topic worktree is clean, bolt.md at the topic tip has no integrated_commit and no bolt-integrated row exists", async () => {
    const env = makeTopicEnv();
    await completeIsolatedBolt(env, PLANNED_BOLT);
    const run = await integrate(env, PLANNED_BOLT);
    expect(run.code, run.err).toBe(0);
    expect(porcelain(env.topicDir)).toBe("");
    const block = blockAt(env, "HEAD", PLANNED_BOLT);
    expect(block).toMatchObject({ branch: `bolt/${PLANNED_BOLT}` });
    expect(block).not.toHaveProperty("integrated_commit");
    expect(treeContains(env.topicDir, "HEAD", "bolt-integrated")).toBe(false);
    const rows = eventRows(gitSync(env.topicDir, "show", `HEAD:${LOG_PATH}`));
    expect(rows.map((row) => row.event)).not.toContain("bolt-integrated");
  });

  it.each([{ provider: "git" as const }, { provider: "orca" as const }])(
    "single-merge-integration#AC-4 with the $provider provider the bolt worktree is removed through it, bolt/<bolt-id> is deleted and the result has merge_commit and removed true without record_commit or integrated_commit",
    async ({ provider }) => {
      const env = makeTopicEnv({ provider });
      const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
      const run = await integrate(env, PLANNED_BOLT);
      expect(run.code, run.err).toBe(0);
      const result = resultOf(run);
      expect(result).toMatchObject({
        merge_commit: headOf(env.topicDir),
        removed: true,
      });
      expect(result).not.toHaveProperty("record_commit");
      expect(result).not.toHaveProperty("integrated_commit");
      expect(hasBranch(env.repo, bolt.branch)).toBe(false);
      expect(worktreeOf(env.repo, bolt.branch)).toBeUndefined();
      expect(existsSync(bolt.dir)).toBe(false);
      expect(env.orca.removed).toEqual(provider === "orca" ? [bolt.dir] : []);
    },
  );

  it("single-merge-integration#AC-5 after a removal that fails behind the merge a rerun finds the trailer merge, adds no commit, finishes the removal and exits 0", async () => {
    const env = makeTopicEnv({ provider: "orca" });
    const orca = new FailingFirstRemoval({
      repo: env.repo,
      root: makeRealTempDir("aidlc-orca-"),
    });
    const deps: GitCliDeps = { orca, now: fixedClock };
    const bolt = await completeIsolatedBolt(env, PLANNED_BOLT, { deps });
    const pre = headOf(env.topicDir);
    const first = await integrate(env, PLANNED_BOLT, { deps });
    expect(first.code).not.toBe(0);
    const merge = headOf(env.topicDir);
    expect(firstParentCount(env.topicDir, pre)).toBe(1);
    expect(trailersOf(env.topicDir, merge)).toContain(`Bolt: ${PLANNED_BOLT}`);
    expect(hasBranch(env.repo, bolt.branch)).toBe(true);
    const second = await integrate(env, PLANNED_BOLT, { deps });
    expect(second.code, second.err).toBe(0);
    expect(headOf(env.topicDir)).toBe(merge);
    expect(resultOf(second)).toMatchObject({
      merge_commit: merge,
      removed: true,
    });
    expect(hasBranch(env.repo, bolt.branch)).toBe(false);
    expect(worktreeOf(env.repo, bolt.branch)).toBeUndefined();
    // EN: The failed first call rejects before the fake records it, so only the removal of the rerun is recorded.
    // RU: Неудачный первый вызов отклоняется до того, как двойник его запишет, поэтому записано только удаление повтора.
    expect(orca.removed).toEqual([bolt.dir]);
  });

  it.each([
    {
      label: "a dirty topic worktree",
      arrange: (env: TopicEnv) => {
        writeFiles(env.topicDir, { "scratch.txt": "draft\n" });
      },
    },
    {
      label: "a dirty bolt worktree",
      arrange: (_env: TopicEnv, bolt: IsolatedBolt) => {
        writeFiles(bolt.dir, { "README.md": "changed\n" });
      },
    },
  ])(
    "regression single-merge-integration#AC-6 $label exits 3 and the topic HEAD is unchanged",
    async ({ arrange }) => {
      const env = makeTopicEnv();
      const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
      arrange(env, bolt);
      const pre = headOf(env.topicDir);
      const run = await integrate(env, PLANNED_BOLT);
      expect(run.code, run.err).toBe(3);
      expect(headOf(env.topicDir)).toBe(pre);
      expect(hasBranch(env.repo, bolt.branch)).toBe(true);
    },
  );

  it("regression single-merge-integration#AC-6 a bolt branch without changes against the topic exits 3 and the topic HEAD is unchanged", async () => {
    const env = makeTopicEnv();
    const started = await runGitCli(
      env.topicDir,
      ["bolt", "start", PLANNED_BOLT, "--isolated"],
      {},
      env.deps,
    );
    expect(started.code, started.err).toBe(0);
    const dir = worktreeOf(env.repo, `bolt/${PLANNED_BOLT}`) ?? "";
    gitSync(dir, "reset", "-q", "--hard");
    gitSync(dir, "clean", "-fdq");
    const pre = headOf(env.topicDir);
    const run = await integrate(env, PLANNED_BOLT);
    expect(run.code, run.err).toBe(3);
    expect(headOf(env.topicDir)).toBe(pre);
  });
});

describe("integration and the verify loop", () => {
  it.each([
    {
      label: "the bolt worktree",
      phase: "implementing",
      named: PLANNED_BOLT,
      arrange: async (env: TopicEnv) =>
        completeIsolatedBolt(env, PLANNED_BOLT, { phase: "implementing" }),
    },
    {
      label: "the topic worktree",
      phase: "verifying",
      named: PLANNED_BOLT,
      arrange: async (env: TopicEnv) => {
        const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
        writeFiles(env.topicDir, {
          [verifyStatePath(PLANNED_BOLT)]: verifyStateJson(
            PLANNED_BOLT,
            "verifying",
          ),
        });
        commitAll(env.topicDir, "docs(core): record the verify loop");
        return bolt;
      },
    },
    {
      label: "a session bolt of the same intent on the topic branch",
      phase: "triaging",
      named: OTHER_BOLT,
      arrange: async (env: TopicEnv) => {
        const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
        await commitSessionBolt(env, OTHER_BOLT, {
          status: "in-progress",
          phase: "triaging",
        });
        return bolt;
      },
    },
  ])(
    "single-merge-integration#AC-7 a verify loop phase other than complete or aborted in $label exits 3 naming the bolt and its phase and nothing is merged",
    async ({ phase, named, arrange }) => {
      const env = makeTopicEnv();
      const bolt = await arrange(env);
      const before = shapeOf(env);
      const run = await integrate(env, PLANNED_BOLT);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(named);
      expect(run.err).toContain(phase);
      expect(shapeOf(env)).toEqual(before);
      expect(existsSync(bolt.dir)).toBe(true);
    },
  );

  it("single-merge-integration#EC-2 a bolt without verification/state.json (simple bolt type) skips the gate check and is integrated with one trailer merge", async () => {
    const env = makeTopicEnv();
    const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
    expect(existsSync(`${bolt.dir}/${verifyStatePath(PLANNED_BOLT)}`)).toBe(
      false,
    );
    const pre = headOf(env.topicDir);
    const run = await integrate(env, PLANNED_BOLT);
    expect(run.code, run.err).toBe(0);
    expect(firstParentCount(env.topicDir, pre)).toBe(1);
    expect(trailersOf(env.topicDir)).toContain(`Bolt: ${PLANNED_BOLT}`);
  });
});

describe("integration of a session bolt", () => {
  it("single-merge-integration#AC-8 a complete session bolt exits 0 with mode session and merge_commit null and the topic HEAD unchanged", async () => {
    const env = makeTopicEnv();
    const done = await commitSessionBolt(env, PLANNED_BOLT);
    const run = await integrate(env, PLANNED_BOLT);
    expect(run.code, run.err).toBe(0);
    expect(resultOf(run)).toMatchObject({
      mode: "session",
      merge_commit: null,
    });
    expect(headOf(env.topicDir)).toBe(done);
    expect(porcelain(env.topicDir)).toBe("");
  });

  it("single-merge-integration#AC-8 a session bolt with another status exits 3 saying the bolt is not complete and the topic HEAD is unchanged", async () => {
    const env = makeTopicEnv();
    const done = await commitSessionBolt(env, PLANNED_BOLT, {
      status: "in-progress",
    });
    const run = await integrate(env, PLANNED_BOLT);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/not complete/i);
    expect(headOf(env.topicDir)).toBe(done);
  });
});

describe("integration edge cases", () => {
  it("single-merge-integration#EC-1 a bolt branch that is already an ancestor of the topic without a trailer merge exits 3 saying no integration merge was found and keeps the branch and the worktree", async () => {
    const env = makeTopicEnv();
    const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
    gitSync(env.topicDir, "merge", "-q", "--ff-only", bolt.branch);
    const before = shapeOf(env);
    const run = await integrate(env, PLANNED_BOLT);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/integration merge/i);
    expect(shapeOf(env)).toEqual(before);
    expect(worktreeOf(env.repo, bolt.branch)).toBe(bolt.dir);
  });

  it("regression single-merge-integration#EC-3 integrate run from the bolt worktree exits 3 and nothing is merged", async () => {
    const env = makeTopicEnv();
    const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
    const before = shapeOf(env);
    const run = await integrate(env, PLANNED_BOLT, { cwd: bolt.dir });
    expect(run.code, run.err).toBe(3);
    expect(shapeOf(env)).toEqual(before);
  });

  it("regression single-merge-integration#EC-4 a bolt of another intent exits 3 naming the owning intent", async () => {
    const env = makeTopicEnv({
      files: {
        [boltFileOf(ALIEN_BOLT)]: plannedBoltMd(ALIEN_BOLT, {
          intent: ALIEN_INTENT,
        }),
      },
    });
    const before = shapeOf(env);
    const run = await integrate(env, ALIEN_BOLT);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(ALIEN_INTENT);
    expect(shapeOf(env)).toEqual(before);
  });

  it("single-merge-integration#EC-5 two integrations in a row of independent bolts add two merge commits, one per bolt, and no other commit", async () => {
    const env = makeTopicEnv();
    const first = await completeIsolatedBolt(env, PLANNED_BOLT, {
      keepLog: false,
    });
    const second = await completeIsolatedBolt(env, OTHER_BOLT, {
      keepLog: false,
    });
    const pre = headOf(env.topicDir);
    const one = await integrate(env, PLANNED_BOLT);
    expect(one.code, one.err).toBe(0);
    const two = await integrate(env, OTHER_BOLT);
    expect(two.code, two.err).toBe(0);
    const line = gitSync(
      env.topicDir,
      "rev-list",
      "--first-parent",
      `${pre}..HEAD`,
    ).split("\n");
    expect(line).toHaveLength(2);
    const [secondMerge = "", firstMerge = ""] = line;
    expect(parentsOf(env.topicDir, firstMerge)).toEqual([pre, first.tip]);
    expect(parentsOf(env.topicDir, secondMerge)).toEqual([
      firstMerge,
      second.tip,
    ]);
    expect(trailersOf(env.topicDir, firstMerge)).toBe(
      boltTrailers(PLANNED_BOLT),
    );
    expect(trailersOf(env.topicDir, secondMerge)).toBe(
      boltTrailers(OTHER_BOLT),
    );
    expect(
      gitSync(env.topicDir, "rev-list", "--no-merges", `${pre}..HEAD`)
        .split("\n")
        .sort(),
    ).toEqual([first.tip, second.tip].sort());
  });
});

describe("integration properties", () => {
  const causes = [
    "gate-bolt-worktree",
    "gate-topic-tree",
    "gate-session-bolt",
    "gate-invalid-state",
    "dirty-topic",
    "dirty-bolt",
    "no-changes",
    "from-bolt-worktree",
    "foreign-bolt",
    "conflict",
  ] as const;
  type Cause = (typeof causes)[number];

  // EN: Builds the fixture of a refused integrate; returns where and for which bolt it runs and the expected exit code.
  // RU: Строит фикстуру отклоненного integrate; возвращает, где и для какого болта он запускается, и ожидаемый код.
  async function refused(
    cause: Cause,
  ): Promise<{ env: TopicEnv; id: string; cwd: string; code: number }> {
    const env = makeTopicEnv({
      files: {
        "shared.txt": "base\n",
        [boltFileOf(ALIEN_BOLT)]: plannedBoltMd(ALIEN_BOLT, {
          intent: ALIEN_INTENT,
        }),
      },
    });
    const at = { env, id: PLANNED_BOLT, cwd: env.topicDir, code: 3 };
    switch (cause) {
      case "gate-bolt-worktree":
        await completeIsolatedBolt(env, PLANNED_BOLT, { phase: "locking" });
        return at;
      case "gate-topic-tree":
        await completeIsolatedBolt(env, PLANNED_BOLT);
        writeFiles(env.topicDir, {
          [verifyStatePath(PLANNED_BOLT)]: verifyStateJson(
            PLANNED_BOLT,
            "implementing",
          ),
        });
        commitAll(env.topicDir, "docs(core): record the verify loop");
        return at;
      case "gate-session-bolt":
        await completeIsolatedBolt(env, PLANNED_BOLT);
        await commitSessionBolt(env, OTHER_BOLT, {
          status: "in-progress",
          phase: "verifying",
        });
        return at;
      case "gate-invalid-state":
        await completeIsolatedBolt(env, PLANNED_BOLT, {
          files: {
            ...boltWorkFiles(PLANNED_BOLT),
            [verifyStatePath(PLANNED_BOLT)]: "{ not json\n",
          },
        });
        return at;
      case "dirty-topic":
        await completeIsolatedBolt(env, PLANNED_BOLT);
        writeFiles(env.topicDir, { "scratch.txt": "draft\n" });
        return at;
      case "dirty-bolt": {
        const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
        writeFiles(bolt.dir, { "README.md": "changed\n" });
        return at;
      }
      case "no-changes": {
        const started = await runGitCli(
          env.topicDir,
          ["bolt", "start", PLANNED_BOLT, "--isolated"],
          {},
          env.deps,
        );
        expect(started.code, started.err).toBe(0);
        const dir = worktreeOf(env.repo, `bolt/${PLANNED_BOLT}`) ?? "";
        gitSync(dir, "reset", "-q", "--hard");
        gitSync(dir, "clean", "-fdq");
        return at;
      }
      case "from-bolt-worktree": {
        const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
        return { ...at, cwd: bolt.dir };
      }
      case "foreign-bolt":
        await completeIsolatedBolt(env, PLANNED_BOLT);
        return { ...at, id: ALIEN_BOLT };
      case "conflict":
        await completeIsolatedBolt(env, PLANNED_BOLT, {
          files: { ...boltWorkFiles(PLANNED_BOLT), "shared.txt": "bolt\n" },
        });
        writeFiles(env.topicDir, { "shared.txt": "topic\n" });
        commitAll(env.topicDir, "feat(core): change shared on the topic");
        return { ...at, code: 6 };
    }
  }

  it("single-merge-integration#AC-6 property: any refused integrate leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause", async () => {
    await assertProperty(
      fc.asyncProperty(fc.constantFrom(...causes), async (cause) => {
        const { env, id, cwd, code } = await refused(cause);
        const before = shapeOf(env);
        const run = await integrate(env, id, { cwd });
        expect({ cause, code: run.code }).toEqual({ cause, code });
        expect(shapeOf(env)).toEqual(before);
        expect(mergeHeadOf(env.topicDir)).toBeUndefined();
      }),
      { numRuns: 3, examples: causes.map((cause) => [cause]) },
    );
  }, 240_000);

  it("single-merge-integration#AC-1 property: any successful integration of an isolated bolt grows the first-parent history of the topic by exactly one commit", async () => {
    const scenario = fc.record({
      record: fc.constantFrom("worktree" as const, "topic" as const),
      provider: fc.constantFrom("git" as const, "orca" as const),
      viaContinue: fc.boolean(),
      extra: fc.integer({ min: 0, max: 2 }),
    });
    await assertProperty(
      fc.asyncProperty(scenario, async (item) => {
        const env = makeTopicEnv({
          provider: item.provider,
          files: { "shared.txt": "base\n" },
        });
        const files: Record<string, string> = {
          ...boltWorkFiles(PLANNED_BOLT),
          ...(item.viaContinue ? { "shared.txt": "bolt\n" } : {}),
        };
        for (let index = 0; index < item.extra; index += 1) {
          files[`src/extra-${String(index)}.ts`] =
            `export const n = ${String(index)};\n`;
        }
        const bolt = await completeIsolatedBolt(env, PLANNED_BOLT, {
          files,
          record: item.record,
        });
        if (item.viaContinue) {
          writeFiles(env.topicDir, { "shared.txt": "topic\n" });
          commitAll(env.topicDir, "feat(core): change shared on the topic");
        }
        const pre = headOf(env.topicDir);
        let run: CliRun;
        if (item.viaContinue) {
          const conflict = await integrate(env, PLANNED_BOLT);
          expect(conflict.code, conflict.err).toBe(6);
          try {
            gitSync(
              env.topicDir,
              "merge",
              "--no-ff",
              "--no-commit",
              bolt.branch,
            );
          } catch {
            // EN: The merge stops on the conflict, as the procedure expects. RU: Слияние останавливается на конфликте, как ожидает процедура.
          }
          writeFiles(env.topicDir, { "shared.txt": "resolved\n" });
          gitSync(env.topicDir, "add", "shared.txt");
          run = await integrate(env, PLANNED_BOLT, { extra: ["--continue"] });
        } else {
          run = await integrate(env, PLANNED_BOLT);
        }
        expect(run.code, run.err).toBe(0);
        expect(firstParentCount(env.topicDir, pre)).toBe(1);
        expect(parentsOf(env.topicDir, headOf(env.topicDir))).toEqual([
          pre,
          bolt.tip,
        ]);
      }),
      {
        numRuns: 4,
        examples: [
          [
            {
              record: "worktree",
              provider: "git",
              viaContinue: false,
              extra: 0,
            },
          ],
        ],
      },
    );
  }, 240_000);
});
