// EN: Tests of story status-worktree-sources (AC-1..AC-4, EC-1..EC-5): `aidlc-git status` reads the git blocks from the
// EN: current tree, from every worktree of `git worktree list` and from the work-branch tips, and decides `integrated`
// EN: and `unknown` as the story requires. Temporary repositories with real git, no network.
// RU: Тесты истории status-worktree-sources (AC-1..AC-4, EC-1..EC-5): `aidlc-git status` читает блоки git из текущего
// RU: дерева, из каждого worktree `git worktree list` и из вершин рабочих веток и определяет `integrated` и `unknown`,
// RU: как требует история. Временные репозитории с настоящим git, без сети.
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import { appendGitEvent } from "../state/git-events.js";
import {
  BOLT_ID,
  BOLT_PATH,
  INCEPTION_BRANCH,
  INCEPTION_LOG_PATH,
  INTENT_ID,
  NOW,
  OPERATIONS_BRANCH,
  REQUIREMENTS_PATH,
  TOPIC,
  WORK_BRANCH,
  boltMd,
  commitAll,
  headOf,
  makeWorkEnv,
  parseSingleJson,
  requirementsMd,
  runGitCli,
  type WorkEnv,
  type WorkEnvOptions,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const TWO = "core-two-1a2b3c4d";
const TWO_BRANCH = `${TOPIC}--construction--core-two--${INTENT_ID}`;
const TWO_FILES = {
  [`memory-bank/bolts/${TWO}/bolt.md`]: boltMd(undefined, { id: TWO }),
};

interface BranchJson {
  readonly branch: string;
  readonly worktree: string | null;
  readonly provider: string | null;
  readonly state: string;
}

interface BoltJson extends BranchJson {
  readonly bolt: string;
  readonly base_commit: string | null;
  readonly integrated_commit: string | null;
}

interface IntentJson {
  readonly topic: BranchJson | null;
  readonly inception: BranchJson | null;
  readonly operations: BranchJson | null;
  readonly bolts: BoltJson[];
}

interface StatusRun {
  readonly code: number;
  readonly err: string;
  readonly intent: IntentJson;
  readonly warnings: string[] | undefined;
}

async function statusFrom(cwd: string): Promise<StatusRun> {
  const run = await runGitCli(cwd, ["status", "--intent", INTENT_ID, "--json"]);
  const result = (parseSingleJson(run.out)["result"] ?? {}) as {
    intents?: IntentJson[];
    warnings?: string[];
  };
  return {
    code: run.code,
    err: run.err,
    intent: result.intents?.[0] as IntentJson,
    warnings: result.warnings,
  };
}

const sourceEnv = (options: WorkEnvOptions = {}): WorkEnv =>
  makeWorkEnv({ files: TWO_FILES, changes: false, ...options });

// EN: The second bolt of the fixture in its own worktree; its git block is written but not committed.
// RU: Второй болт фикстуры в собственном worktree; его блок git записан, но не закоммичен.
function addSecondBolt(
  env: WorkEnv,
  block: "uncommitted" | "none",
  base: string = TOPIC,
): string {
  const dir = join(
    env.root,
    `feature-demo--construction--core-two--${INTENT_ID}`,
  );
  gitSync(env.repo, "worktree", "add", "-q", "-b", TWO_BRANCH, dir, base);
  if (block === "uncommitted") {
    writeFileSync(
      join(dir, `memory-bank/bolts/${TWO}/bolt.md`),
      boltMd(
        {
          provider: "git",
          branch: TWO_BRANCH,
          worktree: dir,
          base_commit: env.base,
          integrated_commit: null,
        },
        { id: TWO },
      ),
    );
  }
  return dir;
}

// EN: The operations stage in its own worktree; the stage start has written its git block, which is not committed.
// RU: Стадия operations в собственном worktree; запуск стадии записал ее блок git, он не закоммичен.
function addOperations(env: WorkEnv): string {
  const dir = join(env.root, `feature-demo--operations--${INTENT_ID}`);
  gitSync(
    env.repo,
    "worktree",
    "add",
    "-q",
    "-b",
    OPERATIONS_BRANCH,
    dir,
    TOPIC,
  );
  writeFileSync(
    join(dir, REQUIREMENTS_PATH),
    requirementsMd({
      topic_branch: TOPIC,
      base_branch: "dev",
      topic_worktree: env.topicDir,
      inception_branch: INCEPTION_BRANCH,
      inception_worktree: env.inceptionDir,
      operations_branch: OPERATIONS_BRANCH,
      operations_worktree: dir,
      provider: "git",
      operations_provider: "git",
    }),
  );
  return dir;
}

const boltBlock = (
  env: WorkEnv,
  extra: Record<string, string | null> = {},
): Record<string, string | null> => ({
  provider: "git",
  branch: WORK_BRANCH,
  worktree: env.workDir,
  base_commit: env.base,
  integrated_commit: null,
  ...extra,
});

describe("status sources", () => {
  it("status-worktree-sources AC-1 every bolt and stage work branch with an uncommitted git block in its own worktree is listed from the topic worktree", async () => {
    const env = sourceEnv({ block: "uncommitted" });
    const twoDir = addSecondBolt(env, "uncommitted");
    const operationsDir = addOperations(env);
    const { code, err, intent } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect(intent.topic).toMatchObject({
      branch: TOPIC,
      worktree: env.topicDir,
      provider: "git",
      state: "unmerged",
    });
    expect(intent.inception).toMatchObject({
      branch: INCEPTION_BRANCH,
      worktree: env.inceptionDir,
      provider: "git",
      state: "unmerged",
    });
    expect(intent.operations).toMatchObject({
      branch: OPERATIONS_BRANCH,
      worktree: operationsDir,
      provider: "git",
      state: "unmerged",
    });
    expect(intent.bolts.map((item) => item.bolt)).toEqual([TWO, BOLT_ID]);
    expect(intent.bolts[0]).toMatchObject({
      provider: "git",
      branch: TWO_BRANCH,
      worktree: twoDir,
      base_commit: env.base,
      integrated_commit: null,
      state: "unmerged",
    });
    expect(intent.bolts[1]).toMatchObject({
      provider: "git",
      branch: WORK_BRANCH,
      worktree: env.workDir,
      base_commit: env.base,
      integrated_commit: null,
      state: "unmerged",
    });
  });

  it("status-worktree-sources AC-1 the text output has a line per work branch with its state, provider, branch and worktree", async () => {
    const env = sourceEnv({ block: "uncommitted" });
    const operationsDir = addOperations(env);
    const run = await runGitCli(env.topicDir, [
      "status",
      "--intent",
      INTENT_ID,
    ]);
    expect(run.code, run.err).toBe(0);
    const line = (needle: string): string =>
      run.out.split("\n").find((item) => item.includes(needle)) ?? "";
    expect(line(BOLT_ID)).toContain("unmerged");
    expect(line(BOLT_ID)).toContain(env.workDir);
    expect(line(OPERATIONS_BRANCH)).toContain(operationsDir);
    expect(line(OPERATIONS_BRANCH)).toContain("git");
  });

  it("status-worktree-sources AC-2 a work branch whose bolt.md has no git.branch anywhere is still reported with the worktree found through git worktree list", async () => {
    const env = sourceEnv({ block: "none" });
    const { code, err, intent } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    const entry = intent.bolts.find((item) => item.bolt === BOLT_ID);
    expect(entry).toMatchObject({
      branch: WORK_BRANCH,
      worktree: env.workDir,
      state: "unmerged",
    });
  });

  it("status-worktree-sources AC-4 a bolt integrated by aidlc-git integrate is integrated by its recorded integrated_commit, a branch contained by ancestry alone is not", async () => {
    const env = sourceEnv({ block: "committed" });
    addSecondBolt(env, "uncommitted");
    gitSync(
      env.topicDir,
      "merge",
      "-q",
      "--no-ff",
      "-m",
      "merge(x): y",
      WORK_BRANCH,
    );
    const merge = headOf(env.topicDir);
    writeFileSync(
      join(env.topicDir, BOLT_PATH),
      boltMd(boltBlock(env, { integrated_commit: merge })),
    );
    commitAll(env.topicDir, "record the integration");
    gitSync(env.repo, "worktree", "remove", "--force", env.workDir);
    gitSync(env.repo, "branch", "-D", WORK_BRANCH);
    const { code, err, intent } = await statusFrom(env.repo);
    expect(code, err).toBe(0);
    expect(intent.bolts.find((item) => item.bolt === BOLT_ID)).toMatchObject({
      branch: WORK_BRANCH,
      integrated_commit: merge,
      state: "integrated",
    });
    expect(
      gitSync(env.repo, "merge-base", "--is-ancestor", TWO_BRANCH, TOPIC),
    ).toBe("");
    expect(intent.bolts.find((item) => item.bolt === TWO)).toMatchObject({
      integrated_commit: null,
      state: "unmerged",
    });
  });

  it("status-worktree-sources AC-4 a recorded integrated_commit decides although the work branch is still present and not merged", async () => {
    const env = sourceEnv({ block: "committed" });
    writeFileSync(
      join(env.workDir, BOLT_PATH),
      boltMd(boltBlock(env, { integrated_commit: env.preMerge })),
    );
    const { code, err, intent } = await statusFrom(env.repo);
    expect(code, err).toBe(0);
    expect(intent.bolts.find((item) => item.bolt === BOLT_ID)).toMatchObject({
      integrated_commit: env.preMerge,
      state: "integrated",
    });
  });
});

describe("status unknown", () => {
  // EN: The root commit is the common parent of every branch; once its object is missing no revision walk through a
  // EN: branch with own commits can complete, while the refs and the trees of the tips stay readable.
  // RU: Корневой коммит - общий родитель всех веток; без его объекта обход ревизий через ветку с собственными
  // RU: коммитами невозможен, а ссылки и деревья вершин остаются читаемыми.
  function corruptHistory(env: WorkEnv): void {
    writeFiles(env.topicDir, { "topic.txt": "topic\n" });
    commitAll(env.topicDir, "topic change");
    const root = gitSync(env.repo, "rev-list", "--max-parents=0", TOPIC);
    rmSync(join(env.repo, ".git", "objects", root.slice(0, 2), root.slice(2)), {
      force: true,
    });
  }

  it("status-worktree-sources AC-3 a recorded branch for which git rev-list fails has the state unknown with a warning naming the branch, not unmerged", async () => {
    const env = makeWorkEnv();
    corruptHistory(env);
    const { code, err, intent, warnings } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect(intent.inception?.state).toBe("unknown");
    expect(
      (warnings ?? []).some((text) => text.includes(INCEPTION_BRANCH)),
    ).toBe(true);
    expect(err).toContain(INCEPTION_BRANCH);
  });

  it("status-worktree-sources EC-1 a missing remote base makes the topic entry unknown with a warning naming the target, never unmerged", async () => {
    const env = makeWorkEnv();
    gitSync(env.repo, "update-ref", "-d", "refs/remotes/origin/dev");
    const { code, err, intent, warnings } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect(intent.topic?.state).toBe("unknown");
    expect((warnings ?? []).some((text) => text.includes("origin/dev"))).toBe(
      true,
    );
  });

  it("status-worktree-sources EC-1 a missing topic branch makes a stage entry unknown with a warning naming the topic branch", async () => {
    const env = makeWorkEnv();
    gitSync(env.repo, "worktree", "remove", "--force", env.topicDir);
    gitSync(env.repo, "branch", "-D", TOPIC);
    const { code, err, intent, warnings } = await statusFrom(env.repo);
    expect(code, err).toBe(0);
    expect(intent.inception?.state).toBe("unknown");
    expect((warnings ?? []).some((text) => text.includes(TOPIC))).toBe(true);
  });

  it("status-worktree-sources EC-5 the warnings of the JSON result are strings and all of them are also written to stderr", async () => {
    const env = makeWorkEnv();
    gitSync(env.repo, "update-ref", "-d", "refs/remotes/origin/dev");
    const { warnings, err } = await statusFrom(env.topicDir);
    expect(Array.isArray(warnings)).toBe(true);
    expect((warnings ?? []).length).toBeGreaterThan(0);
    for (const text of warnings ?? []) {
      expect(typeof text).toBe("string");
      expect(err).toContain(text);
    }
  });

  it("status-worktree-sources EC-5 a status without problems has an empty warnings array and writes no warning", async () => {
    const env = sourceEnv({ block: "uncommitted" });
    const { code, err, warnings } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect(warnings).toEqual([]);
    expect(err).toBe("");
  });
});

describe("status merge state of a stage", () => {
  it("status-worktree-sources EC-2 a branch without own commits whose start commit was merged into another branch that reached the topic is unmerged, not integrated", async () => {
    const env = makeWorkEnv({ changes: false, block: "none" });
    writeFiles(env.topicDir, { "topic.txt": "topic\n" });
    const start = commitAll(env.topicDir, "topic change");
    gitSync(env.inceptionDir, "reset", "-q", "--hard", TOPIC);
    expect(headOf(env.inceptionDir)).toBe(start);
    const tree = gitSync(env.repo, "rev-parse", `${start}^{tree}`);
    const other = gitSync(
      env.repo,
      "commit-tree",
      tree,
      "-p",
      env.base,
      "-m",
      "other branch",
    );
    const merge = gitSync(
      env.repo,
      "commit-tree",
      tree,
      "-p",
      other,
      "-p",
      start,
      "-m",
      "merge of the start commit into the other branch",
    );
    gitSync(env.topicDir, "merge", "-q", "--ff-only", merge);
    // EN: The start commit of the branch is recorded by the git event of its creation.
    // RU: Начальный коммит ветки записан событием git ее создания.
    await appendGitEvent(join(env.topicDir, INCEPTION_LOG_PATH), {
      timestamp: NOW,
      event: "branch-created",
      branch: INCEPTION_BRANCH,
      worktree: env.inceptionDir,
      commit: start,
    });
    const { code, err, intent } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect(intent.inception?.state).toBe("unmerged");
  });

  it("status-worktree-sources EC-2 a stage entry with a recorded <stage>_integrated_commit is integrated", async () => {
    const env = makeWorkEnv();
    writeFileSync(
      join(env.topicDir, REQUIREMENTS_PATH),
      requirementsMd({
        topic_branch: TOPIC,
        base_branch: "dev",
        topic_worktree: env.topicDir,
        inception_branch: INCEPTION_BRANCH,
        inception_worktree: env.inceptionDir,
        inception_integrated_commit: env.preMerge,
        operations_branch: null,
        provider: "git",
      }),
    );
    const { code, err, intent } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect(intent.inception).toMatchObject({
      branch: INCEPTION_BRANCH,
      state: "integrated",
    });
  });
});

describe("status record precedence", () => {
  it("status-worktree-sources EC-3 the record of the current tree wins over the record of a worktree and over the tip", async () => {
    const env = sourceEnv({ block: "committed" });
    writeFileSync(
      join(env.workDir, BOLT_PATH),
      boltMd(boltBlock(env, { provider: "git" })),
    );
    writeFileSync(
      join(env.topicDir, BOLT_PATH),
      boltMd(boltBlock(env, { provider: "orca" })),
    );
    const { code, err, intent, warnings } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect(intent.bolts.find((item) => item.bolt === BOLT_ID)).toMatchObject({
      provider: "orca",
      branch: WORK_BRANCH,
    });
    expect(warnings).toEqual([]);
  });

  it("status-worktree-sources EC-3 the record of a worktree wins over the record of the branch tip", async () => {
    const env = sourceEnv({ block: "committed" });
    writeFileSync(
      join(env.workDir, BOLT_PATH),
      boltMd(boltBlock(env, { provider: "orca" })),
    );
    const { code, err, intent } = await statusFrom(env.repo);
    expect(code, err).toBe(0);
    expect(intent.bolts.find((item) => item.bolt === BOLT_ID)).toMatchObject({
      provider: "orca",
      worktree: env.workDir,
    });
  });

  it("status-worktree-sources EC-3 a non-null integrated_commit of any source counts although the record of the current tree has none", async () => {
    const env = sourceEnv({ block: "committed" });
    writeFileSync(
      join(env.topicDir, BOLT_PATH),
      boltMd(boltBlock(env, { integrated_commit: null })),
    );
    writeFileSync(
      join(env.workDir, BOLT_PATH),
      boltMd(boltBlock(env, { integrated_commit: env.preMerge })),
    );
    const { code, err, intent } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect(intent.bolts.find((item) => item.bolt === BOLT_ID)).toMatchObject({
      integrated_commit: env.preMerge,
      state: "integrated",
    });
  });
});

describe("status unreadable sources", () => {
  const BROKEN = "---\nid: [unclosed\n---\n";

  it("status-worktree-sources EC-4 a bolt.md that cannot be parsed in a worktree gives a warning naming the worktree and the other bolts are still reported", async () => {
    const env = sourceEnv({ block: "none" });
    addSecondBolt(env, "uncommitted");
    writeFileSync(join(env.workDir, BOLT_PATH), BROKEN);
    const { code, err, intent, warnings } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect((warnings ?? []).some((text) => text.includes(env.workDir))).toBe(
      true,
    );
    expect(intent.bolts.find((item) => item.bolt === TWO)).toMatchObject({
      branch: TWO_BRANCH,
      state: "unmerged",
    });
    expect(err).toContain(env.workDir);
  });

  it("status-worktree-sources EC-4 a bolt.md that cannot be parsed at a branch tip gives a warning naming the branch and the other bolts are still reported", async () => {
    const env = sourceEnv({ block: "none" });
    addSecondBolt(env, "uncommitted");
    writeFileSync(join(env.workDir, BOLT_PATH), BROKEN);
    commitAll(env.workDir, "broken record");
    gitSync(env.repo, "worktree", "remove", "--force", env.workDir);
    const { code, err, intent, warnings } = await statusFrom(env.topicDir);
    expect(code, err).toBe(0);
    expect((warnings ?? []).some((text) => text.includes(WORK_BRANCH))).toBe(
      true,
    );
    expect(intent.bolts.find((item) => item.bolt === TWO)).toMatchObject({
      branch: TWO_BRANCH,
      state: "unmerged",
    });
  });
});
