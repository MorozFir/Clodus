// EN: Trusted level source for decisions taken in a bolt worktree (runner-plan PC-5): the level comes from the topic
// EN: branch or topic worktree named at the gate state's base commit, never from files the worker can edit, and any
// EN: inconsistency makes every decision human.
// RU: Доверенный источник уровня для решений в рабочем дереве болта (runner-plan PC-5): уровень берется из тематической
// RU: ветки или тематического рабочего дерева, названных на базовом коммите состояния ворот, а не из файлов, которые может
// RU: менять рабочий; любое несоответствие делает каждое решение решением человека.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../shared/cli.js";
import {
  PACKAGE_ROOT,
  SELECTION_BLOCK,
  cleanupTempDirs,
  gitSync,
  makeExecutable,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { createGateCli } from "../gate/loop/gate-cli.js";
import { BOLT, NODE, Project } from "../gate/loop/test-helpers.js";
import { runDecideAllowedCommand, type CommandResult } from "./commands.js";
import { resolveTrustedLevel } from "./trusted-root.js";

afterEach(cleanupTempDirs);

const NOW = "2026-10-20T14:00:00Z";
const INTENT = "demo-intent-1a2b3c4d";
const BOLT_MD = `memory-bank/bolts/${BOLT}/bolt.md`;
const REQUIREMENTS = `memory-bank/intents/${INTENT}/requirements.md`;
const PROJECT_FILE = "memory-bank/autonomy.yaml";
const STATE = `memory-bank/bolts/${BOLT}/verification/state.json`;

function requirements(
  level: string,
  topicBranch: string,
  topicWorktree: string,
): string {
  return `---\nintent: ${INTENT}\nstatus: construction\nautonomy: ${level}\ngit:\n  topic_branch: ${topicBranch}\n  base_branch: dev\n  topic_worktree: ${topicWorktree}\n---\n\n# Requirements\n`;
}

interface Bench {
  readonly project: Project;
  readonly topic: string;
  readonly worktree: string;
}

// EN: A topic work tree on branch `main` (level `level`) and a bolt worktree on `bolt/<bolt>` created from it.
// RU: Тематическое рабочее дерево на ветке `main` (уровень `level`) и рабочее дерево болта `bolt/<bolt>`, созданное из него.
function bench(level = "supervised", topicBranch = "main"): Bench {
  const project = new Project();
  const topic = realpathSync(project.root);
  project.write({
    [BOLT_MD]: `---\nid: ${BOLT}\nunit: demo-unit\nintent: ${INTENT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\n${SELECTION_BLOCK}---\n\n# Bolt\n`,
    [REQUIREMENTS]: requirements(level, topicBranch, topic),
  });
  project.commitAll("attach the bolt to the intent");
  const worktree = join(realpathSync(makeTempDir("aidlc-bolt-wt-")), "wt");
  project.git("worktree", "add", "-q", "-b", `bolt/${BOLT}`, worktree);
  return { project, topic, worktree };
}

async function gateIn(
  cwd: string,
  ...argv: string[]
): Promise<{ code: number; output: string }> {
  let output = "";
  const code = await runCli(createGateCli(), [...argv, "--json"], {
    stdout: (text) => {
      output += text;
    },
    stderr: (text) => {
      output += text;
    },
    env: { AIDLC_GATE_LOCK_TIMEOUT_MS: "400" },
    cwd,
  });
  return { code, output };
}

async function initBolt(worktree: string): Promise<void> {
  const run = await gateIn(worktree, "init", "--bolt", BOLT);
  expect(run.code, run.output).toBe(0);
}

// EN: The worker raises its own level inside the bolt worktree and commits the edit.
// RU: Рабочий повышает собственный уровень в рабочем дереве болта и фиксирует правку.
function workerRaises(b: Bench): void {
  writeFiles(b.worktree, {
    [REQUIREMENTS]: requirements("autonomous", "main", b.worktree),
    [PROJECT_FILE]: "schema: aidlc-autonomy/v1\ndefault_level: autonomous\n",
  });
  gitSync(b.worktree, "add", "-A");
  gitSync(b.worktree, "commit", "-q", "-m", "raise level");
}

function decideIn(root: string, ...argv: string[]): Promise<CommandResult> {
  return runDecideAllowedCommand(["--intent", INTENT, ...argv, "--json"], {
    root,
    now: () => NOW,
  });
}

function parsed(result: CommandResult): Record<string, unknown> {
  expect(result.exitCode, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

describe("runner-plan PC-5: trusted level source in a bolt worktree", () => {
  it("PC-5 decide-allowed in a bolt worktree ignores the worker edit of requirements.md and autonomy.yaml", async () => {
    const b = bench("supervised");
    await initBolt(b.worktree);
    workerRaises(b);

    const result = parsed(await decideIn(b.worktree, "--kind", "checkpoint"));

    expect(result["level"]).toBe("supervised");
    expect(result["decision"]).toBe("human");
  });

  it("PC-5 aidlc-gate in a bolt worktree refuses a coordinator checkpoint that only the worker edit allows", async () => {
    const b = bench("supervised");
    await initBolt(b.worktree);
    workerRaises(b);
    const before = readFileSync(join(b.worktree, STATE), "utf8");

    const run = await gateIn(
      b.worktree,
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "plan",
      "--approved-by",
      "hana",
      "--decided-by",
      "coordinator",
    );

    expect(run.code, run.output).not.toBe(0);
    expect(readFileSync(join(b.worktree, STATE), "utf8")).toBe(before);
  });

  it("PC-5 reads the level from the topic worktree checked out on the topic branch", async () => {
    const b = bench("supervised");
    await initBolt(b.worktree);
    writeFiles(b.topic, {
      [REQUIREMENTS]: requirements("autonomous", "main", b.topic),
    });

    const result = parsed(await decideIn(b.worktree, "--kind", "checkpoint"));

    expect(result["level"]).toBe("autonomous");
    expect(result["decision"]).toBe("coordinator");
  });

  it("PC-5 reads the level from the topic branch when the topic worktree is on another branch", async () => {
    const b = bench("supervised");
    await initBolt(b.worktree);
    workerRaises(b);
    b.project.git("checkout", "-q", "-b", "other");
    writeFiles(b.topic, {
      [REQUIREMENTS]: requirements("autonomous", "main", b.topic),
    });
    b.project.commitAll("other branch raises the level");

    const result = parsed(await decideIn(b.worktree, "--kind", "checkpoint"));

    expect(result["level"]).toBe("supervised");
    expect(result["decision"]).toBe("human");
  });

  it("PC-5 fails closed naming state.json when the bolt worktree has no gate state", async () => {
    const b = bench("autonomous");
    workerRaises(b);

    const raw = await decideIn(b.worktree, "--kind", "checkpoint");
    const result = parsed(raw);

    expect(result["decision"]).toBe("human");
    expect(`${raw.stdout}${raw.stderr}`).toContain("state.json");
  });

  it("PC-5 fails closed naming the base commit when it does not exist", async () => {
    const b = bench("autonomous");
    await initBolt(b.worktree);
    const missing = "f".repeat(40);
    const statePath = join(b.worktree, STATE);
    const state = JSON.parse(readFileSync(statePath, "utf8")) as Record<
      string,
      unknown
    >;
    writeFileSync(
      statePath,
      `${JSON.stringify({ ...state, base_commit: missing }, null, 2)}\n`,
    );

    const raw = await decideIn(b.worktree, "--kind", "checkpoint");
    const result = parsed(raw);

    expect(result["decision"]).toBe("human");
    expect(`${raw.stdout}${raw.stderr}`).toContain(missing);
  });

  it("PC-5 fails closed naming the topic branch when it cannot be read", async () => {
    const b = bench("autonomous", "feature/missing");
    await initBolt(b.worktree);
    b.project.git("checkout", "-q", "-b", "other");

    const raw = await decideIn(b.worktree, "--kind", "checkpoint");
    const result = parsed(raw);

    expect(result["decision"]).toBe("human");
    expect(`${raw.stdout}${raw.stderr}`).toContain("feature/missing");
  });

  it("PC-5 resolveTrustedLevel gives the topic level in a bolt worktree and fails closed without a gate state", async () => {
    const withState = bench("supervised");
    await initBolt(withState.worktree);
    workerRaises(withState);
    const withoutState = bench("autonomous");
    workerRaises(withoutState);

    const trusted = await resolveTrustedLevel(withState.worktree, INTENT);
    const closed = await resolveTrustedLevel(withoutState.worktree, INTENT);

    expect(trusted.status).toBe("trusted");
    expect(trusted.status === "trusted" ? trusted.level : null).toBe(
      "supervised",
    );
    expect(closed.status).toBe("fail-closed");
    expect(closed.status === "fail-closed" ? closed.reason : "").toContain(
      "state.json",
    );
  });
});

// ---------------------------------------------------------------------------
// EN: Findings of verification round 1 (f-3eac7346e917, f-5ede7a6da03c).
// RU: Замечания раунда проверки 1 (f-3eac7346e917, f-5ede7a6da03c).
// ---------------------------------------------------------------------------

const EVENTS = `memory-bank/intents/${INTENT}/events.jsonl`;
const RUN_JS = join(PACKAGE_ROOT, "dist", "bin", "aidlc-run.js");
const SYSTEM_PATH = "/usr/local/bin:/usr/bin:/bin";

function decisionLines(root: string): Record<string, unknown>[] {
  const path = join(root, EVENTS);
  if (!existsSync(path)) {
    return [];
  }
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .filter((line) => line["type"] === "decision");
}

// EN: A human checkpoint in the bolt worktree is either logged in an event log or refused with the state unchanged.
// RU: Контрольная точка человека в рабочем дереве болта либо записывается в журнал событий, либо отклоняется без
// RU: изменения состояния.
async function expectCheckpointLoggedOrRefused(b: Bench): Promise<void> {
  const before = readFileSync(join(b.worktree, STATE), "utf8");

  const run = await gateIn(
    b.worktree,
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
  );

  const after = readFileSync(join(b.worktree, STATE), "utf8");
  const recorded = run.code === 0 && after !== before;
  const logged =
    decisionLines(b.topic).length + decisionLines(b.worktree).length;
  expect(
    { recorded, logged: logged > 0 },
    `exit ${String(run.code)}: ${run.output}`,
  ).not.toEqual({ recorded: true, logged: false });
  if (run.code !== 0) {
    expect(after).toBe(before);
  }
  expect(recorded || run.code !== 0, run.output).toBe(true);
}

// EN: A `git` on PATH that fails every branch lookup and forwards the other calls to the system git.
// RU: `git` в PATH, который не выполняет ни одного определения ветки и передает остальные вызовы системному git.
function failingBranchGit(): string {
  const bin = realpathSync(makeTempDir("aidlc-fake-git-"));
  const real = spawnSync("sh", ["-c", "command -v git"], {
    encoding: "utf8",
    env: { PATH: SYSTEM_PATH },
  }).stdout.trim();
  writeFileSync(
    join(bin, "git"),
    `#!/bin/sh\nfor arg in "$@"; do\n  case "$arg" in\n    symbolic-ref|--abbrev-ref|--show-current) echo "fatal: simulated failure" >&2; exit 128 ;;\n  esac\ndone\nexec "${real}" "$@"\n`,
  );
  makeExecutable(join(bin, "git"));
  return bin;
}

describe("runner-plan PC-5: findings of round 1", () => {
  it("PC-5 f-3eac7346e917 a checkpoint in a bolt worktree whose topic worktree is on another branch is logged or refused", async () => {
    const b = bench("supervised");
    await initBolt(b.worktree);
    b.project.git("checkout", "-q", "-b", "other");

    await expectCheckpointLoggedOrRefused(b);
  });

  it("PC-5 f-3eac7346e917 a checkpoint in a bolt worktree whose topic worktree path does not exist is logged or refused", async () => {
    const b = bench("supervised");
    b.project.write({
      [REQUIREMENTS]: requirements(
        "supervised",
        "main",
        join(b.topic, "missing-topic-worktree"),
      ),
    });
    b.project.commitAll("topic worktree moved");
    gitSync(b.worktree, "merge", "-q", "--ff-only", "main");
    await initBolt(b.worktree);

    await expectCheckpointLoggedOrRefused(b);
  });

  it("PC-5 f-5ede7a6da03c a bolt worktree with a detached HEAD fails closed", async () => {
    const b = bench("supervised");
    await initBolt(b.worktree);
    workerRaises(b);
    gitSync(b.worktree, "checkout", "-q", "--detach");

    const trusted = await resolveTrustedLevel(b.worktree, INTENT);
    const decision = parsed(await decideIn(b.worktree, "--kind", "checkpoint"));

    expect(trusted.status).toBe("fail-closed");
    expect(decision["decision"]).toBe("human");
  });

  it("PC-5 f-5ede7a6da03c a failing branch lookup of git in a bolt worktree fails closed", async () => {
    const b = bench("supervised");
    await initBolt(b.worktree);
    workerRaises(b);
    const bin = failingBranchGit();

    const result = spawnSync(
      NODE,
      [
        RUN_JS,
        "decide-allowed",
        "--intent",
        INTENT,
        "--kind",
        "checkpoint",
        "--json",
      ],
      {
        cwd: b.worktree,
        encoding: "utf8",
        env: {
          PATH: `${bin}:${SYSTEM_PATH}`,
          HOME: makeTempDir("aidlc-home-"),
        },
      },
    );

    expect(result.status, result.stderr).toBe(0);
    const output = JSON.parse(result.stdout) as Record<string, unknown>;
    expect(output["decision"], result.stdout).toBe("human");
  });
});

// ---------------------------------------------------------------------------
// EN: Finding of verification round 2 (f-ac492dda34b8): a human decision in a bolt worktree must be recordable.
// RU: Замечание раунда проверки 2 (f-ac492dda34b8): решение человека в рабочем дереве болта должно быть записываемым.
// ---------------------------------------------------------------------------

// EN: Decision lines of the bolt in every `events.jsonl` below `dir` (outside `.git`).
// RU: Строки решений болта во всех `events.jsonl` внутри `dir` (вне `.git`).
function decisionLinesBelow(dir: string): Record<string, unknown>[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter(
      (path) =>
        (path === "events.jsonl" || path.endsWith("/events.jsonl")) &&
        !path.startsWith(".git/"),
    )
    .flatMap((path) =>
      readFileSync(join(dir, path), "utf8")
        .split("\n")
        .filter((line) => line !== "")
        .map((line) => JSON.parse(line) as Record<string, unknown>),
    )
    .filter((line) => line["type"] === "decision" && line["bolt"] === BOLT);
}

describe("runner-plan PC-5: findings of round 2", () => {
  it("PC-5 f-ac492dda34b8 a human checkpoint in a bolt worktree whose topic worktree is gone and whose main work tree lacks the intent is recorded once or refused with a working remedy", async () => {
    const b = bench("supervised");
    b.project.write({
      [REQUIREMENTS]: requirements(
        "supervised",
        "main",
        join(b.topic, "removed-topic-worktree"),
      ),
    });
    b.project.commitAll("topic worktree recorded at a removed path");
    gitSync(b.worktree, "merge", "-q", "--ff-only", "main");
    await initBolt(b.worktree);
    b.project.git("checkout", "-q", "-b", "without-intent");
    b.project.git("rm", "-rq", `memory-bank/intents/${INTENT}`);
    b.project.git("commit", "-q", "-m", "drop the intent");
    const before = readFileSync(join(b.worktree, STATE), "utf8");

    const run = await gateIn(
      b.worktree,
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "plan",
      "--approved-by",
      "hana",
    );

    const after = readFileSync(join(b.worktree, STATE), "utf8");
    if (run.code === 0) {
      const state = JSON.parse(after) as {
        checkpoints: Record<string, { approved_by?: string } | null>;
      };
      expect(state.checkpoints["plan"]?.approved_by, run.output).toBe("hana");
      expect(
        decisionLinesBelow(b.topic).length +
          decisionLinesBelow(b.worktree).length,
        run.output,
      ).toBe(1);
    } else {
      expect(after).toBe(before);
      expect(run.output).not.toContain(
        "run the command in the coordinator work tree",
      );
      expect(run.output).toContain("topic_worktree");
    }
  });
});
