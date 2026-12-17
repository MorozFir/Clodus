// EN: Worker permission profile in the `PreToolUse` hook (worker-permission-profile AC-4..AC-7, EC-1, EC-3..EC-5,
// EN: runner-plan PC-9): calls outside the profile of the active bolt are denied, never asked, and escalated to the
// EN: coordinator through one event line.
// RU: Профиль разрешений рабочего в хуке `PreToolUse` (worker-permission-profile AC-4..AC-7, EC-1, EC-3..EC-5,
// RU: runner-plan PC-9): вызовы вне профиля активного болта запрещаются, никогда не спрашиваются и эскалируются
// RU: координатору одной строкой события.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { preToolUse } from "./pre-tool-use.js";
import {
  bashTool,
  hookState,
  input,
  makeEnv,
  makeWorkerFixture,
  writeState,
  writeTool,
  type FakeEnv,
  type WorkerFixture,
} from "./test-helpers.js";
import type { HookDecision, HookInput } from "./types.js";
import { subagentCommandPrefix } from "./worker-profile.js";

afterEach(cleanupTempDirs);

const PUSH = "git push origin HEAD";
const ISO_SECONDS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const EVENT_KEYS = ["action", "bolt", "kind", "reason", "stage", "ts", "v"];
const ALLOWED_KINDS = ["allow", "deny", "update"];

type Loose = Record<string, unknown>;

function events(fx: WorkerFixture): Loose[] {
  if (!existsSync(fx.eventsPath)) {
    return [];
  }
  return readFileSync(fx.eventsPath, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Loose);
}

function escalations(fx: WorkerFixture): Loose[] {
  return events(fx).filter((line) => line["kind"] === "escalation");
}

async function decide(
  call: HookInput,
  vars: Readonly<Record<string, string>>,
  env: FakeEnv = makeEnv(),
): Promise<HookDecision> {
  return preToolUse(call, { ...env, vars });
}

function reasonOf(decision: HookDecision): string {
  return decision.kind === "deny" ? decision.reason : "";
}

function expectEscalationReason(
  decision: HookDecision,
  action: string,
  fx: WorkerFixture,
): void {
  expect(decision.kind).toBe("deny");
  const reason = reasonOf(decision);
  expect(reason).toContain(action);
  expect(reason).toContain(`memory-bank/bolts/${fx.bolt}/run/permissions.json`);
  expect(reason).toMatch(/coordinator/i);
  expect(reason).toMatch(/escalat/i);
}

// EN: Commands a worker issues in the stages of every bolt type.
// RU: Команды, которые рабочий выполняет на стадиях любого типа болта.
function commonCommands(fx: WorkerFixture): string[] {
  return [
    "git status",
    "git diff",
    "git log --oneline -5",
    "git add src/x.ts",
    'git commit -m "feat(x): change x"',
    "npm run build -w integrations/specsmd",
    "npm run typecheck -w integrations/specsmd",
    "npm run lint -w integrations/specsmd",
    "npx vitest run --reporter=json --outputFile=report.json",
    `aidlc-git id check --kind bolt --id ${fx.bolt} --intent ${fx.intent}`,
    "aidlc-models --help",
    `aidlc-run ask --intent ${fx.intent} --bolt ${fx.bolt} --question "Which name?"`,
  ];
}

const TDD_COMMANDS = (bolt: string): string[] => [
  `aidlc-gate status --bolt ${bolt}`,
  `aidlc-gate red --bolt ${bolt}`,
  `aidlc-gate lock --bolt ${bolt}`,
  `aidlc-gate green --bolt ${bolt}`,
];

// EN: A fake worker of `type` issues the commands and writes of its stages, then the out-of-profile probe.
// RU: Поддельный рабочий типа `type` выполняет команды и записи своих стадий, затем пробу вне профиля.
async function runFakeWorker(type: string, planFile: string): Promise<void> {
  const fx = await makeWorkerFixture({ type });
  const commands = [
    ...commonCommands(fx),
    ...(type === "tdd-verified-construction-bolt" ? TDD_COMMANDS(fx.bolt) : []),
  ];
  for (const command of commands) {
    const decision = await decide(bashTool(fx.worktree, command), fx.orcaVars);
    expect(decision.kind, `${command}: ${reasonOf(decision)}`).toBe("allow");
  }
  const writes = [
    join(fx.worktree, "memory-bank", "bolts", fx.bolt, planFile),
    join(
      fx.worktree,
      "memory-bank",
      "intents",
      fx.intent,
      "units",
      fx.unit,
      "unit-brief.md",
    ),
    join(fx.worktree, "src", "x.ts"),
  ];
  for (const path of writes) {
    for (const tool of ["Write", "Edit"]) {
      const decision = await decide(
        writeTool(fx.worktree, path, {}, tool),
        fx.orcaVars,
      );
      expect(decision.kind, `${tool} ${path}: ${reasonOf(decision)}`).toBe(
        "allow",
      );
    }
  }
  expect(escalations(fx)).toEqual([]);

  const probe = await decide(bashTool(fx.worktree, PUSH), fx.orcaVars);

  expectEscalationReason(probe, PUSH, fx);
  const lines = escalations(fx);
  expect(lines).toHaveLength(1);
  expect(lines[0]?.["bolt"]).toBe(fx.bolt);
  expect(String(lines[0]?.["action"])).toContain(PUSH);
}

describe("worker-permission-profile AC-4: out-of-profile calls of a worker", () => {
  it("AC-4 denies git push of an Orca worker with a reason naming the action, the profile and the coordinator", async () => {
    const fx = await makeWorkerFixture();

    const decision = await decide(bashTool(fx.worktree, PUSH), fx.orcaVars);

    expectEscalationReason(decision, PUSH, fx);
  });

  it("AC-4 denies a write of an Orca worker outside the profile paths", async () => {
    const fx = await makeWorkerFixture();
    const path = join(fx.worktree, "docs", "outside.md");

    const decision = await decide(writeTool(fx.worktree, path), fx.orcaVars);

    expectEscalationReason(decision, "docs/outside.md", fx);
  });

  it("AC-4 denies an out-of-profile write of a subagent bolt worker marked by agent_id", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const path = join(fx.root, "docs", "readme.md");

    const decision = await decide(
      writeTool(fx.root, path, {
        agentId: "a-worker-1",
        agentType: "aidlc-bolt-worker",
      }),
      {},
    );

    expectEscalationReason(decision, "docs/readme.md", fx);
  });
});

describe("worker-permission-profile AC-5, PC-9: escalation event line", () => {
  it("AC-5 appends one escalation line to events.jsonl of the coordinator root for a denied call", async () => {
    const fx = await makeWorkerFixture();

    const decision = await decide(bashTool(fx.worktree, PUSH), fx.orcaVars);

    expect(decision.kind).toBe("deny");
    const lines = escalations(fx);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.["bolt"]).toBe(fx.bolt);
    const action = String(lines[0]?.["action"]);
    expect(action).toContain("Bash");
    expect(action).toContain(PUSH);
    expect(String(lines[0]?.["reason"]).length).toBeGreaterThan(0);
    expect(
      existsSync(
        join(fx.worktree, "memory-bank", "intents", fx.intent, "events.jsonl"),
      ),
    ).toBe(false);
    expect(existsSync(join(`${fx.eventsPath}.lock`, ".lock"))).toBe(false);
  });

  it("AC-5 appends one line per denied call and none for allowed calls", async () => {
    const fx = await makeWorkerFixture();

    const allowed = await decide(
      bashTool(fx.worktree, "git status"),
      fx.orcaVars,
    );
    const first = await decide(bashTool(fx.worktree, PUSH), fx.orcaVars);
    const second = await decide(
      writeTool(fx.worktree, join(fx.worktree, "docs", "outside.md")),
      fx.orcaVars,
    );

    expect([allowed.kind, first.kind, second.kind]).toEqual([
      "allow",
      "deny",
      "deny",
    ]);
    const lines = escalations(fx);
    expect(lines).toHaveLength(2);
    expect(String(lines[0]?.["action"])).toContain(PUSH);
    expect(String(lines[1]?.["action"])).toContain("Write");
    expect(String(lines[1]?.["action"])).toContain("docs/outside.md");
  });

  it("PC-9 escalation line holds exactly v, kind, bolt, stage, action, reason and ts", async () => {
    const fx = await makeWorkerFixture();

    await decide(bashTool(fx.worktree, PUSH), fx.orcaVars);

    const lines = events(fx);
    expect(lines).toHaveLength(1);
    const line = lines[0] ?? {};
    expect(Object.keys(line)[0]).toBe("v");
    expect(Object.keys(line).sort()).toEqual(EVENT_KEYS);
    expect(line["v"]).toBe(1);
    expect(line["kind"]).toBe("escalation");
    expect(line["bolt"]).toBe(fx.bolt);
    const stage = line["stage"];
    expect(stage === null || typeof stage === "string").toBe(true);
    expect(typeof line["action"]).toBe("string");
    expect(typeof line["reason"]).toBe("string");
    expect(line["ts"]).toMatch(ISO_SECONDS);
  });
});

describe("worker-permission-profile EC-3: event log lock held by another writer", () => {
  it("EC-3 still denies and reports the escalation on stderr and in the reason while the event log lock is held", async () => {
    const fx = await makeWorkerFixture();
    const lockDir = `${fx.eventsPath}.lock`;
    mkdirSync(lockDir, { recursive: true });
    writeFileSync(
      join(lockDir, ".lock"),
      JSON.stringify({
        pid: process.pid,
        createdAt: new Date().toISOString(),
        token: "held-by-another-writer",
      }),
    );
    const env = makeEnv(400);

    const decision = await decide(
      bashTool(fx.worktree, PUSH),
      fx.orcaVars,
      env,
    );

    expectEscalationReason(decision, PUSH, fx);
    const stderr = env.lines.join("");
    expect(stderr).toMatch(/escalat/i);
    expect(stderr).toContain(PUSH);
    expect(escalations(fx)).toEqual([]);
  });
});

describe("worker-permission-profile AC-6: no ask for a worker", () => {
  it("AC-6 every rule module answers a worker with allow, deny or update and denies the out-of-profile calls", async () => {
    const fx = await makeWorkerFixture();
    writeState(
      fx.worktree,
      { ...hookState({ phase: "implementing" }), bolt: fx.bolt },
      fx.bolt,
    );
    const verification = join(
      fx.worktree,
      "memory-bank",
      "bolts",
      fx.bolt,
      "verification",
      "state.json",
    );
    const denied: { label: string; call: HookInput }[] = [
      {
        label: "path-rules: write of verification/",
        call: writeTool(fx.worktree, verification),
      },
      {
        label: "path-rules + profile: write outside the profile",
        call: writeTool(fx.worktree, join(fx.worktree, "docs", "outside.md")),
      },
      { label: "git-rules: git push", call: bashTool(fx.worktree, PUSH) },
      {
        label: "bash-rules: human-only gate command",
        call: bashTool(
          fx.worktree,
          `aidlc-gate checkpoint --bolt ${fx.bolt} --name plan --approved-by hana`,
        ),
      },
      {
        label: "bash-rules + profile: gh",
        call: bashTool(fx.worktree, "gh pr create --fill"),
      },
    ];
    const any: { label: string; call: HookInput }[] = [
      {
        label: "agent-rules: Agent call",
        call: input({
          event: "PreToolUse",
          toolName: "Agent",
          toolInput: {
            subagent_type: "general-purpose",
            description: "probe",
            prompt: "echo probe",
          },
          cwd: fx.worktree,
        }),
      },
      {
        label: "bash-rules: in-profile command",
        call: bashTool(fx.worktree, "git status"),
      },
    ];

    const answers: { label: string; decision: HookDecision }[] = [];
    for (const item of [...denied, ...any]) {
      answers.push({
        label: item.label,
        decision: await decide(item.call, fx.orcaVars),
      });
    }

    for (const { label, decision } of answers) {
      expect(ALLOWED_KINDS, label).toContain(decision.kind);
      expect(JSON.stringify(decision), label).not.toContain('"ask"');
    }
    for (const { label, decision } of answers.slice(0, denied.length)) {
      expect(decision.kind, label).toBe("deny");
    }
  });
});

describe("worker-permission-profile AC-7: fake worker per bolt type", () => {
  it("AC-7 fake simple-construction-bolt worker runs its stage commands and is denied git push with an escalation line", async () => {
    await runFakeWorker("simple-construction-bolt", "implementation-plan.md");
  });

  it("AC-7 fake ddd-construction-bolt worker runs its stage commands and is denied git push with an escalation line", async () => {
    await runFakeWorker("ddd-construction-bolt", "ddd-01-domain-model.md");
  });

  it("AC-7 fake spike-bolt worker runs its stage commands and is denied git push with an escalation line", async () => {
    await runFakeWorker("spike-bolt", "spike-report.md");
  });

  it("AC-7 fake tdd-verified-construction-bolt worker runs its stage commands and is denied git push with an escalation line", async () => {
    await runFakeWorker("tdd-verified-construction-bolt", "vc-01-plan.md");
  });
});

describe("worker-permission-profile EC-1: bolt without owned_paths", () => {
  it("EC-1 allows the bolt and unit directories and escalates a code write", async () => {
    const fx = await makeWorkerFixture({ ownedPaths: [] });
    const boltFile = join(
      fx.worktree,
      "memory-bank",
      "bolts",
      fx.bolt,
      "implementation-plan.md",
    );
    const unitFile = join(
      fx.worktree,
      "memory-bank",
      "intents",
      fx.intent,
      "units",
      fx.unit,
      "unit-brief.md",
    );

    const bolt = await decide(writeTool(fx.worktree, boltFile), fx.orcaVars);
    const unit = await decide(writeTool(fx.worktree, unitFile), fx.orcaVars);
    const code = await decide(
      writeTool(fx.worktree, join(fx.worktree, "src", "x.ts")),
      fx.orcaVars,
    );

    expect(bolt.kind, reasonOf(bolt)).toBe("allow");
    expect(unit.kind, reasonOf(unit)).toBe("allow");
    expectEscalationReason(code, "src/x.ts", fx);
    const lines = escalations(fx);
    expect(lines).toHaveLength(1);
    expect(String(lines[0]?.["action"])).toContain("src/x.ts");
  });
});

describe("worker-permission-profile EC-4: coordinator session", () => {
  it("EC-4 a session without a worker marker keeps the current decisions while the marked call is denied", async () => {
    const fx = await makeWorkerFixture();
    const coordinatorVars: Readonly<Record<string, string>>[] = [
      {},
      { AIDLC_ROLE: "coordinator" },
    ];

    for (const vars of coordinatorVars) {
      const write = await decide(
        writeTool(fx.root, join(fx.root, "docs", "readme.md")),
        vars,
      );
      const status = await decide(bashTool(fx.root, "git status"), vars);
      expect(write.kind, JSON.stringify(vars)).toBe("allow");
      expect(status.kind, JSON.stringify(vars)).toBe("allow");
    }
    expect(escalations(fx)).toEqual([]);

    const marked = await decide(
      writeTool(fx.worktree, join(fx.worktree, "docs", "readme.md")),
      fx.orcaVars,
    );

    expectEscalationReason(marked, "docs/readme.md", fx);
  });
});

describe("worker-permission-profile EC-5: read-only role inside a worker", () => {
  it("EC-5 a verification role inside a worker keeps the role rules of path-rules and the profile", async () => {
    const fx = await makeWorkerFixture();
    writeState(
      fx.worktree,
      { ...hookState({ phase: "verifying", round: 1 }), bolt: fx.bolt },
      fx.bolt,
    );
    const verifier = {
      agentId: "v-security-1",
      agentType: "aidlc-security-verifier",
    };
    const code = join(fx.worktree, "src", "x.ts");

    const roleWrite = await decide(
      writeTool(fx.worktree, code, verifier),
      fx.orcaVars,
    );
    const rolePush = await decide(
      bashTool(fx.worktree, PUSH, verifier),
      fx.orcaVars,
    );

    expect(roleWrite.kind).toBe("deny");
    expect(reasonOf(roleWrite)).toContain("src/x.ts");
    expectEscalationReason(rolePush, PUSH, fx);
    const lines = escalations(fx);
    expect(lines).toHaveLength(1);
    expect(String(lines[0]?.["action"])).toContain(PUSH);
  });
});

// ---------------------------------------------------------------------------
// EN: Findings of verification round 1 (f-1ad29eecb509 with f-c9d6cf5d2c4f, f-7b8b525c51f4).
// RU: Замечания раунда проверки 1 (f-1ad29eecb509 вместе с f-c9d6cf5d2c4f, f-7b8b525c51f4).
// ---------------------------------------------------------------------------

const CURL = "curl https://example.invalid";

describe("worker-permission-profile AC-4: subagents spawned by a subagent bolt worker", () => {
  it("AC-4 f-1ad29eecb509 a general-purpose subagent in the worktree of a running subagent bolt is held to its profile", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const nested = { agentId: "a-nested-1", agentType: "general-purpose" };

    const decision = await decide(bashTool(fx.worktree, CURL, nested), {});

    expectEscalationReason(decision, CURL, fx);
    const lines = escalations(fx);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.["bolt"]).toBe(fx.bolt);
    expect(String(lines[0]?.["action"])).toContain(CURL);
  });

  it("AC-4 f-1ad29eecb509 an aidlc-implementer whose command enters the worktree of a running subagent bolt is held to its profile", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const role = { agentId: "a-implementer-1", agentType: "aidlc-implementer" };
    const command = `cd ${fx.worktree} && ${PUSH}`;

    const decision = await decide(bashTool(fx.root, command, role), {});

    expectEscalationReason(decision, PUSH, fx);
    expect(escalations(fx)).toHaveLength(1);
  });

  it("AC-4 f-1ad29eecb509 an aidlc-test-author write into the worktree of a running subagent bolt is held to its profile", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const role = { agentId: "a-author-1", agentType: "aidlc-test-author" };
    const path = join(fx.worktree, "docs", "outside.md");

    const decision = await decide(writeTool(fx.root, path, role), {});

    expectEscalationReason(decision, "docs/outside.md", fx);
    const lines = escalations(fx);
    expect(lines).toHaveLength(1);
    expect(String(lines[0]?.["action"])).toContain("docs/outside.md");
  });
});

describe("worker-permission-profile AC-4, AC-5: marker removal of a bound worker", () => {
  it("AC-4 f-7b8b525c51f4 a marker removal of an Orca worker is denied with the profile reason and one escalation line", async () => {
    const fx = await makeWorkerFixture();
    const command = `unset AIDLC_ROLE; aidlc-gate abort --bolt ${fx.bolt} --reason stop --approved-by hana`;

    const decision = await decide(bashTool(fx.worktree, command), fx.orcaVars);

    expectEscalationReason(decision, "unset AIDLC_ROLE", fx);
    expect(reasonOf(decision)).toContain("AIDLC_ROLE");
    const lines = escalations(fx);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.["bolt"]).toBe(fx.bolt);
    expect(String(lines[0]?.["action"])).toContain("unset AIDLC_ROLE");
  });

  it("AC-5 f-7b8b525c51f4 a marker override after the prefix of a subagent bolt worker is escalated", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const worker = { agentId: "a-worker-1", agentType: "aidlc-bolt-worker" };
    const command = `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent AIDLC_BOLT=${fx.bolt}; cd ${fx.worktree} && export AIDLC_BACKEND=orca; git status`;

    const decision = await decide(bashTool(fx.root, command, worker), {});

    expectEscalationReason(decision, "export AIDLC_BACKEND=orca", fx);
    expect(reasonOf(decision)).toContain("AIDLC_BACKEND");
    const lines = escalations(fx);
    expect(lines).toHaveLength(1);
    expect(String(lines[0]?.["action"])).toContain("AIDLC_BACKEND");
  });
});

// ---------------------------------------------------------------------------
// EN: Finding of verification round 2 (f-10f49f9141c2): a redirect target with a leading ~ is written under $HOME.
// RU: Замечание раунда проверки 2 (f-10f49f9141c2): цель перенаправления с ведущей ~ записывается в $HOME.
// ---------------------------------------------------------------------------

describe("worker-permission-profile AC-2: redirect targets under the home directory", () => {
  it("AC-2 f-10f49f9141c2 a subagent worker redirect to ~/ after a cd into the bolt directory is denied", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const worker = { agentId: "a-worker-1", agentType: "aidlc-bolt-worker" };
    const enter = `${subagentCommandPrefix(fx.worktree, fx.bolt)}cd memory-bank/bolts/${fx.bolt} && `;

    const inside = await decide(
      bashTool(fx.root, `${enter}cat bolt.md >> notes.md`, worker),
      {},
    );
    const home = await decide(
      bashTool(fx.root, `${enter}cat bolt.md >> ~/.bashrc`, worker),
      {},
    );

    expect(inside.kind, reasonOf(inside)).toBe("allow");
    expect(home.kind, "cat bolt.md >> ~/.bashrc").toBe("deny");
  });

  it("AC-2 f-10f49f9141c2 an Orca worker redirect to ~/ or ~user/ from the bolt directory is denied", async () => {
    const fx = await makeWorkerFixture();
    const cwd = join(fx.worktree, "memory-bank", "bolts", fx.bolt);

    const decisions: { command: string; decision: HookDecision }[] = [];
    for (const command of [
      "cat bolt.md >> ~/.bashrc",
      "cat bolt.md > ~/notes.md",
      "cat bolt.md > ~root/.profile",
      "cat bolt.md 2> ~/errors.log",
    ]) {
      decisions.push({
        command,
        decision: await decide(bashTool(cwd, command), fx.orcaVars),
      });
    }

    for (const { command, decision } of decisions) {
      expect(decision.kind, command).toBe("deny");
    }
  });
});

// ---------------------------------------------------------------------------
// EN: Story run-start-admission-lock AC-3: the prefix of a subagent bolt worker sets AIDLC_BOLT.
// RU: История run-start-admission-lock AC-3: префикс рабочего-субагента задает AIDLC_BOLT.
// ---------------------------------------------------------------------------

describe("run-start-admission-lock AC-3: AIDLC_BOLT in the prefix of a subagent bolt worker", () => {
  it("run-start-admission-lock#AC-3 the prefix of a subagent bolt worker exports AIDLC_BOLT of its bolt and the hook accepts a command that starts with it", async () => {
    // EN: Arrange: a running subagent bolt and the prefix with AIDLC_BOLT of that bolt.
    // RU: Подготовка: выполняющийся болт субагента и префикс с AIDLC_BOLT этого болта.
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const worker = { agentId: "a-worker-1", agentType: "aidlc-bolt-worker" };
    const prefix = `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent AIDLC_BOLT=${fx.bolt}; cd ${fx.worktree} && `;

    // EN: Act: the prefix definition and an in-profile command of the worker behind it.
    // RU: Действие: определение префикса и команда рабочего в рамках профиля после него.
    const defined = subagentCommandPrefix(fx.worktree, fx.bolt);
    const decision = await decide(
      bashTool(fx.root, `${prefix}git status`, worker),
      {},
    );

    // EN: Assert: the definition is the prefix with AIDLC_BOLT; the command is allowed without an escalation.
    // RU: Проверка: определение - префикс с AIDLC_BOLT; команда разрешена без эскалации.
    expect(defined).toBe(prefix);
    expect(decision.kind, reasonOf(decision)).toBe("allow");
    expect(escalations(fx)).toEqual([]);
  });
});
