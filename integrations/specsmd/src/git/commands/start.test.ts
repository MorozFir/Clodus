// EN: Tests of story start-stage-and-bolt-branches (bolt start) and of the provider fallback and ref-name criteria that
// EN: the start commands carry (worktree-provider-orca-git AC-3, AC-4, follow-up-worktrees AC-1, AC-5), for an isolated
// EN: bolt (`bolt start --isolated`, branch `bolt/<bolt-id>`) of an intent whose block still has the old keys. The
// EN: commands run in process through `runGitCli` on temporary repositories with a bare local remote; Orca is `FakeOrca`.
// RU: Тесты истории start-stage-and-bolt-branches (bolt start) и критериев перехода провайдера и имен ссылок, которые
// RU: несут команды start (worktree-provider-orca-git AC-3, AC-4, follow-up-worktrees AC-1, AC-5), для изолированного
// RU: болта (`bolt start --isolated`, ветка `bolt/<bolt-id>`) интента, чей блок еще содержит старые ключи. Команды
// RU: выполняются в процессе через `runGitCli` на временных репозиториях с локальным bare-remote; Orca - `FakeOrca`.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  eventRows,
  hasBranch,
  localBranches,
  makeRealTempDir,
  makeRepoWithRemote,
  runGitCli,
  worktreeList,
  worktreeOf,
  type CliRun,
} from "../test-helpers.js";
import type { GitCliDeps } from "./start-context.js";
import {
  FakeOrca,
  orcaSanitized,
  type CreateMode,
} from "../worktree/test-helpers.js";

afterEach(cleanupTempDirs);

const NOW = "2026-10-10T12:00:00Z";
const clock = (): Date => new Date(NOW);

function gitYaml(
  provider: "git" | "orca",
  root: string,
  extra: Record<string, string> = {},
): string {
  const entries: Record<string, string> = {
    schema: "aidlc-git/v1",
    worktree_provider: provider,
    worktree_root: JSON.stringify(root),
    ...extra,
  };
  return `${Object.entries(entries)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n")}\n`;
}

function blockOf(file: string): Record<string, unknown> {
  const git = FrontmatterDocument.parse(readFileSync(file)).get("git");
  return (git ?? {}) as Record<string, unknown>;
}

interface Snapshot {
  readonly branches: string[];
  readonly worktrees: string[];
  readonly dirs: string[];
}

function snapshot(repo: string, root: string): Snapshot {
  return {
    branches: localBranches(repo),
    worktrees: worktreeList(repo).map((entry) => entry.path),
    dirs: readdirSync(root).sort(),
  };
}

const DEMO_TOPIC = "feature/demo";
const DEMO_DIR = "feature-demo";
const DEMO_INCEPTION = `${DEMO_TOPIC}--inception--${INTENT_ID}`;
const REQUIREMENTS_PATH = `memory-bank/intents/${INTENT_ID}/requirements.md`;
const CONSTRUCTION_LOG = `memory-bank/intents/${INTENT_ID}/units/core/construction-log.md`;

const boltBranch = (id: string): string => `bolt/${id}`;
const boltDir = (id: string): string => `bolt-${id}`;

function workBranch(segment: string): string {
  return `${DEMO_TOPIC}--construction--${segment}--${INTENT_ID}`;
}

function boltMd(
  id: string,
  options: {
    requires?: readonly string[];
    git?: Record<string, string | null>;
    intent?: string;
  } = {},
): string {
  const lines = [
    "---",
    `id: ${id}`,
    "unit: core",
    `intent: ${options.intent ?? INTENT_ID}`,
    "type: tdd-verified-construction-bolt",
    "status: planned",
    "# keep me",
    ...((options.requires ?? []).length === 0
      ? ["requires_bolts: []"]
      : [
          "requires_bolts:",
          ...(options.requires ?? []).map((item) => `  - ${item}`),
        ]),
  ];
  if (options.git !== undefined) {
    lines.push("git:");
    for (const [key, value] of Object.entries(options.git)) {
      lines.push(
        `  ${key}: ${value === null ? "null" : JSON.stringify(value)}`,
      );
    }
  }
  lines.push("---", "", `# Bolt: ${id}`, "");
  return lines.join("\n");
}

interface IntentEnv {
  readonly repo: string;
  readonly bare: string;
  readonly root: string;
  /** EN: Worktree of the topic branch; the commands run here. RU: Worktree ветки topic; команды выполняются здесь. */
  readonly topicDir: string;
  readonly tip: string;
  readonly integrated: string;
  readonly side: string;
  readonly orca: FakeOrca;
  readonly deps: GitCliDeps;
}

// EN: A topic branch with committed artifacts: bolts that are integrated, open, integrated elsewhere and started. The
// EN: intent block keeps the old keys (`base_branch`, `inception_*`) that the commands must still read.
// RU: Ветка topic с закоммиченными артефактами: болты интегрированные, открытые, интегрированные в другом месте и
// RU: начатые. Блок интента сохраняет старые ключи (`base_branch`, `inception_*`), которые команды должны читать.
function intentEnv(
  options: {
    provider?: "git" | "orca";
    legacy?: boolean;
    extraYaml?: Record<string, string>;
    createModes?: readonly CreateMode[];
    reachable?: boolean;
    reason?: string;
  } = {},
): IntentEnv {
  const { repo, bare } = makeRepoWithRemote();
  const root = makeRealTempDir("aidlc-wtroot-");
  const topicDir = join(root, DEMO_DIR);
  gitSync(
    repo,
    "worktree",
    "add",
    "-q",
    "-b",
    DEMO_TOPIC,
    topicDir,
    "origin/dev",
  );
  writeFiles(topicDir, { "src/core-base.txt": "integrated work\n" });
  gitSync(topicDir, "add", "-A");
  // EN: The integration of core-base is the commit with its trailer `Bolt:` (integration-state-from-git).
  // RU: Интеграция core-base - коммит с ее трейлером `Bolt:` (integration-state-from-git).
  gitSync(
    topicDir,
    "commit",
    "-q",
    "-m",
    "integrate core-base",
    "-m",
    `Bolt: core-base-1a2b3c4d\nIntent: ${INTENT_ID}`,
  );
  const integrated = gitSync(topicDir, "rev-parse", "HEAD");
  gitSync(repo, "branch", "side", "origin/dev");
  const sideDir = makeRealTempDir("aidlc-side-");
  gitSync(repo, "worktree", "add", "-q", `${sideDir}/w`, "side");
  writeFiles(`${sideDir}/w`, { "side.txt": "side\n" });
  gitSync(`${sideDir}/w`, "add", "-A");
  gitSync(`${sideDir}/w`, "commit", "-q", "-m", "side work");
  const side = gitSync(`${sideDir}/w`, "rev-parse", "HEAD");
  const recorded = (
    integratedCommit: string | null,
  ): Record<string, string | null> => ({
    provider: "git",
    branch: "feature/demo--construction--other--alpha-1a2b3c4d",
    worktree: "/gone/other",
    base_commit: integrated,
    integrated_commit: integratedCommit,
  });
  const requirementsGit = options.legacy
    ? ""
    : [
        "git:",
        `  topic_branch: ${DEMO_TOPIC}`,
        "  base_branch: dev",
        `  topic_worktree: ${JSON.stringify(topicDir)}`,
        `  inception_branch: ${DEMO_INCEPTION}`,
        `  inception_worktree: ${JSON.stringify(join(root, `${DEMO_DIR}--inception--${INTENT_ID}`))}`,
        "  operations_branch: null",
        "  provider: git",
        "",
      ].join("\n");
  writeFiles(topicDir, {
    "memory-bank/git.yaml": gitYaml(
      options.provider ?? "git",
      root,
      options.extraYaml,
    ),
    [REQUIREMENTS_PATH]: `---\nintent: ${INTENT_ID}\nphase: construction\n${requirementsGit}---\n\n# Requirements\n`,
    [CONSTRUCTION_LOG]: "# Construction Log\n\nExisting text.\n",
    "memory-bank/bolts/core-naming-1a2b3c4d/bolt.md": boltMd(
      "core-naming-1a2b3c4d",
      { requires: ["core-base-1a2b3c4d"] },
    ),
    "memory-bank/bolts/core-base-1a2b3c4d/bolt.md": boltMd(
      "core-base-1a2b3c4d",
      { git: recorded(integrated) },
    ),
    "memory-bank/bolts/core-open-1a2b3c4d/bolt.md": boltMd(
      "core-open-1a2b3c4d",
      { git: recorded(null) },
    ),
    "memory-bank/bolts/core-side-1a2b3c4d/bolt.md": boltMd(
      "core-side-1a2b3c4d",
      { git: recorded(side) },
    ),
    "memory-bank/bolts/core-blocked-1a2b3c4d/bolt.md": boltMd(
      "core-blocked-1a2b3c4d",
      {
        requires: [
          "core-base-1a2b3c4d",
          "core-open-1a2b3c4d",
          "core-side-1a2b3c4d",
          "core-ghost-1a2b3c4d",
        ],
      },
    ),
    "memory-bank/bolts/core-started-1a2b3c4d/bolt.md": boltMd(
      "core-started-1a2b3c4d",
      {
        git: {
          provider: "git",
          branch: workBranch("core-started"),
          worktree: join(root, "recorded-started"),
          base_commit: integrated,
          integrated_commit: null,
        },
      },
    ),
    "memory-bank/bolts/core-named-1a2b3c4d/bolt.md": boltMd(
      "core-named-1a2b3c4d",
    ),
    "memory-bank/bolts/core-foreign-9f8e7d6c/bolt.md": boltMd(
      "core-foreign-9f8e7d6c",
    ),
  });
  gitSync(topicDir, "add", "-A");
  gitSync(topicDir, "commit", "-q", "-m", "record artifacts");
  const tip = gitSync(topicDir, "rev-parse", "HEAD");
  const orca = new FakeOrca({
    repo,
    root: makeRealTempDir("aidlc-orca-"),
    ...(options.createModes === undefined
      ? {}
      : { createModes: options.createModes }),
    ...(options.reachable === undefined
      ? {}
      : { reachable: options.reachable }),
    ...(options.reason === undefined ? {} : { reason: options.reason }),
  });
  return {
    repo,
    bare,
    root,
    topicDir,
    tip,
    integrated,
    side,
    orca,
    deps: { orca, now: clock },
  };
}

// EN: `bolt start <id> --isolated` with optional further arguments.
// RU: `bolt start <id> --isolated` с необязательными дополнительными аргументами.
function startIsolated(
  env: IntentEnv,
  id: string,
  extra: readonly string[] = [],
  cwd: string = env.topicDir,
): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["bolt", "start", id, "--isolated", ...extra],
    {},
    env.deps,
  );
}

describe("bolt start --isolated", () => {
  it("start-stage-and-bolt-branches AC-1 creates the bolt branch and worktree from the topic tip and records base_commit and the git event", async () => {
    const env = intentEnv();
    const branch = boltBranch("core-naming-1a2b3c4d");
    const path = join(env.root, boltDir("core-naming-1a2b3c4d"));
    const result = await startIsolated(env, "core-naming-1a2b3c4d");
    expect(result.code, result.err).toBe(0);
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${branch}`)).toBe(
      env.tip,
    );
    expect(worktreeOf(env.repo, branch)).toBe(path);
    const bolt = join(path, "memory-bank/bolts/core-naming-1a2b3c4d/bolt.md");
    expect(blockOf(bolt)).toMatchObject({
      provider: "git",
      branch,
      worktree: path,
      base_commit: env.tip,
    });
    expect(blockOf(bolt)).not.toHaveProperty("integrated_commit");
    const text = readFileSync(bolt, "utf8");
    expect(text).toContain("# keep me");
    expect(text).toContain("status: planned");
    expect(text).toContain("requires_bolts:\n  - core-base-1a2b3c4d\n");
    expect(
      eventRows(readFileSync(join(path, CONSTRUCTION_LOG), "utf8")),
    ).toEqual([
      {
        timestamp: NOW,
        event: "branch-created",
        branch,
        worktree: path,
        commit: env.tip,
      },
    ]);
    expect(gitSync(path, "rev-parse", "HEAD")).toBe(env.tip);
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${DEMO_TOPIC}`)).toBe(
      env.tip,
    );
    expect(gitSync(env.topicDir, "status", "--porcelain")).toBe("");
  });

  it("start-stage-and-bolt-branches AC-1 the base is the tip of the recorded topic branch, not the head of the current branch", async () => {
    const env = intentEnv();
    const other = join(env.root, "other-checkout");
    gitSync(
      env.repo,
      "worktree",
      "add",
      "-q",
      "-b",
      "feature/other-checkout",
      other,
      DEMO_TOPIC,
    );
    writeFiles(other, { "other-only.txt": "x\n" });
    gitSync(other, "add", "-A");
    gitSync(other, "commit", "-q", "-m", "other work");
    expect(gitSync(other, "rev-parse", "HEAD")).not.toBe(env.tip);
    const result = await startIsolated(env, "core-naming-1a2b3c4d", [], other);
    expect(result.code, result.err).toBe(0);
    const branch = boltBranch("core-naming-1a2b3c4d");
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${branch}`)).toBe(
      env.tip,
    );
    const path = worktreeOf(env.repo, branch) ?? "";
    expect(
      blockOf(join(path, "memory-bank/bolts/core-naming-1a2b3c4d/bolt.md")),
    ).toMatchObject({ base_commit: env.tip });
  });

  it("start-stage-and-bolt-branches AC-1 with the Orca provider the worktree is created through Orca from the topic branch", async () => {
    const env = intentEnv({ provider: "orca" });
    const branch = boltBranch("core-naming-1a2b3c4d");
    const result = await startIsolated(env, "core-naming-1a2b3c4d");
    expect(result.code, result.err).toBe(0);
    expect(env.orca.createCalls).toHaveLength(1);
    expect(env.orca.createCalls[0]).toMatchObject({ name: branch });
    const path = env.orca.created[0]?.path ?? "";
    expect(worktreeOf(env.repo, branch)).toBe(path);
    expect(
      blockOf(join(path, "memory-bank/bolts/core-naming-1a2b3c4d/bolt.md")),
    ).toMatchObject({
      provider: "orca",
      branch,
      worktree: path,
      base_commit: env.tip,
    });
  });

  it("start-stage-and-bolt-branches AC-2 a required bolt that is not integrated exits 3 naming every missing bolt and creates nothing", async () => {
    const env = intentEnv();
    const before = snapshot(env.repo, env.root);
    const result = await startIsolated(env, "core-blocked-1a2b3c4d");
    expect(result.code, result.err).toBe(3);
    for (const missing of [
      "core-open-1a2b3c4d",
      "core-side-1a2b3c4d",
      "core-ghost-1a2b3c4d",
    ]) {
      expect(result.err).toContain(missing);
    }
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches AC-3 a bolt with a recorded branch that exists exits 3 with the recorded branch and worktree", async () => {
    const env = intentEnv();
    gitSync(env.repo, "branch", workBranch("core-started"));
    const before = snapshot(env.repo, env.root);
    const result = await startIsolated(env, "core-started-1a2b3c4d");
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(workBranch("core-started"));
    expect(result.err).toContain(join(env.root, "recorded-started"));
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches AC-3 a bolt without a record whose bolt branch exists locally exits 3 naming the branch", async () => {
    const env = intentEnv();
    gitSync(env.repo, "branch", boltBranch("core-named-1a2b3c4d"));
    const before = snapshot(env.repo, env.root);
    const result = await startIsolated(env, "core-named-1a2b3c4d");
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(boltBranch("core-named-1a2b3c4d"));
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches AC-3 a bolt without a record whose bolt branch exists as a remote-tracking branch exits 3", async () => {
    const env = intentEnv();
    gitSync(
      env.repo,
      "update-ref",
      `refs/remotes/origin/${boltBranch("core-named-1a2b3c4d")}`,
      env.tip,
    );
    const before = snapshot(env.repo, env.root);
    const result = await startIsolated(env, "core-named-1a2b3c4d");
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(boltBranch("core-named-1a2b3c4d"));
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches EC-2 an unknown bolt id exits 3 naming the bolt and creates nothing", async () => {
    const env = intentEnv();
    const before = snapshot(env.repo, env.root);
    const result = await startIsolated(env, "core-nothing-1a2b3c4d");
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("core-nothing-1a2b3c4d");
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches EC-2 a legacy intent without a git block exits 3 naming the cause and creates nothing", async () => {
    const env = intentEnv({ legacy: true });
    const before = snapshot(env.repo, env.root);
    const result = await startIsolated(env, "core-naming-1a2b3c4d");
    expect(result.code, result.err).toBe(3);
    expect(result.err).toMatch(/legacy/i);
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches EC-2 a bolt id that is not an id exits 2", async () => {
    const env = intentEnv();
    const result = await startIsolated(env, "../etc");
    expect(result.code).toBe(2);
  });

  it("follow-up-worktrees AC-1 a bolt whose hash differs from its intent is refused with exit 3 and no branch name is produced", async () => {
    const env = intentEnv();
    const before = snapshot(env.repo, env.root);
    const result = await startIsolated(env, "core-foreign-9f8e7d6c");
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(
      `bolt core-foreign-9f8e7d6c does not belong to intent ${INTENT_ID}`,
    );
    expect(snapshot(env.repo, env.root)).toEqual(before);
    expect(
      localBranches(env.repo).filter((name) => name.includes("9f8e7d6c")),
    ).toEqual([]);
  });
});

describe("worktree provider fallback of bolt start", () => {
  const BOLT = "core-naming-1a2b3c4d";

  it("worktree-provider-orca-git AC-4 an unreachable runtime falls back to the git provider and the reason is logged", async () => {
    const env = intentEnv({
      provider: "orca",
      reachable: false,
      reason: "the Orca app is not running",
    });
    const result = await startIsolated(env, BOLT, ["--log-level", "info"]);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toContain("the Orca app is not running");
    expect(env.orca.createCalls).toEqual([]);
    const path = join(env.root, boltDir(BOLT));
    expect(worktreeOf(env.repo, boltBranch(BOLT))).toBe(path);
    expect(
      blockOf(join(path, `memory-bank/bolts/${BOLT}/bolt.md`)),
    ).toMatchObject({ provider: "git" });
  });

  it("worktree-provider-orca-git AC-4 worktree_provider git is logged as the reason for using the git provider", async () => {
    const env = intentEnv({ provider: "git" });
    const result = await startIsolated(env, BOLT, ["--log-level", "info"]);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toContain("worktree_provider");
  });

  it("worktree-provider-orca-git AC-4 an Orca create that fails falls back to the git provider with the reason logged", async () => {
    const env = intentEnv({ provider: "orca", createModes: ["fail"] });
    const result = await startIsolated(env, BOLT, ["--log-level", "info"]);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toContain("orca worktree create failed");
    const path = join(env.root, boltDir(BOLT));
    expect(worktreeOf(env.repo, boltBranch(BOLT))).toBe(path);
    expect(
      blockOf(join(path, `memory-bank/bolts/${BOLT}/bolt.md`)),
    ).toMatchObject({ provider: "git" });
  });

  it("worktree-provider-orca-git AC-3 an Orca branch that fails verification exits 3 and does not fall back to git", async () => {
    const env = intentEnv({ provider: "orca", createModes: ["own-commit"] });
    const result = await startIsolated(env, BOLT);
    expect(result.code, result.err).toBe(3);
    expect(env.orca.createCalls).toHaveLength(1);
    expect(hasBranch(env.repo, boltBranch(BOLT))).toBe(false);
    expect(
      worktreeOf(env.repo, `tester/${orcaSanitized(boltBranch(BOLT))}`),
    ).toBe(env.orca.created[0]?.path);
    expect(env.orca.removed).toEqual([]);
    expect(existsSync(join(env.root, boltDir(BOLT)))).toBe(false);
  });
});

const INVALID_REFS = [
  { label: "a trailing slash", value: "dev/" },
  { label: "a double dot", value: "de..v" },
  { label: "a double slash", value: "dev//x" },
  { label: "a .lock suffix", value: "dev.lock" },
  { label: "a trailing dot", value: "dev." },
];

describe("ref names of bolt start", () => {
  it.each(INVALID_REFS)(
    "follow-up-worktrees AC-5 target_branch with $label exits 7 naming the key and creates nothing",
    async ({ value }) => {
      const env = intentEnv({
        extraYaml: { target_branch: JSON.stringify(value) },
      });
      const before = snapshot(env.repo, env.root);
      const result = await startIsolated(env, "core-naming-1a2b3c4d");
      expect(result.code, result.err).toBe(7);
      expect(result.err).toContain("target_branch");
      expect(snapshot(env.repo, env.root)).toEqual(before);
    },
  );

  it.each(INVALID_REFS)(
    "follow-up-worktrees AC-5 remote with $label exits 7 naming the key and creates nothing",
    async ({ value }) => {
      const env = intentEnv({ extraYaml: { remote: JSON.stringify(value) } });
      const before = snapshot(env.repo, env.root);
      const result = await startIsolated(env, "core-naming-1a2b3c4d");
      expect(result.code, result.err).toBe(7);
      expect(result.err).toContain("remote");
      expect(snapshot(env.repo, env.root)).toEqual(before);
    },
  );
});
