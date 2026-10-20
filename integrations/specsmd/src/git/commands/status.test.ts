// EN: Tests of story report-git-status (AC-1..AC-4, EC-1): `aidlc-git status` reads the git blocks of the artifacts in the
// EN: current tree and reports the state of the branches and worktrees. Temporary repository, no network.
// RU: Тесты истории report-git-status (AC-1..AC-4, EC-1): `aidlc-git status` читает блоки git артефактов в текущем
// RU: дереве и сообщает состояние веток и worktree. Временный репозиторий, без сети.
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  makeRealTempDir,
  makeRepoWithRemote,
  parseSingleJson,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const TOPIC = "feature/demo";
const INCEPTION = `${TOPIC}--inception--${INTENT_ID}`;
const LEGACY = "verification-agents";

interface StatusEnv {
  readonly repo: string;
  readonly topicDir: string;
  readonly inceptionDir: string;
  readonly integrated: string;
  readonly base: string;
  readonly liveDir: string;
}

function bolt(
  id: string,
  intent: string,
  git?: Record<string, string | null>,
  status = "in-progress",
): string {
  const lines = [
    "---",
    `id: ${id}`,
    "unit: core",
    `intent: ${intent}`,
    `status: ${status}`,
  ];
  if (git !== undefined) {
    lines.push("git:");
    for (const [key, value] of Object.entries(git)) {
      lines.push(
        `  ${key}: ${value === null ? "null" : JSON.stringify(value)}`,
      );
    }
  }
  lines.push("---", "", `# Bolt ${id}`, "");
  return lines.join("\n");
}

// EN: An intent with a topic that is ahead of origin/dev, a bolt integrated by a commit with its trailer `Bolt:`
// EN: (worktree already removed), a live bolt
// EN: (branch and worktree exist) and a bolt whose worktree is gone; next to it a finished intent converted without a
// EN: topic branch (`topic_branch: null`) with one complete bolt whose converted block holds only nulls.
// RU: Интент с веткой topic впереди origin/dev, болт, интегрированный коммитом с его трейлером `Bolt:` (worktree уже
// RU: удален), живой болт (ветка и
// RU: worktree существуют) и болт с исчезнувшим worktree; рядом завершенный интент, преобразованный без ветки topic
// RU: (`topic_branch: null`), с одним завершенным болтом, чей преобразованный блок содержит только null.
function statusEnv(): StatusEnv {
  const { repo } = makeRepoWithRemote();
  const root = makeRealTempDir("aidlc-wtroot-");
  const base = gitSync(repo, "rev-parse", "origin/dev");
  const topicDir = join(root, "feature-demo");
  gitSync(repo, "worktree", "add", "-q", "-b", TOPIC, topicDir, "origin/dev");
  writeFiles(topicDir, { "src/done.txt": "done\n" });
  gitSync(topicDir, "add", "-A");
  gitSync(
    topicDir,
    "commit",
    "-q",
    "-m",
    "integrate core-done",
    "-m",
    `Bolt: core-done-1a2b3c4d\nIntent: ${INTENT_ID}`,
  );
  const integrated = gitSync(topicDir, "rev-parse", "HEAD");
  const inceptionDir = join(root, `feature-demo--inception--${INTENT_ID}`);
  gitSync(repo, "worktree", "add", "-q", "-b", INCEPTION, inceptionDir, TOPIC);
  const liveBranch = `${TOPIC}--construction--core-live--${INTENT_ID}`;
  const liveDir = join(
    root,
    `feature-demo--construction--core-live--${INTENT_ID}`,
  );
  gitSync(repo, "worktree", "add", "-q", "-b", liveBranch, liveDir, TOPIC);
  const goneBranch = `${TOPIC}--construction--core-gone--${INTENT_ID}`;
  const goneDir = join(
    root,
    `feature-demo--construction--core-gone--${INTENT_ID}`,
  );
  gitSync(repo, "worktree", "add", "-q", "-b", goneBranch, goneDir, TOPIC);
  rmSync(goneDir, { recursive: true, force: true });
  const doneBranch = `${TOPIC}--construction--core-done--${INTENT_ID}`;
  const doneDir = join(
    root,
    `feature-demo--construction--core-done--${INTENT_ID}`,
  );
  writeFiles(repo, {
    [`memory-bank/intents/${INTENT_ID}/requirements.md`]: `---\nintent: ${INTENT_ID}\nphase: construction\ngit:\n  schema: aidlc-git-state/v2\n  topic_branch: ${TOPIC}\n  target_branch: dev\n  topic_worktree: ${JSON.stringify(topicDir)}\n  provider: git\n---\n\n# Requirements\n`,
    [`memory-bank/intents/${LEGACY}/requirements.md`]: `---\nintent: ${LEGACY}\nphase: inception\nstatus: complete\ngit:\n  schema: aidlc-git-state/v2\n  topic_branch: null\n  target_branch: dev\n  topic_worktree: null\n---\n\n# Requirements: ${LEGACY}\n`,
    "memory-bank/bolts/core-done-1a2b3c4d/bolt.md": bolt(
      "core-done-1a2b3c4d",
      INTENT_ID,
      {
        provider: "git",
        branch: doneBranch,
        worktree: doneDir,
        base_commit: base,
      },
    ),
    "memory-bank/bolts/core-live-1a2b3c4d/bolt.md": bolt(
      "core-live-1a2b3c4d",
      INTENT_ID,
      {
        provider: "orca",
        branch: liveBranch,
        worktree: liveDir,
        base_commit: base,
      },
    ),
    "memory-bank/bolts/core-gone-1a2b3c4d/bolt.md": bolt(
      "core-gone-1a2b3c4d",
      INTENT_ID,
      {
        provider: "git",
        branch: goneBranch,
        worktree: goneDir,
        base_commit: base,
      },
    ),
    "memory-bank/bolts/legacy-bolt/bolt.md": bolt(
      "legacy-bolt",
      LEGACY,
      {
        schema: "aidlc-git-state/v2",
        provider: null,
        branch: null,
        worktree: null,
        base_commit: null,
      },
      "complete",
    ),
  });
  gitSync(repo, "add", "-A");
  gitSync(repo, "commit", "-q", "-m", "record artifacts");
  return { repo, topicDir, inceptionDir, integrated, base, liveDir };
}

interface IntentJson {
  readonly intent: string;
  readonly topic: Record<string, unknown> | null;
  readonly bolts: Record<string, unknown>[];
}

async function statusJson(
  repo: string,
  extra: readonly string[] = [],
): Promise<{
  code: number;
  intents: IntentJson[];
  json: Record<string, unknown>;
}> {
  const result = await runGitCli(repo, ["status", ...extra, "--json"]);
  const json = parseSingleJson(result.out);
  const intents =
    ((json["result"] ?? {}) as { intents?: IntentJson[] }).intents ?? [];
  return { code: result.code, intents, json };
}

describe("status", () => {
  it("report-git-status AC-1 lists the topic and every bolt with provider, worktree and the state integrated, unmerged or missing", async () => {
    const env = statusEnv();
    const dirty = gitSync(env.repo, "status", "--porcelain");
    const { code, intents } = await statusJson(env.repo, [
      "--intent",
      INTENT_ID,
    ]);
    expect(code).toBe(0);
    expect(intents).toHaveLength(1);
    const [intent] = intents;
    expect(intent).not.toHaveProperty("legacy");
    expect(intent).toMatchObject({
      intent: INTENT_ID,
      topic: {
        branch: TOPIC,
        worktree: env.topicDir,
        provider: "git",
        state: "unmerged",
      },
    });
    // EN: Stage entries no longer exist (remove-stage-branches). RU: Записей стадий больше нет (remove-stage-branches).
    expect(intent).not.toHaveProperty("inception");
    expect(intent).not.toHaveProperty("operations");
    expect(intent?.bolts).toHaveLength(3);
    expect(intent?.bolts[0]).toMatchObject({
      bolt: "core-done-1a2b3c4d",
      provider: "git",
      branch: `${TOPIC}--construction--core-done--${INTENT_ID}`,
      base_commit: env.base,
      merge_commit: env.integrated,
      state: "integrated",
    });
    expect(intent?.bolts[1]).toMatchObject({
      bolt: "core-gone-1a2b3c4d",
      provider: "git",
      state: "missing",
    });
    expect(intent?.bolts[2]).toMatchObject({
      bolt: "core-live-1a2b3c4d",
      provider: "orca",
      worktree: env.liveDir,
      base_commit: env.base,
      state: "unmerged",
    });
    expect(gitSync(env.repo, "status", "--porcelain")).toBe(dirty);
  });

  it("report-git-status AC-1 the text output has a line per bolt with its state, provider, branch and worktree", async () => {
    const env = statusEnv();
    const result = await runGitCli(env.repo, ["status", "--intent", INTENT_ID]);
    expect(result.code, result.err).toBe(0);
    const line = (id: string): string =>
      result.out.split("\n").find((candidate) => candidate.includes(id)) ?? "";
    expect(line("core-done-1a2b3c4d")).toContain("integrated");
    expect(line("core-done-1a2b3c4d")).toContain("git");
    expect(line("core-live-1a2b3c4d")).toContain("unmerged");
    expect(line("core-live-1a2b3c4d")).toContain("orca");
    expect(line("core-live-1a2b3c4d")).toContain(env.liveDir);
    expect(line("core-gone-1a2b3c4d")).toContain("missing");
    expect(result.out).toContain(TOPIC);
  });

  it("report-git-status AC-2 a recorded worktree path that no longer exists is reported as missing", async () => {
    const env = statusEnv();
    rmSync(env.topicDir, { recursive: true, force: true });
    rmSync(env.liveDir, { recursive: true, force: true });
    const { intents } = await statusJson(env.repo, ["--intent", INTENT_ID]);
    expect(intents[0]?.topic).toMatchObject({
      branch: TOPIC,
      worktree: env.topicDir,
      state: "missing",
    });
    expect(
      intents[0]?.bolts.find((item) => item["bolt"] === "core-live-1a2b3c4d"),
    ).toMatchObject({ state: "missing", worktree: env.liveDir });
  });

  it("report-git-status AC-3 legacy-path-removal#AC-4 a converted intent with topic_branch null has no topic entry, no legacy field and its complete bolt without an integration is missing", async () => {
    const env = statusEnv();
    const { code, intents } = await statusJson(env.repo, ["--intent", LEGACY]);
    expect(code).toBe(0);
    expect(intents).toHaveLength(1);
    expect(intents[0]).toMatchObject({ intent: LEGACY, topic: null });
    expect(intents[0]).not.toHaveProperty("legacy");
    expect(intents[0]).not.toHaveProperty("inception");
    expect(intents[0]).not.toHaveProperty("operations");
    expect(intents[0]?.bolts).toEqual([
      expect.objectContaining({
        bolt: "legacy-bolt",
        branch: null,
        state: "missing",
      }),
    ]);
    const text = await runGitCli(env.repo, ["status", "--intent", LEGACY]);
    expect(text.code, text.err).toBe(0);
    expect(text.out).not.toContain("legacy)");
  });

  it("report-git-status AC-4 --json prints one object with the intents under result and the same data as the text output", async () => {
    const env = statusEnv();
    const { json, intents } = await statusJson(env.repo, [
      "--intent",
      INTENT_ID,
    ]);
    expect(json).toMatchObject({
      schema: "aidlc-git-result/v1",
      command: "status",
      ok: true,
      exit_code: 0,
    });
    const text = await runGitCli(env.repo, ["status", "--intent", INTENT_ID]);
    for (const item of intents[0]?.bolts ?? []) {
      const line =
        text.out
          .split("\n")
          .find((candidate) => candidate.includes(String(item["bolt"]))) ?? "";
      expect(line).toContain(String(item["state"]));
      expect(line).toContain(String(item["provider"]));
      expect(line).toContain(String(item["branch"]));
      expect(line).toContain(String(item["worktree"]));
    }
  });

  it("report-git-status EC-1 an unknown --intent exits 3 naming the intent", async () => {
    const env = statusEnv();
    const result = await runGitCli(env.repo, [
      "status",
      "--intent",
      "ghost-0a0a0a0a",
    ]);
    expect(result.code).toBe(3);
    expect(result.err).toContain("ghost-0a0a0a0a");
    const json = await runGitCli(env.repo, [
      "status",
      "--intent",
      "ghost-0a0a0a0a",
      "--json",
    ]);
    expect(json.code).toBe(3);
    expect(parseSingleJson(json.out)).toMatchObject({
      ok: false,
      exit_code: 3,
    });
  });

  it("report-git-status EC-1 without --intent every intent of memory-bank/intents in the current tree is listed", async () => {
    const env = statusEnv();
    const { code, intents } = await statusJson(env.repo);
    expect(code).toBe(0);
    expect(intents.map((item) => item.intent)).toEqual([INTENT_ID, LEGACY]);
    for (const item of intents) {
      expect(item).not.toHaveProperty("legacy");
    }
  });

  it("report-git-status EC-1 an --intent that is not an id exits 2", async () => {
    const env = statusEnv();
    const result = await runGitCli(env.repo, ["status", "--intent", "../x"]);
    expect(result.code).toBe(2);
  });
});
