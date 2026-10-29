// EN: `aidlc-run decide-allowed` hardening (runner-plan PC-6..PC-8): launcher forms are classified as the hook classifies
// EN: them, budget raises below `autonomous` stay human, and an unreadable bolt state turns a coordinator decision human.
// RU: Усиление `aidlc-run decide-allowed` (runner-plan PC-6..PC-8): формы запуска классифицируются так же, как в хуке,
// RU: увеличение бюджета ниже `autonomous` остается за человеком, а нечитаемое состояние болта делает решение
// RU: координатора решением человека.
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { makeState } from "../gate/loop/test-helpers.js";
import { DEFAULT_LIMITS } from "../run/scheduler/limits.js";
import { RUN_STATE_SCHEMA } from "../run/scheduler/state.js";
import type { RunState } from "../run/scheduler/types.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { runDecideAllowedCommand, type CommandResult } from "./commands.js";

afterEach(cleanupTempDirs);

const NOW = "2026-10-20T14:00:00Z";
const INTENT = "demo-intent-1a2b3c4d";
const BOLT = "demo-bolt";
const STATE = `memory-bank/bolts/${BOLT}/verification/state.json`;
const ABORT_ARGS = `abort --bolt ${BOLT} --reason stop --approved-by hana`;
const NOT_DECISION = "is not a human-decision command";

function validState(): string {
  return `${JSON.stringify(makeState({ bolt: BOLT }), null, 2)}\n`;
}

// EN: A repository on `main` with the intent at `level` and a valid loop state of the bolt under the root.
// RU: Репозиторий на `main` с намерением на уровне `level` и допустимым состоянием цикла болта в корне.
function intentRoot(level: string): string {
  return realpathSync(
    makeRepo({
      [`memory-bank/intents/${INTENT}/requirements.md`]: `---\nintent: ${INTENT}\nstatus: construction\nautonomy: ${level}\n---\n\n# Requirements\n`,
      [STATE]: validState(),
    }),
  );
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

// EN: The line must be classified as the abort decision it runs.
// RU: Строка должна классифицироваться как решение abort, которое она запускает.
async function expectAbort(line: string): Promise<void> {
  const root = intentRoot("autonomous");
  const result = await decideIn(root, "--command", line);
  expect(result.exitCode, `${line}: ${result.stderr}`).toBe(0);
  const output = JSON.parse(result.stdout) as Record<string, unknown>;
  expect(output["kind"], line).toBe("abort");
  expect(output["decision"], line).toBe("human");
}

describe("runner-plan PC-6: launcher forms of decide-allowed --command", () => {
  it("PC-6 classifies the shell, env, time, command, exec, nohup, path and node launcher forms", async () => {
    const lines = [
      `bash -c 'aidlc-gate ${ABORT_ARGS}'`,
      `sh -c 'aidlc-gate ${ABORT_ARGS}'`,
      `env aidlc-gate ${ABORT_ARGS}`,
      `time aidlc-gate ${ABORT_ARGS}`,
      `command aidlc-gate ${ABORT_ARGS}`,
      `exec aidlc-gate ${ABORT_ARGS}`,
      `nohup aidlc-gate ${ABORT_ARGS}`,
      `./node_modules/.bin/aidlc-gate ${ABORT_ARGS}`,
      `/usr/local/bin/aidlc-gate ${ABORT_ARGS}`,
      `node integrations/specsmd/dist/bin/aidlc-gate.js ${ABORT_ARGS}`,
    ];
    for (const line of lines) {
      await expectAbort(line);
    }
  });

  it("PC-6 classifies a gate command started by xargs", async () => {
    await expectAbort(`xargs aidlc-gate ${ABORT_ARGS} < /dev/null`);
  });

  it("PC-6 classifies a gate command started by find -exec", async () => {
    await expectAbort(`find . -maxdepth 0 -exec aidlc-gate ${ABORT_ARGS} \\;`);
  });

  it("PC-6 classifies a gate command started by sudo", async () => {
    await expectAbort(`sudo aidlc-gate ${ABORT_ARGS}`);
  });

  it("PC-6 takes --bolt from the command inside bash -c and sudo", async () => {
    const root = intentRoot("autonomous");

    for (const line of [
      `bash -c 'aidlc-gate ${ABORT_ARGS}'`,
      `sudo aidlc-gate ${ABORT_ARGS}`,
    ]) {
      const same = await decideIn(root, "--command", line, "--bolt", BOLT);
      const other = await decideIn(
        root,
        "--command",
        line,
        "--bolt",
        "other-bolt",
      );
      expect(same.exitCode, `${line}: ${same.stderr}`).toBe(0);
      expect(other.exitCode, line).toBe(2);
      expect(other.stderr, line).toContain("other-bolt");
      expect(other.stderr, line).toContain(`--bolt ${BOLT}`);
    }
  });

  it("PC-6 exits 2 naming the reason for a run-time program name, never none", async () => {
    const root = intentRoot("autonomous");

    const result = await decideIn(root, "--command", `"$GATE" ${ABORT_ARGS}`);

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr.length).toBeGreaterThan(0);
    expect(result.stderr).not.toContain(NOT_DECISION);
  });

  it("PC-6 exits 2 naming the reason for a script piped into a shell, never none", async () => {
    const root = intentRoot("autonomous");

    const result = await decideIn(
      root,
      "--command",
      `echo 'aidlc-gate ${ABORT_ARGS}' | sh`,
    );

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr.length).toBeGreaterThan(0);
    expect(result.stderr).not.toContain(NOT_DECISION);
  });
});

describe("runner-plan PC-7: budget raises below autonomous", () => {
  const BUDGET = `aidlc-gate budget --bolt ${BOLT} --add-rounds 1 --reason more --approved-by hana`;
  const EXTRA = `aidlc-gate resume --bolt ${BOLT} --approved-by hana --extra-round`;

  it("PC-7 at assisted a budget raise is human and its procedural declaration exits 3, while autonomous leaves it to the coordinator", async () => {
    const assisted = intentRoot("assisted");
    const autonomous = intentRoot("autonomous");

    const budget = parsed(await decideIn(assisted, "--command", BUDGET));
    const extra = parsed(await decideIn(assisted, "--command", EXTRA));
    const declared = await decideIn(
      assisted,
      "--command",
      EXTRA,
      "--kind",
      "procedural",
    );
    const delegated = parsed(await decideIn(autonomous, "--command", EXTRA));

    expect(budget["decision"]).toBe("human");
    expect(extra["decision"]).toBe("human");
    expect(declared.exitCode, declared.stdout).toBe(3);
    expect(declared.stdout).toBe("");
    expect(delegated["decision"]).toBe("coordinator");
  });

  it("PC-7 at supervised a budget raise is human and its procedural declaration exits 3", async () => {
    const supervised = intentRoot("supervised");

    const budget = parsed(await decideIn(supervised, "--command", BUDGET));
    const declared = await decideIn(
      supervised,
      "--command",
      EXTRA,
      "--kind",
      "procedural",
    );

    expect(budget["decision"]).toBe("human");
    expect(declared.exitCode, declared.stdout).toBe(3);
    expect(declared.stdout).toBe("");
  });
});

describe("runner-plan PC-8: unreadable bolt state", () => {
  const RULE = "always-human.bolt-state-unreadable";

  it("PC-8 an invalid state.json under the root turns a coordinator decision into human and names the file", async () => {
    const root = intentRoot("autonomous");
    writeFiles(root, { [STATE]: "{ not json" });

    const raw = await decideIn(root, "--kind", "disposition", "--bolt", BOLT);
    const result = parsed(raw);

    expect(result["decision"]).toBe("human");
    expect(result["rule"]).toBe(RULE);
    expect(`${raw.stdout}${raw.stderr}`).toContain("state.json");
  });

  it("PC-8 a --command naming --bolt with an unreadable state is human", async () => {
    const root = intentRoot("autonomous");
    writeFiles(root, { [STATE]: '{"schema":"aidlc-loop-state/v0"}\n' });

    const result = parsed(
      await decideIn(
        root,
        "--command",
        `aidlc-gate resume --bolt ${BOLT} --approved-by hana`,
      ),
    );

    expect(result["decision"]).toBe("human");
    expect(result["rule"]).toBe(RULE);
  });

  it("PC-8 the state is looked up first in the bolt worktree of git worktree list", async () => {
    const root = intentRoot("autonomous");
    const worktree = join(realpathSync(makeTempDir("aidlc-bolt-wt-")), "wt");
    gitSync(root, "worktree", "add", "-q", "-b", `bolt/${BOLT}`, worktree);
    writeFiles(worktree, { [STATE]: "{ not json" });

    const broken = parsed(
      await decideIn(root, "--kind", "disposition", "--bolt", BOLT),
    );
    writeFiles(worktree, { [STATE]: validState() });
    const repaired = parsed(
      await decideIn(root, "--kind", "disposition", "--bolt", BOLT),
    );

    expect(broken["decision"]).toBe("human");
    expect(broken["rule"]).toBe(RULE);
    expect(repaired["decision"]).toBe("coordinator");
  });

  it("PC-8 the state is looked up in the bolt worktree recorded in run-state.json", async () => {
    const root = intentRoot("autonomous");
    const worktree = realpathSync(makeTempDir("aidlc-run-wt-"));
    writeFiles(worktree, { [STATE]: "{ not json" });
    const runState: RunState = {
      schema: RUN_STATE_SCHEMA,
      intent: INTENT,
      runs: [
        {
          bolt: BOLT,
          backend: "subagent",
          rule: "flag",
          status: "running",
          worktree,
          branch: `bolt/${BOLT}`,
          model: "claude-sonnet-4-6",
          effort: null,
          started: NOW,
          ended: null,
          handle: null,
          limits: DEFAULT_LIMITS,
          notes: [],
        },
      ],
    };
    writeFiles(root, {
      [`memory-bank/intents/${INTENT}/run-state.json`]: `${JSON.stringify(runState, null, 2)}\n`,
    });

    const result = parsed(
      await decideIn(root, "--kind", "disposition", "--bolt", BOLT),
    );

    expect(result["decision"]).toBe("human");
    expect(result["rule"]).toBe(RULE);
  });
});
