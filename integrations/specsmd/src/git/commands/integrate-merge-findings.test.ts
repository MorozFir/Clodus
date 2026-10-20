// EN: Tests of stories single-merge-integration (AC-2) and integration-conflict-on-topic (AC-3, AC-4) for findings
// EN: f-cdff0a52bd65, f-476c9280d206, f-a6ceac78dc14 and f-2c04d7a3c7ad: the integration merge keeps its trailers
// EN: parseable under `merge.log`, `integrate --continue` accepts only a merge in progress of exactly the bolt tip,
// EN: refuses in `bolt_integration: pr` mode and names the missing merge. Temporary repositories with real git.
// RU: Тесты историй single-merge-integration (AC-2) и integration-conflict-on-topic (AC-3, AC-4) для замечаний
// RU: f-cdff0a52bd65, f-476c9280d206, f-a6ceac78dc14 и f-2c04d7a3c7ad: слияние интеграции сохраняет разбираемые
// RU: трейлеры при `merge.log`, `integrate --continue` принимает только незавершенное слияние ровно вершины болта,
// RU: отказывает в режиме `bolt_integration: pr` и называет отсутствующее слияние. Временные репозитории с git.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  PLANNED_BOLT,
  TOPIC_X,
  boltRefs,
  boltTrailers,
  boltWorkFiles,
  commitAll,
  completeIsolatedBolt,
  hasBranch,
  headOf,
  makeTopicEnv,
  mergeHeadOf,
  porcelain,
  runGitCli,
  trailersOf,
  type CliRun,
  type IsolatedBolt,
  type TopicEnv,
  type TopicEnvOptions,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

function integrate(
  env: TopicEnv,
  extra: readonly string[] = [],
): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["integrate", "--intent", INTENT_ID, "--bolt", PLANNED_BOLT, ...extra],
    {},
    env.deps,
  );
}

// EN: Every line of `MERGE_HEAD` of a work tree; empty when no merge is in progress.
// RU: Все строки `MERGE_HEAD` рабочего дерева; пусто, если слияние не выполняется.
function mergeHeads(dir: string): string[] {
  const file = resolve(
    dir,
    gitSync(dir, "rev-parse", "--git-path", "MERGE_HEAD"),
  );
  return existsSync(file)
    ? readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => line !== "")
    : [];
}

interface Ctx {
  readonly env: TopicEnv;
  readonly bolt: IsolatedBolt;
  readonly pre: string;
}

function shapeOf(ctx: Ctx): Record<string, unknown> {
  return {
    topic: gitSync(ctx.env.repo, "rev-parse", `refs/heads/${TOPIC_X}`),
    bolts: boltRefs(ctx.env.repo),
    status: porcelain(ctx.env.topicDir),
    mergeHeads: mergeHeads(ctx.env.topicDir),
    worktree: existsSync(ctx.bolt.dir),
  };
}

// EN: A complete isolated bolt and a topic commit that change `shared.txt` differently, so the integration conflicts.
// RU: Завершенный изолированный болт и коммит topic, по-разному меняющие `shared.txt`, поэтому интеграция конфликтует.
async function conflictEnv(options: TopicEnvOptions = {}): Promise<Ctx> {
  const env = makeTopicEnv({ ...options, files: { "shared.txt": "base\n" } });
  const bolt = await completeIsolatedBolt(env, PLANNED_BOLT, {
    files: { ...boltWorkFiles(PLANNED_BOLT), "shared.txt": "bolt\n" },
  });
  writeFiles(env.topicDir, { "shared.txt": "topic\n" });
  const pre = commitAll(env.topicDir, "feat(core): change shared on the topic");
  return { env, bolt, pre };
}

// EN: Starts the manual merge of the bolt branch in the topic worktree and resolves `shared.txt` in the index.
// RU: Начинает ручное слияние ветки болта в worktree topic и разрешает `shared.txt` в индексе.
function resolvedMerge(ctx: Ctx): void {
  try {
    gitSync(
      ctx.env.topicDir,
      "merge",
      "--no-ff",
      "--no-commit",
      ctx.bolt.branch,
    );
  } catch {
    // EN: The conflicting merge exits non-zero and stays in progress. RU: Конфликтующее слияние завершается с ненулевым кодом и остается незавершенным.
  }
  writeFiles(ctx.env.topicDir, { "shared.txt": "resolved\n" });
  gitSync(ctx.env.topicDir, "add", "shared.txt");
  expect(mergeHeadOf(ctx.env.topicDir)).toBe(ctx.bolt.tip);
}

describe("integration merge message under merge.log", () => {
  it.each(["true", "20"])(
    "single-merge-integration#AC-2 f-cdff0a52bd65 with merge.log %s in the repository config the merge commit keeps exactly the trailers Bolt and Intent for git interpret-trailers --parse",
    async (value) => {
      const env = makeTopicEnv();
      await completeIsolatedBolt(env, PLANNED_BOLT);
      gitSync(env.repo, "config", "merge.log", value);
      const run = await integrate(env);
      expect(run.code, run.err).toBe(0);
      expect(gitSync(env.topicDir, "log", "-1", "--format=%s")).toBe(
        `merge(${INTENT_ID}): integrate bolt ${PLANNED_BOLT}`,
      );
      expect(trailersOf(env.topicDir)).toBe(boltTrailers(PLANNED_BOLT));
    },
  );
});

describe("integrate --continue and the merge in progress", () => {
  it("integration-conflict-on-topic#AC-4 f-476c9280d206 --continue with a MERGE_HEAD of two commits, the bolt tip first, exits 3 and nothing is committed or removed", async () => {
    const env = makeTopicEnv();
    const bolt = await completeIsolatedBolt(env, PLANNED_BOLT);
    const side = `${env.root}/side`;
    gitSync(env.repo, "worktree", "add", "-q", "-b", "side", side, env.tip);
    writeFiles(side, { "side.txt": "side\n" });
    const sideTip = commitAll(side, "feat(core): side work");
    const pre = headOf(env.topicDir);
    gitSync(
      env.topicDir,
      "merge",
      "--no-ff",
      "--no-commit",
      bolt.branch,
      "side",
    );
    const ctx: Ctx = { env, bolt, pre };
    // EN: Precondition: an octopus merge is in progress with both heads. RU: Предусловие: идет octopus-слияние обеих вершин.
    expect(mergeHeads(env.topicDir)).toEqual([bolt.tip, sideTip]);
    const before = shapeOf(ctx);
    const run = await integrate(env, ["--continue"]);
    expect(run.code, run.err).toBe(3);
    expect(shapeOf(ctx)).toEqual(before);
    expect(headOf(env.topicDir)).toBe(ctx.pre);
    expect(hasBranch(env.repo, bolt.branch)).toBe(true);
  });

  it("integration-conflict-on-topic#AC-4 f-2c04d7a3c7ad --continue without a merge in progress exits 3 saying that no merge is in progress", async () => {
    const ctx = await conflictEnv();
    const before = shapeOf(ctx);
    const run = await integrate(ctx.env, ["--continue"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/no merge is in progress/i);
    expect(shapeOf(ctx)).toEqual(before);
  });
});

describe("integrate --continue in pr mode", () => {
  it("integration-conflict-on-topic#AC-3 f-a6ceac78dc14 with bolt_integration pr, --continue of a resolved merge in progress exits 3 and nothing is committed or removed", async () => {
    const ctx = await conflictEnv({ configExtra: ["bolt_integration: pr"] });
    resolvedMerge(ctx);
    const before = shapeOf(ctx);
    const run = await integrate(ctx.env, ["--continue"]);
    expect(run.code, run.err).toBe(3);
    expect(shapeOf(ctx)).toEqual(before);
    expect(headOf(ctx.env.topicDir)).toBe(ctx.pre);
    expect(hasBranch(ctx.env.repo, ctx.bolt.branch)).toBe(true);
    expect(existsSync(ctx.bolt.dir)).toBe(true);
  });
});
