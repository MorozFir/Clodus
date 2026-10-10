// EN: Repro tests of the review findings of round 1 for the start commands (f-3fe6c9569dce, f-c0f5c3a549bf,
// EN: f-f46a82dc8661, f-3b09016aee5d, f-27fae6b0f7e0, f-0acd2b19546d, f-2901ef4e8902). Each test states the behavior
// EN: required by the criterion; the commands run in process on temporary repositories with a bare local remote.
// RU: Тесты-воспроизведения замечаний ревью раунда 1 для команд start (f-3fe6c9569dce, f-c0f5c3a549bf,
// RU: f-f46a82dc8661, f-3b09016aee5d, f-27fae6b0f7e0, f-0acd2b19546d, f-2901ef4e8902). Каждый тест описывает поведение,
// RU: требуемое критерием; команды выполняются в процессе на временных репозиториях с локальным bare-remote.
import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ExecTimeoutError } from "../../shared/errors.js";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  hasBranch,
  localBranches,
  makeRealTempDir,
  makeRepoWithRemote,
  runGitCli,
  worktreeList,
  worktreeOf,
  type CliRun,
} from "../test-helpers.js";
import { createOrcaClient, type OrcaExec } from "../worktree/orca-client.js";
import { FakeOrca, type CreateMode } from "../worktree/test-helpers.js";
import type { GitCliDeps } from "./start-context.js";

afterEach(cleanupTempDirs);

const NOW = "2026-10-10T12:00:00Z";
const clock = (): Date => new Date(NOW);

const TOPIC = "feature/demo";
const TOPIC_DIR = "feature-demo";
const INCEPTION = `${TOPIC}--inception--${INTENT_ID}`;
const OPERATIONS = `${TOPIC}--operations--${INTENT_ID}`;
const REQUIREMENTS = `memory-bank/intents/${INTENT_ID}/requirements.md`;
const CONSTRUCTION_LOG = `memory-bank/intents/${INTENT_ID}/units/core/construction-log.md`;
const RENAMED = `${TOPIC}--construction--renamed--${INTENT_ID}`;
const BASE_ARGV = ["bolt", "start"];

const workBranch = (segment: string): string =>
  `${TOPIC}--construction--${segment}--${INTENT_ID}`;

function gitYaml(provider: "git" | "orca", root: string): string {
  return [
    "schema: aidlc-git/v1",
    `worktree_provider: ${provider}`,
    `worktree_root: ${JSON.stringify(root)}`,
    "",
  ].join("\n");
}

function blockOf(file: string): Record<string, unknown> {
  const git = FrontmatterDocument.parse(readFileSync(file)).get("git");
  return (git ?? {}) as Record<string, unknown>;
}

function boltMd(
  id: string,
  options: {
    requires?: readonly string[];
    git?: Record<string, string | null>;
  } = {},
): string {
  const lines = [
    "---",
    `id: ${id}`,
    "unit: core",
    `intent: ${INTENT_ID}`,
    "type: tdd-verified-construction-bolt",
    "status: planned",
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

interface Env {
  readonly repo: string;
  readonly bare: string;
  readonly root: string;
  readonly topicDir: string;
  readonly integrated: string;
  readonly orca: FakeOrca;
  readonly deps: GitCliDeps;
}

// EN: A topic branch with committed artifacts: an integrated bolt, an open bolt, a bolt that records a branch that
// EN: exists, and planned bolts; `files` are committed on top.
// RU: Ветка topic с закоммиченными артефактами: интегрированный болт, открытый болт, болт с записанной существующей
// RU: веткой и запланированные болты; `files` коммитятся сверху.
function intentEnv(
  options: {
    provider?: "git" | "orca";
    recordedProvider?: "git" | "orca";
    files?: Record<string, string>;
    createModes?: readonly CreateMode[];
    reachable?: boolean;
    reason?: string;
    statusError?: string;
    orca?: FakeOrca;
  } = {},
): Env {
  const { repo, bare } = makeRepoWithRemote();
  const root = makeRealTempDir("aidlc-wtroot-");
  const topicDir = join(root, TOPIC_DIR);
  gitSync(repo, "worktree", "add", "-q", "-b", TOPIC, topicDir, "origin/dev");
  writeFiles(topicDir, { "src/core-base.txt": "integrated work\n" });
  gitSync(topicDir, "add", "-A");
  gitSync(topicDir, "commit", "-q", "-m", "integrate core-base");
  const integrated = gitSync(topicDir, "rev-parse", "HEAD");
  gitSync(repo, "branch", RENAMED, "origin/dev");
  const recorded = (
    commit: string | null,
    branch = workBranch("other"),
  ): Record<string, string | null> => ({
    provider: "git",
    branch,
    worktree: "/gone/other",
    base_commit: integrated,
    integrated_commit: commit,
  });
  writeFiles(topicDir, {
    "memory-bank/git.yaml": gitYaml(options.provider ?? "git", root),
    [REQUIREMENTS]: [
      "---",
      `intent: ${INTENT_ID}`,
      "phase: construction",
      "git:",
      `  topic_branch: ${TOPIC}`,
      "  base_branch: dev",
      `  topic_worktree: ${JSON.stringify(topicDir)}`,
      `  inception_branch: ${INCEPTION}`,
      `  inception_worktree: ${JSON.stringify(join(root, `${TOPIC_DIR}--inception--${INTENT_ID}`))}`,
      "  operations_branch: null",
      `  provider: ${options.recordedProvider ?? "git"}`,
      "---",
      "",
      "# Requirements",
      "",
    ].join("\n"),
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
    "memory-bank/bolts/core-blocked-1a2b3c4d/bolt.md": boltMd(
      "core-blocked-1a2b3c4d",
      { requires: ["core-base-1a2b3c4d", "core-open-1a2b3c4d"] },
    ),
    "memory-bank/bolts/core-rec-1a2b3c4d/bolt.md": boltMd("core-rec-1a2b3c4d", {
      git: recorded(null, RENAMED),
    }),
    ...(options.files ?? {}),
  });
  gitSync(topicDir, "add", "-A");
  gitSync(topicDir, "commit", "-q", "-m", "record artifacts");
  const orca =
    options.orca ??
    new FakeOrca({
      repo,
      root: makeRealTempDir("aidlc-orca-"),
      ...(options.createModes === undefined
        ? {}
        : { createModes: options.createModes }),
      ...(options.reachable === undefined
        ? {}
        : { reachable: options.reachable }),
      ...(options.reason === undefined ? {} : { reason: options.reason }),
      ...(options.statusError === undefined
        ? {}
        : { statusError: options.statusError }),
    });
  return {
    repo,
    bare,
    root,
    topicDir,
    integrated,
    orca,
    deps: { orca, now: clock },
  };
}

function run(
  env: Env,
  argv: readonly string[],
  cwd: string = env.topicDir,
): Promise<CliRun> {
  return runGitCli(cwd, argv, {}, env.deps);
}

// ---------------------------------------------------------------------------------------------------------------------
// f-3fe6c9569dce
// ---------------------------------------------------------------------------------------------------------------------

describe("fallback from Orca to git is a warning", () => {
  it("f-3fe6c9569dce an unreachable runtime logs the reason at warn level without --log-level", async () => {
    const env = intentEnv({
      provider: "orca",
      reachable: false,
      reason: "the Orca app is not running",
    });
    const result = await run(env, [...BASE_ARGV, "core-naming-1a2b3c4d"]);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toMatch(/^warn: .*the Orca app is not running/m);
    expect(env.orca.createCalls).toEqual([]);
  });

  it("f-3fe6c9569dce a failed runtime check logs the reason at warn level without --log-level", async () => {
    const env = intentEnv({
      provider: "orca",
      statusError: "orca status could not be run",
    });
    const result = await run(env, [...BASE_ARGV, "core-naming-1a2b3c4d"]);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toMatch(/^warn: .*orca status could not be run/m);
  });

  it("f-3fe6c9569dce an Orca create that fails logs the reason at warn level without --log-level", async () => {
    const env = intentEnv({ provider: "orca", createModes: ["fail"] });
    const result = await run(env, [...BASE_ARGV, "core-naming-1a2b3c4d"]);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toMatch(/^warn: .*orca worktree create failed/m);
    expect(worktreeOf(env.repo, workBranch("core-naming"))).toBe(
      join(env.root, `${TOPIC_DIR}--construction--core-naming--${INTENT_ID}`),
    );
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// f-c0f5c3a549bf
// ---------------------------------------------------------------------------------------------------------------------

describe("log path that is a symlink", () => {
  it("f-c0f5c3a549bf bolt start refuses with exit 3 when the construction log is a committed symlink and writes nothing outside the worktree", async () => {
    const outside = makeTempDir("aidlc-outside-");
    const secret = join(outside, "secret");
    writeFiles(outside, { secret: "TOKEN=abc\n" });
    const env = intentEnv();
    unlinkSync(join(env.topicDir, CONSTRUCTION_LOG));
    symlinkSync(secret, join(env.topicDir, CONSTRUCTION_LOG));
    gitSync(env.topicDir, "add", "-A");
    gitSync(env.topicDir, "commit", "-q", "-m", "log as a symlink");
    const result = await run(env, [...BASE_ARGV, "core-naming-1a2b3c4d"]);
    expect(result.code, result.err).toBe(3);
    expect(readFileSync(secret, "utf8")).toBe("TOKEN=abc\n");
    const log = join(
      env.root,
      `${TOPIC_DIR}--construction--core-naming--${INTENT_ID}`,
      CONSTRUCTION_LOG,
    );
    if (lstatExists(log)) {
      expect(lstatSync(log).isSymbolicLink()).toBe(true);
    }
  });
});

function lstatExists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// f-f46a82dc8661
// ---------------------------------------------------------------------------------------------------------------------

// EN: A checkout of a branch below the topic whose tree differs from the topic tip.
// RU: Checkout ветки на основе topic, дерево которой отличается от вершины topic.
function inceptionCheckout(env: Env, files: Record<string, string>): string {
  const other = join(env.root, "inception-checkout");
  gitSync(env.repo, "worktree", "add", "-q", "-b", INCEPTION, other, TOPIC);
  writeFiles(other, files);
  gitSync(other, "add", "-A");
  gitSync(other, "commit", "-q", "-m", "plan on the inception branch");
  return other;
}

describe("bolt.md is read from the topic tip", () => {
  it("f-f46a82dc8661 a bolt planned only on the inception branch is refused with exit 3 and no stub bolt.md or branch is created", async () => {
    const env = intentEnv();
    const other = inceptionCheckout(env, {
      "memory-bank/bolts/core-new-1a2b3c4d/bolt.md":
        boltMd("core-new-1a2b3c4d"),
    });
    const before = snapshot(env.repo, env.root);
    const result = await run(env, [...BASE_ARGV, "core-new-1a2b3c4d"], other);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("core-new-1a2b3c4d");
    expect(hasBranch(env.repo, workBranch("core-new"))).toBe(false);
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("f-f46a82dc8661 requires_bolts of the topic tip decide, not those of the current tree", async () => {
    const env = intentEnv();
    const other = inceptionCheckout(env, {
      "memory-bank/bolts/core-blocked-1a2b3c4d/bolt.md": boltMd(
        "core-blocked-1a2b3c4d",
      ),
    });
    const before = snapshot(env.repo, env.root);
    const result = await run(
      env,
      [...BASE_ARGV, "core-blocked-1a2b3c4d"],
      other,
    );
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("core-open-1a2b3c4d");
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });

  it("f-f46a82dc8661 the recorded git block of the topic tip decides, not that of the current tree", async () => {
    const env = intentEnv();
    const other = inceptionCheckout(env, {
      "memory-bank/bolts/core-rec-1a2b3c4d/bolt.md":
        boltMd("core-rec-1a2b3c4d"),
    });
    const before = snapshot(env.repo, env.root);
    const result = await run(env, [...BASE_ARGV, "core-rec-1a2b3c4d"], other);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain(RENAMED);
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// f-3b09016aee5d
// ---------------------------------------------------------------------------------------------------------------------

describe("a bolt that is integrated is not started again", () => {
  it("f-3b09016aee5d a bolt with a recorded integrated_commit whose branch was deleted exits 3 and creates nothing", async () => {
    const env = intentEnv();
    expect(hasBranch(env.repo, workBranch("core-base"))).toBe(false);
    const before = snapshot(env.repo, env.root);
    const result = await run(env, [...BASE_ARGV, "core-base-1a2b3c4d"]);
    expect(result.code, result.err).toBe(3);
    expect(result.err).toContain("core-base-1a2b3c4d");
    expect(result.err).toMatch(/integrated/);
    expect(hasBranch(env.repo, workBranch("core-base"))).toBe(false);
    expect(snapshot(env.repo, env.root)).toEqual(before);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// f-27fae6b0f7e0
// ---------------------------------------------------------------------------------------------------------------------

type OrcaReply = (
  repo: string,
  argv: readonly string[],
) => Promise<{
  status: number | null;
  stdout: string;
  stderr: string;
}>;

// EN: Orca client over the real parser with a scripted program: `status` reports a reachable runtime, `create` is
// EN: answered by `reply` after the worktree was made (or not).
// RU: Клиент Orca с настоящим разбором ответов и сценарным запуском: `status` сообщает о доступной среде, на `create`
// RU: отвечает `reply` после создания (или без создания) worktree.
function scriptedOrca(
  repo: string,
  reply: OrcaReply,
): { exec: OrcaExec; creates: () => number } {
  let creates = 0;
  const exec: OrcaExec = async (argv) => {
    if (argv[1] === "status") {
      return {
        status: 0,
        stdout: JSON.stringify({
          ok: true,
          result: { runtime: { reachable: true } },
        }),
        stderr: "",
      };
    }
    creates += 1;
    return reply(repo, argv);
  };
  return { exec, creates: () => creates };
}

function orcaMade(repo: string, branch: string): { path: string } {
  const path = join(makeRealTempDir("aidlc-orca-wt-"), "wt");
  gitSync(repo, "worktree", "add", "-q", "-b", branch, path, "origin/dev");
  return { path };
}

describe("only a definite failure of Orca create falls back to git", () => {
  const AMBIGUOUS: Array<{ label: string; reply: OrcaReply }> = [
    {
      label: "an ok reply without head",
      reply: (repo) => {
        const { path } = orcaMade(repo, "orca-made");
        return Promise.resolve({
          status: 0,
          stdout: JSON.stringify({
            ok: true,
            result: { worktree: { path, branch: "orca-made" } },
          }),
          stderr: "",
        });
      },
    },
    {
      label: "an ok reply that is not JSON",
      reply: (repo) => {
        orcaMade(repo, "orca-made");
        return Promise.resolve({
          status: 0,
          stdout: "worktree created\n",
          stderr: "",
        });
      },
    },
    {
      label: "an ok reply without a worktree object",
      reply: (repo) => {
        orcaMade(repo, "orca-made");
        return Promise.resolve({
          status: 0,
          stdout: JSON.stringify({ ok: true, result: { worktree: "wt" } }),
          stderr: "",
        });
      },
    },
    {
      label: "a timeout of the program",
      reply: (repo) => {
        orcaMade(repo, "orca-made");
        return Promise.reject(
          new ExecTimeoutError(["orca", "worktree", "create"], 120000),
        );
      },
    },
  ];

  it.each(AMBIGUOUS)(
    "f-27fae6b0f7e0 $label exits 3 and the git provider creates no second worktree",
    async ({ reply }) => {
      const { repo } = makeRepoWithRemote();
      const root = makeRealTempDir("aidlc-wtroot-");
      writeFiles(repo, { "memory-bank/git.yaml": gitYaml("orca", root) });
      const scripted = scriptedOrca(repo, reply);
      const orca = createOrcaClient({ exec: scripted.exec, cwd: repo });
      const result = await runGitCli(
        repo,
        [
          "topic",
          "start",
          "--type",
          "feature",
          "--name",
          "demo",
          "--intent",
          INTENT_ID,
        ],
        {},
        { orca, now: clock },
      );
      expect(result.code, result.err).toBe(3);
      expect(scripted.creates()).toBe(1);
      expect(worktreeOf(repo, TOPIC)).toBeUndefined();
      expect(hasBranch(repo, TOPIC)).toBe(false);
      expect(existsSync(join(root, TOPIC_DIR))).toBe(false);
    },
  );
});

// ---------------------------------------------------------------------------------------------------------------------
// f-0acd2b19546d
// ---------------------------------------------------------------------------------------------------------------------

describe("stage start records the provider that created the stage worktree", () => {
  it("f-0acd2b19546d a stage worktree created through Orca is recorded with provider orca when the topic records git", async () => {
    const env = intentEnv({ provider: "orca", recordedProvider: "git" });
    const result = await run(env, [
      "stage",
      "start",
      "--intent",
      INTENT_ID,
      "--stage",
      "operations",
    ]);
    expect(result.code, result.err).toBe(0);
    const path = env.orca.created[0]?.path ?? "";
    expect(worktreeOf(env.repo, OPERATIONS)).toBe(path);
    expect(blockOf(join(path, REQUIREMENTS))).toMatchObject({
      operations_branch: OPERATIONS,
      operations_worktree: path,
      operations_provider: "orca",
      provider: "git",
    });
  });

  it("f-0acd2b19546d a stage worktree created by the git provider is recorded with provider git when the topic records orca", async () => {
    const env = intentEnv({ provider: "git", recordedProvider: "orca" });
    const result = await run(env, [
      "stage",
      "start",
      "--intent",
      INTENT_ID,
      "--stage",
      "operations",
    ]);
    expect(result.code, result.err).toBe(0);
    const path = worktreeOf(env.repo, OPERATIONS) ?? "";
    expect(path).toBe(join(env.root, `${TOPIC_DIR}--operations--${INTENT_ID}`));
    expect(blockOf(join(path, REQUIREMENTS))).toMatchObject({
      operations_worktree: path,
      operations_provider: "git",
      provider: "orca",
    });
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// f-2901ef4e8902
// ---------------------------------------------------------------------------------------------------------------------

function rawBolt(id: string, requires: string): string {
  return [
    "---",
    `id: ${id}`,
    "unit: core",
    `intent: ${INTENT_ID}`,
    "type: tdd-verified-construction-bolt",
    "status: planned",
    requires,
    "---",
    "",
    `# Bolt: ${id}`,
    "",
  ].join("\n");
}

describe("requires_bolts of an unexpected shape is refused", () => {
  it.each([
    {
      label: "a scalar id",
      id: "core-scalar-1a2b3c4d",
      requires: "requires_bolts: core-ghost-1a2b3c4d",
    },
    {
      label: "a mapping",
      id: "core-mapping-1a2b3c4d",
      requires: "requires_bolts:\n  core-ghost-1a2b3c4d: true",
    },
    {
      label: "a list with a number",
      id: "core-number-1a2b3c4d",
      requires: "requires_bolts:\n  - 42\n  - core-base-1a2b3c4d",
    },
    {
      label: "a list with a nested list",
      id: "core-nested-1a2b3c4d",
      requires:
        "requires_bolts:\n  - core-base-1a2b3c4d\n  - [core-ghost-1a2b3c4d]",
    },
  ])(
    "f-2901ef4e8902 $label exits 3 and creates nothing",
    async ({ id, requires }) => {
      const env = intentEnv({
        files: { [`memory-bank/bolts/${id}/bolt.md`]: rawBolt(id, requires) },
      });
      const before = snapshot(env.repo, env.root);
      const result = await run(env, [...BASE_ARGV, id]);
      expect(result.code, result.err).toBe(3);
      expect(result.err).toContain("requires_bolts");
      expect(snapshot(env.repo, env.root)).toEqual(before);
    },
  );
});
