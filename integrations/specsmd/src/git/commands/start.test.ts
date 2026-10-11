// EN: Tests of the stories start-topic-branch and start-stage-and-bolt-branches and of the provider fallback and ref-name
// EN: criteria that the start commands carry (worktree-provider-orca-git AC-4, follow-up-worktrees AC-1, AC-5). The
// EN: commands run in process through `runGitCli` on temporary repositories with a bare local remote; Orca is `FakeOrca`.
// RU: Тесты историй start-topic-branch и start-stage-and-bolt-branches и критериев перехода провайдера и имен ссылок,
// RU: которые несут команды start (worktree-provider-orca-git AC-4, follow-up-worktrees AC-1, AC-5). Команды
// RU: выполняются в процессе через `runGitCli` на временных репозиториях с локальным bare-remote; Orca - `FakeOrca`.
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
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
  advanceRemote,
  breakRemote,
  eventRows,
  hasBranch,
  localBranches,
  makeRealTempDir,
  makeRepoWithRemote,
  pushToRemote,
  requirementsFor,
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

// EN: Topic start of the story: intent and names.
// RU: Topic start из истории: интент и имена.
const INTENT = "git-workflow-87d7fac1";
const TOPIC = "feature/git-workflow";
const INCEPTION = `${TOPIC}--inception--${INTENT}`;
const TOPIC_DIR = "feature-git-workflow";
const INCEPTION_DIR = `${TOPIC_DIR}--inception--${INTENT}`;
const REQUIREMENTS_FILE = `memory-bank/intents/${INTENT}/requirements.md`;
const INCEPTION_LOG = `memory-bank/intents/${INTENT}/inception-log.md`;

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

// ---------------------------------------------------------------------------------------------------------------------
// topic start
// ---------------------------------------------------------------------------------------------------------------------

interface TopicEnv {
  readonly repo: string;
  readonly bare: string;
  readonly root: string;
  readonly orca: FakeOrca;
  readonly deps: GitCliDeps;
}

function topicEnv(
  options: {
    provider?: "git" | "orca";
    files?: Record<string, string>;
    extraYaml?: Record<string, string>;
    createModes?: readonly CreateMode[];
    reachable?: boolean;
    reason?: string;
  } = {},
): TopicEnv {
  const { repo, bare } = makeRepoWithRemote(options.files ?? {});
  const root = makeRealTempDir("aidlc-wtroot-");
  writeFiles(repo, {
    "memory-bank/git.yaml": gitYaml(
      options.provider ?? "git",
      root,
      options.extraYaml,
    ),
  });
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
  return { repo, bare, root, orca, deps: { orca, now: clock } };
}

function topicStart(
  env: TopicEnv,
  overrides: Record<string, string> = {},
  extra: readonly string[] = [],
): Promise<CliRun> {
  const options = {
    "--type": "feature",
    "--name": "git-workflow",
    "--intent": INTENT,
    ...overrides,
  };
  return runGitCli(
    env.repo,
    [
      "topic",
      "start",
      ...Object.entries(options).flatMap(([key, value]) => [key, value]),
      ...extra,
    ],
    {},
    env.deps,
  );
}

describe("topic start", () => {
  it("start-topic-branch AC-1 fetches, creates the topic from origin/dev without touching local dev, then the inception branch and both worktrees", async () => {
    const env = topicEnv();
    gitSync(env.repo, "branch", "dev");
    const stale = gitSync(env.repo, "rev-parse", "dev");
    const advanced = advanceRemote(env.bare, "dev", { "extra.txt": "x\n" });
    const result = await topicStart(env);
    expect(result.code, result.err).toBe(0);
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC}`)).toBe(
      advanced,
    );
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${INCEPTION}`)).toBe(
      advanced,
    );
    expect(gitSync(env.repo, "rev-parse", "refs/heads/dev")).toBe(stale);
    expect(worktreeOf(env.repo, TOPIC)).toBe(join(env.root, TOPIC_DIR));
    expect(worktreeOf(env.repo, INCEPTION)).toBe(join(env.root, INCEPTION_DIR));
    expect(worktreeOf(env.repo, "dev")).toBeUndefined();
    expect(gitSync(env.repo, "rev-parse", "--abbrev-ref", "HEAD")).toBe("main");
    expect(env.orca.calls).toEqual([]);
  });

  it("start-topic-branch AC-1 with the Orca provider both worktrees are created through Orca and the branches carry the requested names", async () => {
    const env = topicEnv({ provider: "orca" });
    const base = gitSync(env.repo, "rev-parse", "origin/dev");
    const result = await topicStart(env);
    expect(result.code, result.err).toBe(0);
    expect(env.orca.createCalls).toHaveLength(2);
    expect(env.orca.createCalls[0]).toMatchObject({
      name: TOPIC,
      baseBranch: "origin/dev",
    });
    expect(env.orca.createCalls[1]).toEqual({
      name: INCEPTION,
      baseBranch: TOPIC,
      parentBranch: TOPIC,
    });
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC}`)).toBe(base);
    expect(gitSync(env.repo, "rev-parse", `refs/heads/${INCEPTION}`)).toBe(
      base,
    );
    expect(
      localBranches(env.repo).filter((name) => name.startsWith("tester/")),
    ).toEqual([]);
    expect(worktreeOf(env.repo, TOPIC)).toBe(env.orca.created[0]?.path);
    expect(worktreeOf(env.repo, INCEPTION)).toBe(env.orca.created[1]?.path);
  });

  it("start-topic-branch AC-2 a hotfix topic is created from origin/main", async () => {
    const env = topicEnv();
    gitSync(env.repo, "push", "-q", "origin", "main");
    const main = gitSync(env.repo, "rev-parse", "origin/main");
    advanceRemote(env.bare, "dev", { "extra.txt": "x\n" });
    const result = await topicStart(env, {
      "--type": "hotfix",
      "--name": "broken-login",
    });
    expect(result.code, result.err).toBe(0);
    expect(
      gitSync(env.repo, "rev-parse", "refs/heads/hotfix/broken-login"),
    ).toBe(main);
    expect(
      hasBranch(env.repo, `hotfix/broken-login--inception--${INTENT}`),
    ).toBe(true);
  });

  it.each([
    {
      label: "an existing local topic branch",
      arrange: (env: TopicEnv) => {
        gitSync(env.repo, "branch", TOPIC);
      },
    },
    {
      label: "an existing topic branch on the remote",
      arrange: (env: TopicEnv) => {
        pushToRemote(env.bare, TOPIC, { "x.txt": "x\n" });
      },
    },
    {
      label: "an existing local inception branch",
      arrange: (env: TopicEnv) => {
        gitSync(env.repo, "branch", INCEPTION);
      },
    },
    {
      label: "an existing topic worktree path",
      arrange: (env: TopicEnv) => {
        mkdirSync(join(env.root, TOPIC_DIR));
      },
    },
    {
      label: "an existing inception worktree path",
      arrange: (env: TopicEnv) => {
        mkdirSync(join(env.root, INCEPTION_DIR));
      },
    },
  ])(
    "start-topic-branch AC-3 $label exits 3 and creates nothing",
    async ({ arrange }) => {
      const env = topicEnv();
      arrange(env);
      const before = snapshot(env.repo, env.root);
      const result = await topicStart(env);
      expect(result.code, result.err).toBe(3);
      expect(result.err).not.toBe("");
      expect(snapshot(env.repo, env.root)).toEqual(before);
    },
  );

  it("start-topic-branch AC-4 a failed fetch exits 5 and creates nothing", async () => {
    const env = topicEnv();
    breakRemote(env.repo);
    const before = snapshot(env.repo, env.root);
    const result = await topicStart(env);
    expect(result.code, result.err).toBe(5);
    expect(result.err).toMatch(/fetch/i);
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-topic-branch AC-5 the git block of requirements.md and the git events are written in the inception worktree and are not committed", async () => {
    const original = "# Inception Log\n\nExisting text.\n";
    const env = topicEnv({
      files: {
        [REQUIREMENTS_FILE]: requirementsFor(INTENT),
        [INCEPTION_LOG]: original,
      },
    });
    const base = gitSync(env.repo, "rev-parse", "origin/dev");
    const result = await topicStart(env);
    expect(result.code, result.err).toBe(0);
    const inception = join(env.root, INCEPTION_DIR);
    const topic = join(env.root, TOPIC_DIR);
    const requirements = join(inception, REQUIREMENTS_FILE);
    const document = FrontmatterDocument.parse(readFileSync(requirements));
    expect(document.get("intent")).toBe(INTENT);
    expect(document.get("phase")).toBe("inception");
    expect(blockOf(requirements)).toMatchObject({
      topic_branch: TOPIC,
      base_branch: "dev",
      topic_worktree: topic,
      inception_branch: INCEPTION,
      operations_branch: null,
      provider: "git",
    });
    const log = readFileSync(join(inception, INCEPTION_LOG), "utf8");
    expect(log.startsWith(original)).toBe(true);
    const rows = eventRows(log);
    expect(rows).toContainEqual({
      timestamp: NOW,
      event: "branch-created",
      branch: TOPIC,
      worktree: topic,
      commit: base,
    });
    expect(rows).toContainEqual({
      timestamp: NOW,
      event: "branch-created",
      branch: INCEPTION,
      worktree: inception,
      commit: base,
    });
    const status = gitSync(inception, "status", "--porcelain");
    expect(status).toContain(REQUIREMENTS_FILE);
    expect(status).toContain(INCEPTION_LOG);
    expect(gitSync(inception, "rev-parse", "HEAD")).toBe(base);
    expect(gitSync(topic, "status", "--porcelain")).toBe("");
  });

  it("start-topic-branch AC-5 requirements.md and the inception log are created when the base branch has neither", async () => {
    const env = topicEnv();
    const result = await topicStart(env);
    expect(result.code, result.err).toBe(0);
    const inception = join(env.root, INCEPTION_DIR);
    expect(blockOf(join(inception, REQUIREMENTS_FILE))).toMatchObject({
      topic_branch: TOPIC,
      inception_branch: INCEPTION,
    });
    expect(
      eventRows(readFileSync(join(inception, INCEPTION_LOG), "utf8")).map(
        (row) => row.branch,
      ),
    ).toEqual([TOPIC, INCEPTION]);
  });

  it("start-topic-branch EC-1 an inception branch that cannot be created removes the topic branch and worktree of this run and exits 3 with the cause", async () => {
    const env = topicEnv();
    // EN: A branch below the inception name blocks the ref, though the inception branch itself does not exist.
    // RU: Ветка ниже имени inception блокирует ссылку, хотя сама ветка inception не существует.
    gitSync(env.repo, "branch", `${INCEPTION}/blocker`);
    const before = snapshot(env.repo, env.root);
    const result = await topicStart(env);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(INCEPTION);
    expect(snapshot(env.repo, env.root)).toEqual(before);
    expect(hasBranch(env.repo, TOPIC)).toBe(false);
    expect(existsSync(join(env.root, TOPIC_DIR))).toBe(false);
    expect(hasBranch(env.repo, `${INCEPTION}/blocker`)).toBe(true);
  });

  it.each([
    { label: "type release", overrides: { "--type": "release" } },
    { label: "an unknown type", overrides: { "--type": "chore" } },
    {
      label: "a name with upper case",
      overrides: { "--name": "Git_Workflow" },
    },
    {
      label: "a name with a double dash",
      overrides: { "--name": "git--workflow" },
    },
    { label: "an intent that is not an id", overrides: { "--intent": "../x" } },
  ])(
    "start-topic-branch EC-2 $label exits 2 and creates nothing",
    async ({ overrides }) => {
      const env = topicEnv();
      const before = snapshot(env.repo, env.root);
      const result = await topicStart(env, overrides);
      expect(result.code, result.err).toBe(2);
      expect(snapshot(env.repo, env.root)).toEqual(before);
    },
  );

  it("start-topic-branch EC-2 a missing option exits 2", async () => {
    const env = topicEnv();
    const result = await runGitCli(
      env.repo,
      ["topic", "start", "--type", "feature", "--name", "git-workflow"],
      {},
      env.deps,
    );
    expect(result.code).toBe(2);
    expect(result.err).toContain("--intent");
  });
});

describe("worktree provider fallback of topic start", () => {
  it("worktree-provider-orca-git AC-4 an unreachable runtime falls back to the git provider and the reason is logged", async () => {
    const env = topicEnv({
      provider: "orca",
      reachable: false,
      reason: "the Orca app is not running",
    });
    const result = await topicStart(env, {}, ["--log-level", "info"]);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toContain("the Orca app is not running");
    expect(env.orca.createCalls).toEqual([]);
    expect(worktreeOf(env.repo, TOPIC)).toBe(join(env.root, TOPIC_DIR));
    expect(
      blockOf(join(env.root, INCEPTION_DIR, REQUIREMENTS_FILE)),
    ).toMatchObject({ provider: "git" });
  });

  it("worktree-provider-orca-git AC-4 worktree_provider git is logged as the reason for using the git provider", async () => {
    const env = topicEnv({ provider: "git" });
    const result = await topicStart(env, {}, ["--log-level", "info"]);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toContain("worktree_provider");
  });

  it("worktree-provider-orca-git AC-4 an Orca create that fails falls back to the git provider with the reason logged", async () => {
    const env = topicEnv({
      provider: "orca",
      createModes: ["fail", "fail"],
    });
    const result = await topicStart(env, {}, ["--log-level", "info"]);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toContain("orca worktree create failed");
    expect(worktreeOf(env.repo, TOPIC)).toBe(join(env.root, TOPIC_DIR));
    expect(
      blockOf(join(env.root, INCEPTION_DIR, REQUIREMENTS_FILE)),
    ).toMatchObject({ provider: "git" });
  });

  it("worktree-provider-orca-git AC-3 an Orca branch that fails verification exits 3 and does not fall back to git", async () => {
    const env = topicEnv({ provider: "orca", createModes: ["own-commit"] });
    const result = await topicStart(env);
    expect(result.code, result.err).toBe(3);
    expect(env.orca.createCalls).toHaveLength(1);
    expect(hasBranch(env.repo, TOPIC)).toBe(false);
    expect(worktreeOf(env.repo, `tester/${orcaSanitized(TOPIC)}`)).toBe(
      env.orca.created[0]?.path,
    );
    expect(env.orca.removed).toEqual([]);
    expect(existsSync(join(env.root, TOPIC_DIR))).toBe(false);
  });
});

const INVALID_REFS = [
  { label: "a trailing slash", value: "dev/" },
  { label: "a double dot", value: "de..v" },
  { label: "a double slash", value: "dev//x" },
  { label: "a .lock suffix", value: "dev.lock" },
  { label: "a trailing dot", value: "dev." },
];

describe("ref names of topic start", () => {
  it.each(INVALID_REFS)(
    "follow-up-worktrees AC-5 base_branch with $label exits 7 naming the key and creates nothing",
    async ({ value }) => {
      const env = topicEnv({
        extraYaml: { base_branch: JSON.stringify(value) },
      });
      const before = snapshot(env.repo, env.root);
      const result = await topicStart(env);
      expect(result.code, result.err).toBe(7);
      expect(result.err).toContain("base_branch");
      expect(snapshot(env.repo, env.root)).toEqual(before);
    },
  );

  it.each(INVALID_REFS)(
    "follow-up-worktrees AC-5 remote with $label exits 7 naming the key and creates nothing",
    async ({ value }) => {
      const env = topicEnv({ extraYaml: { remote: JSON.stringify(value) } });
      const before = snapshot(env.repo, env.root);
      const result = await topicStart(env);
      expect(result.code, result.err).toBe(7);
      expect(result.err).toContain("remote");
      expect(snapshot(env.repo, env.root)).toEqual(before);
    },
  );
});

// ---------------------------------------------------------------------------------------------------------------------
// stage start and bolt start
// ---------------------------------------------------------------------------------------------------------------------

const DEMO_TOPIC = "feature/demo";
const DEMO_DIR = "feature-demo";
const DEMO_INCEPTION = `${DEMO_TOPIC}--inception--${INTENT_ID}`;
const DEMO_OPERATIONS = `${DEMO_TOPIC}--operations--${INTENT_ID}`;
const REQUIREMENTS_PATH = `memory-bank/intents/${INTENT_ID}/requirements.md`;
const CONSTRUCTION_LOG = `memory-bank/intents/${INTENT_ID}/units/core/construction-log.md`;

function workBranch(segment: string): string {
  return `${DEMO_TOPIC}--construction--${segment}--${INTENT_ID}`;
}

function workDir(segment: string): string {
  return `${DEMO_DIR}--construction--${segment}--${INTENT_ID}`;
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

// EN: A topic branch with committed artifacts: bolts that are integrated, open, integrated elsewhere and started.
// RU: Ветка topic с закоммиченными артефактами: болты интегрированные, открытые, интегрированные в другом месте и начатые.
function intentEnv(
  options: {
    provider?: "git" | "orca";
    legacy?: boolean;
    extraYaml?: Record<string, string>;
    inceptionRecorded?: boolean;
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
  gitSync(topicDir, "commit", "-q", "-m", "integrate core-base");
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
        `  inception_worktree: ${options.inceptionRecorded === false ? "null" : JSON.stringify(join(root, `${DEMO_DIR}--inception--${INTENT_ID}`))}`,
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
      {
        git: recorded(integrated),
      },
    ),
    "memory-bank/bolts/core-open-1a2b3c4d/bolt.md": boltMd(
      "core-open-1a2b3c4d",
      {
        git: recorded(null),
      },
    ),
    "memory-bank/bolts/core-side-1a2b3c4d/bolt.md": boltMd(
      "core-side-1a2b3c4d",
      {
        git: recorded(side),
      },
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
  const orca = new FakeOrca({ repo, root: makeRealTempDir("aidlc-orca-") });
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

function run(
  env: IntentEnv,
  argv: readonly string[],
  cwd: string = env.topicDir,
): Promise<CliRun> {
  return runGitCli(cwd, argv, {}, env.deps);
}

describe("bolt start", () => {
  it("start-stage-and-bolt-branches AC-1 creates the work branch and worktree from the topic tip and records base_commit and the git event", async () => {
    const env = intentEnv();
    const branch = workBranch("core-naming");
    const path = join(env.root, workDir("core-naming"));
    const result = await run(env, ["bolt", "start", "core-naming-1a2b3c4d"]);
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
      integrated_commit: null,
    });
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
      DEMO_INCEPTION,
      other,
      DEMO_TOPIC,
    );
    writeFiles(other, { "inception-only.txt": "x\n" });
    gitSync(other, "add", "-A");
    gitSync(other, "commit", "-q", "-m", "inception work");
    expect(gitSync(other, "rev-parse", "HEAD")).not.toBe(env.tip);
    const result = await run(
      env,
      ["bolt", "start", "core-naming-1a2b3c4d"],
      other,
    );
    expect(result.code, result.err).toBe(0);
    const branch = workBranch("core-naming");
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
    const branch = workBranch("core-naming");
    const result = await run(env, ["bolt", "start", "core-naming-1a2b3c4d"]);
    expect(result.code, result.err).toBe(0);
    expect(env.orca.createCalls).toEqual([
      { name: branch, baseBranch: DEMO_TOPIC, parentBranch: DEMO_TOPIC },
    ]);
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
    const result = await run(env, ["bolt", "start", "core-blocked-1a2b3c4d"]);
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
    const result = await run(env, ["bolt", "start", "core-started-1a2b3c4d"]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(workBranch("core-started"));
    expect(result.err).toContain(join(env.root, "recorded-started"));
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches AC-3 a bolt without a record whose work branch exists locally exits 3 naming the branch", async () => {
    const env = intentEnv();
    gitSync(env.repo, "branch", workBranch("core-named"));
    const before = snapshot(env.repo, env.root);
    const result = await run(env, ["bolt", "start", "core-named-1a2b3c4d"]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(workBranch("core-named"));
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches AC-3 a bolt without a record whose work branch exists as a remote-tracking branch exits 3", async () => {
    const env = intentEnv();
    gitSync(
      env.repo,
      "update-ref",
      `refs/remotes/origin/${workBranch("core-named")}`,
      env.tip,
    );
    const before = snapshot(env.repo, env.root);
    const result = await run(env, ["bolt", "start", "core-named-1a2b3c4d"]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(workBranch("core-named"));
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches EC-2 an unknown bolt id exits 3 naming the bolt and creates nothing", async () => {
    const env = intentEnv();
    const before = snapshot(env.repo, env.root);
    const result = await run(env, ["bolt", "start", "core-nothing-1a2b3c4d"]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("core-nothing-1a2b3c4d");
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches EC-2 a legacy intent without a git block exits 3 naming the cause and creates nothing", async () => {
    const env = intentEnv({ legacy: true });
    const before = snapshot(env.repo, env.root);
    const result = await run(env, ["bolt", "start", "core-naming-1a2b3c4d"]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toMatch(/legacy/i);
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches EC-2 a bolt id that is not an id exits 2", async () => {
    const env = intentEnv();
    const result = await run(env, ["bolt", "start", "../etc"]);
    expect(result.code).toBe(2);
  });

  it("follow-up-worktrees AC-1 a bolt whose hash differs from its intent is refused with exit 3 and no branch name is produced", async () => {
    const env = intentEnv();
    const before = snapshot(env.repo, env.root);
    const result = await run(env, ["bolt", "start", "core-foreign-9f8e7d6c"]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(
      `bolt core-foreign-9f8e7d6c does not belong to intent ${INTENT_ID}`,
    );
    expect(snapshot(env.repo, env.root)).toEqual(before);
    expect(
      localBranches(env.repo).filter((name) => name.includes("9f8e7d6c")),
    ).toEqual([]);
  });

  it.each(INVALID_REFS)(
    "follow-up-worktrees AC-5 bolt start with base_branch with $label exits 7 naming the key and creates nothing",
    async ({ value }) => {
      const env = intentEnv({
        extraYaml: { base_branch: JSON.stringify(value) },
      });
      const before = snapshot(env.repo, env.root);
      const result = await run(env, ["bolt", "start", "core-naming-1a2b3c4d"]);
      expect(result.code, result.err).toBe(7);
      expect(result.err).toContain("base_branch");
      expect(snapshot(env.repo, env.root)).toEqual(before);
    },
  );
});

describe("stage start", () => {
  it("start-stage-and-bolt-branches AC-4 stage start operations creates the branch and worktree from the topic tip and records operations_branch in requirements.md", async () => {
    const env = intentEnv();
    const path = join(env.root, `${DEMO_DIR}--operations--${INTENT_ID}`);
    const result = await run(env, [
      "stage",
      "start",
      "--intent",
      INTENT_ID,
      "--stage",
      "operations",
    ]);
    expect(result.code, result.err).toBe(0);
    expect(
      gitSync(env.repo, "rev-parse", `refs/heads/${DEMO_OPERATIONS}`),
    ).toBe(env.tip);
    expect(worktreeOf(env.repo, DEMO_OPERATIONS)).toBe(path);
    const requirements = join(path, REQUIREMENTS_PATH);
    expect(blockOf(requirements)).toMatchObject({
      topic_branch: DEMO_TOPIC,
      base_branch: "dev",
      inception_branch: DEMO_INCEPTION,
      operations_branch: DEMO_OPERATIONS,
      operations_worktree: path,
    });
    expect(readFileSync(requirements, "utf8")).toContain("phase: construction");
    expect(gitSync(env.topicDir, "status", "--porcelain")).toBe("");
  });

  it("start-stage-and-bolt-branches AC-4 a second stage start for operations exits 3 because the branch exists", async () => {
    const env = intentEnv();
    const argv = [
      "stage",
      "start",
      "--intent",
      INTENT_ID,
      "--stage",
      "operations",
    ];
    expect((await run(env, argv)).code).toBe(0);
    const before = snapshot(env.repo, env.root);
    const second = await run(env, argv);
    expect(second.code, second.err).toBe(3);
    expect(second.err).toContain(DEMO_OPERATIONS);
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches EC-1 stage start inception for an intent with a recorded inception branch exits 3 with the recorded branch and worktree", async () => {
    const env = intentEnv();
    const before = snapshot(env.repo, env.root);
    const result = await run(env, [
      "stage",
      "start",
      "--intent",
      INTENT_ID,
      "--stage",
      "inception",
    ]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(DEMO_INCEPTION);
    expect(result.err).toContain(
      join(env.root, `${DEMO_DIR}--inception--${INTENT_ID}`),
    );
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches AC-4 an unknown intent exits 3 and creates nothing", async () => {
    const env = intentEnv();
    const before = snapshot(env.repo, env.root);
    const result = await run(env, [
      "stage",
      "start",
      "--intent",
      "ghost-0a0a0a0a",
      "--stage",
      "operations",
    ]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("ghost-0a0a0a0a");
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("start-stage-and-bolt-branches AC-4 a stage other than inception and operations exits 2", async () => {
    const env = intentEnv();
    const result = await run(env, [
      "stage",
      "start",
      "--intent",
      INTENT_ID,
      "--stage",
      "construction",
    ]);
    expect(result.code).toBe(2);
  });

  it.each(INVALID_REFS)(
    "follow-up-worktrees AC-5 stage start with base_branch with $label exits 7 naming the key and creates nothing",
    async ({ value }) => {
      const env = intentEnv({
        extraYaml: { base_branch: JSON.stringify(value) },
      });
      const before = snapshot(env.repo, env.root);
      const result = await run(env, [
        "stage",
        "start",
        "--intent",
        INTENT_ID,
        "--stage",
        "operations",
      ]);
      expect(result.code, result.err).toBe(7);
      expect(result.err).toContain("base_branch");
      expect(snapshot(env.repo, env.root)).toEqual(before);
    },
  );
});
