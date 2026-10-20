// EN: Tests of story integration-conflict-on-topic (AC-1..AC-6, EC-1..EC-4): a conflicting integration is aborted with
// EN: exit 6 and the procedure of the resolution on the topic branch, and `integrate --continue` commits the resolved
// EN: merge in progress as the one integration merge with the trailers. Temporary repositories with real git.
// RU: Тесты истории integration-conflict-on-topic (AC-1..AC-6, EC-1..EC-4): конфликтующая интеграция отменяется с кодом
// RU: 6 и процедурой разрешения в ветке topic, а `integrate --continue` коммитит разрешенное незавершенное слияние как
// RU: единственное слияние интеграции с трейлерами. Временные репозитории с настоящим git.
import { existsSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import { loadGitConfig } from "../config/config.js";
import { validateCommitMessage } from "../rules/commit-message.js";
import {
  INTENT_ID,
  PLANNED_BOLT,
  TOPIC_X,
  assertProperty,
  boltRefs,
  boltTrailers,
  boltWorkFiles,
  commitAll,
  commitMessage,
  commitSessionBolt,
  completeIsolatedBolt,
  firstParentCount,
  hasBranch,
  headOf,
  makeTopicEnv,
  mergeHeadOf,
  parentsOf,
  porcelain,
  runGitCli,
  trailersOf,
  worktreeOf,
  type CliRun,
  type IsolatedBolt,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

interface ConflictEnv {
  readonly env: TopicEnv;
  readonly bolt: IsolatedBolt;
  /** EN: Topic tip before any merge. RU: Вершина topic до любого слияния. */
  readonly pre: string;
}

// EN: A complete isolated bolt and a topic commit that change `shared.txt` differently, so the integration conflicts.
// RU: Завершенный изолированный болт и коммит topic, по-разному меняющие `shared.txt`, поэтому интеграция конфликтует.
async function conflictEnv(phase?: string): Promise<ConflictEnv> {
  const env = makeTopicEnv({ files: { "shared.txt": "base\n" } });
  const bolt = await completeIsolatedBolt(env, PLANNED_BOLT, {
    files: { ...boltWorkFiles(PLANNED_BOLT), "shared.txt": "bolt\n" },
    ...(phase === undefined ? {} : { phase }),
  });
  writeFiles(env.topicDir, { "shared.txt": "topic\n" });
  const pre = commitAll(env.topicDir, "feat(core): change shared on the topic");
  return { env, bolt, pre };
}

function integrate(
  env: TopicEnv,
  extra: readonly string[] = [],
  id: string = PLANNED_BOLT,
): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["integrate", "--intent", INTENT_ID, "--bolt", id, ...extra],
    {},
    env.deps,
  );
}

// EN: Starts the manual merge of the procedure; the merge stops on the conflict.
// RU: Начинает ручное слияние процедуры; слияние останавливается на конфликте.
function startMerge(dir: string, branch: string): void {
  try {
    gitSync(dir, "merge", "--no-ff", "--no-commit", branch);
  } catch {
    // EN: A conflicting merge exits non-zero and stays in progress. RU: Конфликтующее слияние завершается с ненулевым кодом и остается незавершенным.
  }
}

// EN: Starts the manual merge and resolves `shared.txt` in the index.
// RU: Начинает ручное слияние и разрешает `shared.txt` в индексе.
function resolvedMerge(ctx: ConflictEnv): void {
  startMerge(ctx.env.topicDir, ctx.bolt.branch);
  writeFiles(ctx.env.topicDir, { "shared.txt": "resolved\n" });
  gitSync(ctx.env.topicDir, "add", "shared.txt");
}

// EN: Starts a merge of another branch `side` with its own commit, so `MERGE_HEAD` is not the tip of the bolt branch.
// RU: Начинает слияние другой ветки `side` с собственным коммитом, поэтому `MERGE_HEAD` - не вершина ветки болта.
function sideMerge(ctx: ConflictEnv): void {
  const side = `${ctx.env.root}/side`;
  gitSync(ctx.env.repo, "worktree", "add", "-q", "-b", "side", side, ctx.pre);
  writeFiles(side, { "side.txt": "side\n" });
  commitAll(side, "feat(core): side work");
  startMerge(ctx.env.topicDir, "side");
  expect(mergeHeadOf(ctx.env.topicDir)).toBe(headOf(side));
}

function shapeOf(ctx: ConflictEnv): Record<string, unknown> {
  return {
    topic: gitSync(ctx.env.repo, "rev-parse", `refs/heads/${TOPIC_X}`),
    bolts: boltRefs(ctx.env.repo),
    status: porcelain(ctx.env.topicDir),
    mergeHead: mergeHeadOf(ctx.env.topicDir),
    worktree: existsSync(ctx.bolt.dir),
  };
}

describe("a conflicting integration", () => {
  it("regression integration-conflict-on-topic#AC-1 integrate exits 6, the topic worktree is clean on the pre-merge commit and bolt/<bolt-id> and its worktree are kept", async () => {
    const ctx = await conflictEnv();
    const run = await integrate(ctx.env);
    expect(run.code, run.err).toBe(6);
    expect(porcelain(ctx.env.topicDir)).toBe("");
    expect(headOf(ctx.env.topicDir)).toBe(ctx.pre);
    expect(mergeHeadOf(ctx.env.topicDir)).toBeUndefined();
    expect(gitSync(ctx.env.repo, "rev-parse", ctx.bolt.branch)).toBe(
      ctx.bolt.tip,
    );
    expect(worktreeOf(ctx.env.repo, ctx.bolt.branch)).toBe(ctx.bolt.dir);
  });

  it("integration-conflict-on-topic#AC-2 the output lists the conflicting files and the resolution procedure on the topic branch ending with integrate --continue, and never tells to merge the topic into the bolt branch", async () => {
    const ctx = await conflictEnv();
    const run = await integrate(ctx.env);
    expect(run.code, run.err).toBe(6);
    const text = run.out + run.err;
    expect(text).toContain("shared.txt");
    expect(text).toContain(
      `git merge --no-ff --no-commit bolt/${PLANNED_BOLT}`,
    );
    expect(text).toContain("git add");
    expect(text).toContain(
      `aidlc-git integrate --intent ${INTENT_ID} --bolt ${PLANNED_BOLT} --continue`,
    );
    expect(text).not.toMatch(new RegExp(`git merge[^\\n]*${TOPIC_X}`));
    expect(text).not.toMatch(/into (the )?bolt/i);
  });
});

describe("integrate --continue", () => {
  it("integration-conflict-on-topic#AC-3 a resolved merge in progress of bolt/<bolt-id> is committed as the integration merge with the trailers, the topic gains one first-parent commit and the bolt branch and worktree are removed", async () => {
    const ctx = await conflictEnv();
    resolvedMerge(ctx);
    expect(mergeHeadOf(ctx.env.topicDir)).toBe(ctx.bolt.tip);
    const run = await integrate(ctx.env, ["--continue"]);
    expect(run.code, run.err).toBe(0);
    expect(firstParentCount(ctx.env.topicDir, ctx.pre)).toBe(1);
    const head = headOf(ctx.env.topicDir);
    expect(parentsOf(ctx.env.topicDir, head)).toEqual([ctx.pre, ctx.bolt.tip]);
    expect(gitSync(ctx.env.topicDir, "log", "-1", "--format=%s")).toBe(
      `merge(${INTENT_ID}): integrate bolt ${PLANNED_BOLT}`,
    );
    expect(trailersOf(ctx.env.topicDir)).toBe(boltTrailers(PLANNED_BOLT));
    expect(gitSync(ctx.env.topicDir, "show", "HEAD:shared.txt")).toBe(
      "resolved",
    );
    expect(mergeHeadOf(ctx.env.topicDir)).toBeUndefined();
    expect(porcelain(ctx.env.topicDir)).toBe("");
    expect(hasBranch(ctx.env.repo, ctx.bolt.branch)).toBe(false);
    expect(existsSync(ctx.bolt.dir)).toBe(false);
  });

  it.each([
    {
      label: "no merge in progress",
      arrange: () => undefined,
      named: /merge/i,
    },
    {
      label: "a MERGE_HEAD that is not the tip of bolt/<bolt-id>",
      arrange: (ctx: ConflictEnv) => {
        sideMerge(ctx);
      },
      named: new RegExp(`bolt/${PLANNED_BOLT}`),
    },
    {
      label: "unmerged paths",
      arrange: (ctx: ConflictEnv) => {
        startMerge(ctx.env.topicDir, ctx.bolt.branch);
      },
      named: /shared\.txt/,
    },
  ])(
    "integration-conflict-on-topic#AC-4 --continue with $label exits 3 naming the reason and nothing is committed or removed",
    async ({ arrange, named }) => {
      const ctx = await conflictEnv();
      arrange(ctx);
      const before = shapeOf(ctx);
      const run = await integrate(ctx.env, ["--continue"]);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toMatch(named);
      expect(shapeOf(ctx)).toEqual(before);
    },
  );

  it("integration-conflict-on-topic#AC-5 integrate of a bolt whose gate phase is not complete or aborted exits 3 saying conflicts are resolved after the bolt is complete", async () => {
    const ctx = await conflictEnv("verifying");
    const before = shapeOf(ctx);
    const run = await integrate(ctx.env);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(PLANNED_BOLT);
    expect(run.err).toContain("verifying");
    expect(run.err).toMatch(/complete/i);
    expect(shapeOf(ctx)).toEqual(before);
  });

  it("integration-conflict-on-topic#AC-5 integrate --continue of a bolt whose gate phase is active exits 3 and leaves the merge in progress untouched", async () => {
    const ctx = await conflictEnv("implementing");
    resolvedMerge(ctx);
    const before = shapeOf(ctx);
    const index = gitSync(ctx.env.topicDir, "ls-files", "-s");
    const run = await integrate(ctx.env, ["--continue"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("implementing");
    expect(run.err).toMatch(/complete/i);
    expect(shapeOf(ctx)).toEqual(before);
    expect(mergeHeadOf(ctx.env.topicDir)).toBe(ctx.bolt.tip);
    expect(gitSync(ctx.env.topicDir, "ls-files", "-s")).toBe(index);
  });

  it("integration-conflict-on-topic#AC-6 a resolution that adds files outside the bolt changes is committed with a body listing the paths of the merge result against the first parent and the message passes the commit rules", async () => {
    const ctx = await conflictEnv();
    resolvedMerge(ctx);
    writeFiles(ctx.env.topicDir, { "src/glue.ts": "export const glue = 1;\n" });
    gitSync(ctx.env.topicDir, "add", "src/glue.ts");
    const run = await integrate(ctx.env, ["--continue"]);
    expect(run.code, run.err).toBe(0);
    const message = commitMessage(ctx.env.topicDir);
    const listed = message
      .split("\n")
      .filter((line) => line.startsWith("  "))
      .map((line) => line.trim())
      .sort();
    const expected = gitSync(
      ctx.env.topicDir,
      "diff",
      "--name-status",
      "--no-renames",
      "HEAD^1",
      "HEAD",
    )
      .split("\n")
      .map((line) => line.replace("\t", " "))
      .sort();
    expect(expected).toContain("A src/glue.ts");
    expect(listed).toEqual(expected);
    const config = await loadGitConfig(ctx.env.topicDir);
    expect(validateCommitMessage(message, config)).toEqual({
      ok: true,
      problems: [],
    });
  });
});

describe("integrate --continue edge cases", () => {
  it("integration-conflict-on-topic#EC-1 a manual merge committed with plain git commit makes a rerun of integrate exit 3 telling to reset the merge commit and use --continue", async () => {
    const ctx = await conflictEnv();
    resolvedMerge(ctx);
    gitSync(ctx.env.topicDir, "commit", "-q", "--no-edit");
    const manual = headOf(ctx.env.topicDir);
    const before = shapeOf(ctx);
    const run = await integrate(ctx.env);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("--continue");
    expect(run.err).toMatch(/reset/i);
    expect(shapeOf(ctx)).toEqual(before);
    expect(headOf(ctx.env.topicDir)).toBe(manual);
  });

  it("integration-conflict-on-topic#EC-2 a resolution with further code changes is committed as staged without running any verification", async () => {
    const ctx = await conflictEnv();
    resolvedMerge(ctx);
    writeFiles(ctx.env.topicDir, {
      [`src/${PLANNED_BOLT}.ts`]: "export const value = 2;\n",
    });
    gitSync(ctx.env.topicDir, "add", `src/${PLANNED_BOLT}.ts`);
    const run = await integrate(ctx.env, ["--continue"]);
    expect(run.code, run.err).toBe(0);
    expect(
      gitSync(ctx.env.topicDir, "show", `HEAD:src/${PLANNED_BOLT}.ts`),
    ).toBe("export const value = 2;");
    expect(firstParentCount(ctx.env.topicDir, ctx.pre)).toBe(1);
  });

  it("integration-conflict-on-topic#EC-3 --continue for a session bolt exits 2 saying session bolts have no merge", async () => {
    const env = makeTopicEnv();
    const done = await commitSessionBolt(env, PLANNED_BOLT);
    const run = await integrate(env, ["--continue"]);
    expect(run.code, run.err).toBe(2);
    expect(run.err).toMatch(/session/i);
    expect(headOf(env.topicDir)).toBe(done);
  });

  it("integration-conflict-on-topic#EC-4 unrelated uncommitted changes of the topic worktree besides the merge exit 3 listing them and nothing is committed", async () => {
    const ctx = await conflictEnv();
    resolvedMerge(ctx);
    writeFiles(ctx.env.topicDir, {
      "notes.txt": "draft\n",
      "README.md": "edited\n",
    });
    const before = shapeOf(ctx);
    const run = await integrate(ctx.env, ["--continue"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("notes.txt");
    expect(run.err).toContain("README.md");
    expect(shapeOf(ctx)).toEqual(before);
  });

  it("integration-conflict-on-topic#AC-4 property: any refused integrate --continue leaves the topic HEAD, the bolt refs, the status and the merge in progress of the topic worktree unchanged", async () => {
    const causes = [
      "gate-active",
      "no-merge",
      "unmerged-paths",
      "unrelated-change",
      "wrong-merge-head",
    ] as const;
    await assertProperty(
      fc.asyncProperty(fc.constantFrom(...causes), async (cause) => {
        const ctx = await conflictEnv(
          cause === "gate-active" ? "triaging" : undefined,
        );
        if (cause === "gate-active" || cause === "unrelated-change") {
          resolvedMerge(ctx);
        }
        if (cause === "unrelated-change") {
          writeFiles(ctx.env.topicDir, { "notes.txt": "draft\n" });
        }
        if (cause === "unmerged-paths") {
          startMerge(ctx.env.topicDir, ctx.bolt.branch);
        }
        if (cause === "wrong-merge-head") {
          sideMerge(ctx);
        }
        const before = shapeOf(ctx);
        const run = await integrate(ctx.env, ["--continue"]);
        expect({ cause, code: run.code }).toEqual({ cause, code: 3 });
        expect(shapeOf(ctx)).toEqual(before);
      }),
      { numRuns: 2, examples: causes.map((cause) => [cause]) },
    );
  }, 240_000);
});
