// EN: Bash rules of the worker guard (story worker-human-only-guard): human-only decisions are refused in Orca workers
// EN: (`AIDLC_ROLE` from `BashContext.vars`) and in subagents (`agentId`), a level raise is refused for every caller.
// RU: Правила Bash защиты рабочих (история worker-human-only-guard): решения только для человека запрещены в рабочих Orca
// RU: (`AIDLC_ROLE` из `BashContext.vars`) и в субагентах (`agentId`), повышение уровня запрещено любому вызывающему.
import { realpathSync } from "node:fs";
import fc from "fast-check";
import { afterEach, expect, it, vi } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { checkBash } from "./bash-rules.js";
import type { Caller } from "./path-rules.js";
import { HUMAN_ONLY_GATE_COMMANDS, roleOfAgentType } from "./types.js";
import { AGENT_TYPES, BOLT, view } from "./test-helpers.js";

afterEach(() => {
  vi.unstubAllEnvs();
  cleanupTempDirs();
});

type Vars = Readonly<Record<string, string | undefined>>;
type CallerName = "worker" | "subagent" | "coordinator";

interface Who {
  readonly caller: Caller;
  readonly vars: Vars;
}

const INTENT = "demo-intent-1a2b3c4d";
const REQUIREMENTS = `memory-bank/intents/${INTENT}/requirements.md`;
const PROJECT_CONFIG = "memory-bank/autonomy.yaml";
const COORDINATOR_SESSION = /recorded by the coordinator session/;

const MAIN: Caller = { agentId: undefined, role: null };
const CALLERS: Readonly<Record<CallerName, Who>> = {
  worker: { caller: MAIN, vars: { AIDLC_ROLE: "worker" } },
  subagent: {
    caller: { agentId: "a-1", role: roleOfAgentType(AGENT_TYPES.implementer) },
    vars: {},
  },
  coordinator: { caller: MAIN, vars: {} },
};
const NAMES: readonly CallerName[] = ["worker", "subagent", "coordinator"];

// EN: A repository whose intent is at level `assisted` with the project default `assisted`.
// RU: Репозиторий, намерение которого на уровне `assisted`, проектный уровень по умолчанию `assisted`.
function repo(level = "assisted"): string {
  return realpathSync(
    makeRepo({
      [REQUIREMENTS]: `---\nintent: ${INTENT}\nautonomy: ${level}\n---\n\n# Requirements\n`,
      [PROJECT_CONFIG]: "schema: aidlc-autonomy/v1\ndefault_level: assisted\n",
    }),
  );
}

// EN: Decision as text: `allow` or `deny: <reason>`; `active` adds the view of a bolt in `implementing`.
// RU: Решение как текст: `allow` или `deny: <причина>`; `active` добавляет представление болта в `implementing`.
async function verdict(
  root: string,
  command: string,
  who: Who,
  active = false,
): Promise<string> {
  const result = await checkBash(command, {
    root,
    cwd: root,
    views: active ? [view(root, { phase: "implementing" })] : [],
    caller: who.caller,
    warn: () => undefined,
    vars: who.vars,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

const GATE_FORMS: readonly ((args: string) => string)[] = [
  (args) => `aidlc-gate ${args}`,
  (args) => `integrations/specsmd/bin/aidlc-gate ${args}`,
  (args) => `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-gate ${args}`,
  (args) => `node integrations/specsmd/dist/bin/aidlc-gate.js ${args}`,
];

const RUN_FORMS: readonly ((args: string) => string)[] = [
  (args) => `aidlc-run ${args}`,
  (args) => `integrations/specsmd/bin/aidlc-run ${args}`,
  (args) => `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-run ${args}`,
  (args) => `node integrations/specsmd/dist/bin/aidlc-run.js ${args}`,
];

// EN: The human-only gate commands with valid arguments.
// RU: Команды ворот только для человека с допустимыми аргументами.
const HUMAN_ONLY: readonly { name: string; args: string }[] = [
  {
    name: "checkpoint",
    args: `checkpoint --bolt ${BOLT} --name plan --approved-by me`,
  },
  { name: "resume", args: `resume --bolt ${BOLT} --approved-by me` },
  { name: "abort", args: `abort --bolt ${BOLT} --reason r --approved-by me` },
  {
    name: "budget",
    args: `budget --bolt ${BOLT} --add-rounds 1 --reason r --approved-by me`,
  },
  {
    name: "finding accept",
    args: `finding accept --bolt ${BOLT} --finding f-3b9c0d1e2a4f --kind accepted --rationale r --approved-by me`,
  },
  {
    name: "conflict resolve",
    args: `conflict resolve --bolt ${BOLT} --conflict c-1a2b3c4d5e6f --as test-wrong --approved-by me`,
  },
  {
    name: "lock --upstream",
    args: `lock --bolt ${BOLT} --upstream dev --approved-by me`,
  },
  {
    name: "fix-pass",
    args: `fix-pass --bolt ${BOLT} --finding f-3b9c0d1e2a4f --approved-by me`,
  },
];

// EN: `aidlc-run` commands a worker may not run; `autonomy set` lowers the level so the coordinator may run it.
// RU: Команды `aidlc-run`, которые рабочему запрещены; `autonomy set` понижает уровень, поэтому координатору разрешена.
const RUN_DENIED: readonly { name: string; args: string }[] = [
  { name: "answer", args: "answer --question q-7f3a9c21 --text yes" },
  { name: "inbox", args: "inbox --json" },
  {
    name: "autonomy set",
    args: `autonomy set --intent ${INTENT} --level supervised --set-by me`,
  },
];

const RUN_ALLOWED: readonly string[] = [
  `ask --intent ${INTENT} --bolt ${BOLT} --question "Which option?"`,
  `autonomy get --intent ${INTENT} --json`,
  `decide-allowed --intent ${INTENT} --kind checkpoint --json`,
];

const READ_ONLY_GATE: readonly string[] = [
  `aidlc-gate status --bolt ${BOLT} --json`,
  `aidlc-gate report --bolt ${BOLT} --json`,
  `aidlc-gate decide --bolt ${BOLT} --json`,
];

function expectWorkerDenial(
  result: string,
  command: string,
  label: string,
): void {
  expect(result, label).toMatch(/^deny: /);
  expect(result, label).toContain(command);
  expect(result, label).toMatch(COORDINATOR_SESSION);
}

it("worker-human-only-guard AC-7 three callers over every human-only command and form", async () => {
  const root = repo();
  for (const name of NAMES) {
    const who = CALLERS[name];
    for (const command of HUMAN_ONLY) {
      for (const form of GATE_FORMS) {
        const line = form(command.args);
        const result = await verdict(root, line, who);
        if (name === "coordinator") {
          expect(result, `${name}: ${line}`).toBe("allow");
        } else {
          expectWorkerDenial(
            result,
            `aidlc-gate ${command.name}`,
            `${name}: ${line}`,
          );
        }
      }
    }
    for (const command of RUN_DENIED) {
      for (const form of RUN_FORMS) {
        const line = form(command.args);
        const result = await verdict(root, line, who);
        if (name === "coordinator") {
          expect(result, `${name}: ${line}`).toBe("allow");
        } else {
          expectWorkerDenial(
            result,
            `aidlc-run ${command.name}`,
            `${name}: ${line}`,
          );
        }
      }
    }
    // EN: Asking, reading the level and reading the gate stay open to every caller (AC-3, EC-3).
    // RU: Вопрос, чтение уровня и чтение ворот доступны любому вызывающему (AC-3, EC-3).
    for (const args of RUN_ALLOWED) {
      for (const form of RUN_FORMS) {
        const line = form(args);
        expect(await verdict(root, line, who), `${name}: ${line}`).toBe(
          "allow",
        );
      }
    }
    for (const line of READ_ONLY_GATE) {
      expect(await verdict(root, line, who), `${name}: ${line}`).toBe("allow");
      expect(await verdict(root, line, who, true), `${name}: ${line}`).toBe(
        "allow",
      );
    }
  }
  // EN: The coordinator may record a decision for a bolt worktree it enters with `cd` (EC-5).
  // RU: Координатор может записать решение для рабочего дерева болта, в которое входит через `cd` (EC-5).
  const enter = `cd ${root}/worktrees/bolt && aidlc-gate checkpoint --bolt ${BOLT} --name tests --approved-by me`;
  expect(await verdict(root, enter, CALLERS.coordinator)).toBe("allow");
  expect(await verdict(root, enter, CALLERS.coordinator, true)).toBe("allow");
  expectWorkerDenial(
    await verdict(root, enter, CALLERS.worker),
    "aidlc-gate checkpoint",
    "worker cd",
  );
  // EN: `AIDLC_ROLE=coordinator` in the hook environment is the coordinator (EC-4).
  // RU: `AIDLC_ROLE=coordinator` в окружении хука означает координатора (EC-4).
  const launched: Who = { caller: MAIN, vars: { AIDLC_ROLE: "coordinator" } };
  const checkpoint = `aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by me`;
  expect(await verdict(root, checkpoint, launched)).toBe("allow");
  // EN: The rules read the role from `vars` only, never from the process environment.
  // RU: Правила читают роль только из `vars`, никогда из окружения процесса.
  vi.stubEnv("AIDLC_ROLE", "worker");
  expect(await verdict(root, checkpoint, CALLERS.coordinator)).toBe("allow");
  vi.stubEnv("AIDLC_ROLE", "");
  expectWorkerDenial(
    await verdict(root, checkpoint, CALLERS.worker),
    "aidlc-gate checkpoint",
    "worker with an empty process environment",
  );
});

it("worker-human-only-guard AC-1 property: any human-only command in any launcher form is denied for any worker caller", async () => {
  const root = repo();
  // EN: A worker is a non-empty AIDLC_ROLE other than `coordinator`, or any agent id.
  // RU: Рабочий - непустой AIDLC_ROLE, отличный от `coordinator`, либо любой идентификатор агента.
  const worker = fc.oneof(
    fc
      .string({ minLength: 1 })
      .filter((role) => role !== "coordinator")
      .map((role): Who => ({ caller: MAIN, vars: { AIDLC_ROLE: role } })),
    fc
      .string({ minLength: 1 })
      .map((id): Who => ({ caller: { agentId: id, role: null }, vars: {} })),
  );
  await assertProperty(
    fc.asyncProperty(
      fc.constantFrom(...HUMAN_ONLY),
      fc.constantFrom(...GATE_FORMS),
      worker,
      fc.boolean(),
      async (command, form, who, active) => {
        const line = form(command.args);
        expectWorkerDenial(
          await verdict(root, line, who, active),
          `aidlc-gate ${command.name}`,
          line,
        );
      },
    ),
    { numRuns: 100 },
  );
});

it("worker-human-only-guard AC-2 a worker is denied --approved-by, --approved-by=<x> and --decided-by on any gate subcommand", async () => {
  const root = repo();
  const lines = [
    `aidlc-gate green --bolt ${BOLT} --approved-by me`,
    `aidlc-gate status --bolt ${BOLT} --approved-by=me`,
    `aidlc-gate phase --bolt ${BOLT} --set implementing --decided-by coordinator`,
    `aidlc-gate red --bolt ${BOLT} --decided-by=human`,
    `integrations/specsmd/bin/aidlc-gate lock --bolt ${BOLT} --approved-by me`,
    `node integrations/specsmd/dist/bin/aidlc-gate.js ingest --bolt ${BOLT} --round 1 --approved-by=me`,
  ];
  for (const line of lines) {
    for (const name of ["worker", "subagent"] as const) {
      const result = await verdict(root, line, CALLERS[name]);
      expect(result, `${name}: ${line}`).toMatch(/^deny: /);
      expect(result, `${name}: ${line}`).toMatch(COORDINATOR_SESSION);
    }
    expect(await verdict(root, line, CALLERS.coordinator), line).toBe("allow");
  }
});

it("worker-human-only-guard AC-3 a worker is denied aidlc-run answer, inbox and autonomy set and may ask and read", async () => {
  const root = repo();
  for (const command of RUN_DENIED) {
    for (const form of RUN_FORMS) {
      const line = form(command.args);
      expectWorkerDenial(
        await verdict(root, line, CALLERS.worker),
        `aidlc-run ${command.name}`,
        line,
      );
      expectWorkerDenial(
        await verdict(root, line, CALLERS.worker, true),
        `aidlc-run ${command.name}`,
        `active: ${line}`,
      );
    }
  }
  for (const args of RUN_ALLOWED) {
    for (const form of RUN_FORMS) {
      const line = form(args);
      expect(await verdict(root, line, CALLERS.worker), line).toBe("allow");
      expect(await verdict(root, line, CALLERS.worker, true), line).toBe(
        "allow",
      );
    }
  }
});

it("worker-human-only-guard AC-4 a subagent with agent_id and no AIDLC_ROLE is denied exactly like a worker", async () => {
  const root = repo();
  const lines = [
    ...HUMAN_ONLY.map((command) => `aidlc-gate ${command.args}`),
    ...RUN_DENIED.map((command) => `aidlc-run ${command.args}`),
    `aidlc-gate green --bolt ${BOLT} --approved-by me`,
  ];
  for (const line of lines) {
    for (const active of [false, true]) {
      for (const name of ["subagent", "worker"] as const) {
        const result = await verdict(root, line, CALLERS[name], active);
        expect(result, `${name}: ${line}`).toMatch(/^deny: /);
        expect(result, `${name}: ${line}`).toMatch(COORDINATOR_SESSION);
      }
    }
  }
});

it("worker-human-only-guard AC-5 AIDLC_ROLE unset, empty or coordinator is allowed and any other value fails closed", async () => {
  const root = repo();
  const allowed: readonly Vars[] = [
    {},
    { AIDLC_ROLE: undefined },
    { AIDLC_ROLE: "" },
    { AIDLC_ROLE: "coordinator" },
  ];
  const workers: readonly Vars[] = [
    { AIDLC_ROLE: "worker" },
    { AIDLC_ROLE: "Worker" },
    { AIDLC_ROLE: "Coordinator" },
    { AIDLC_ROLE: "coordinator " },
    { AIDLC_ROLE: "reviewer" },
  ];
  for (const command of HUMAN_ONLY) {
    const line = `aidlc-gate ${command.args}`;
    for (const vars of allowed) {
      expect(
        await verdict(root, line, { caller: MAIN, vars }),
        `${JSON.stringify(vars)}: ${line}`,
      ).toBe("allow");
    }
    for (const vars of workers) {
      expectWorkerDenial(
        await verdict(root, line, { caller: MAIN, vars }),
        `aidlc-gate ${command.name}`,
        `${JSON.stringify(vars)}: ${line}`,
      );
    }
  }
  // EN: An assignment inside the command does not change the environment of the hook process.
  // RU: Присваивание внутри команды не меняет окружение процесса хука.
  for (const line of [
    `AIDLC_ROLE=coordinator aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by me`,
    `env -u AIDLC_ROLE aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by me`,
    `env AIDLC_ROLE=coordinator aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by me`,
  ]) {
    expectWorkerDenial(
      await verdict(root, line, CALLERS.worker),
      "aidlc-gate checkpoint",
      line,
    );
  }
});

it("worker-human-only-guard AC-6 a worker worktree without active bolt state still denies human-only commands", async () => {
  const root = repo();
  for (const command of HUMAN_ONLY) {
    const line = `aidlc-gate ${command.args}`;
    for (const active of [false, true]) {
      expectWorkerDenial(
        await verdict(root, line, CALLERS.worker, active),
        `aidlc-gate ${command.name}`,
        `${active ? "active" : "no bolt"}: ${line}`,
      );
      expect(await verdict(root, line, CALLERS.coordinator, active), line).toBe(
        "allow",
      );
    }
  }
});

it("worker-human-only-guard AC-8 HUMAN_ONLY_GATE_COMMANDS lists the seven commands and the hook classifies exactly those", async () => {
  expect([...HUMAN_ONLY_GATE_COMMANDS].sort()).toEqual(
    [
      "abort",
      "budget",
      "checkpoint",
      "conflict resolve",
      "finding accept",
      "lock --upstream",
      "resume",
      // EN: The single fix pass of a CP-C `fix` decision is a human decision too.
      // RU: Единственный проход исправлений по решению `fix` на CP-C тоже решение человека.
      "fix-pass",
    ].sort(),
  );
  const root = repo();
  // EN: Without `--approved-by` the denial comes from the classification alone.
  // RU: Без `--approved-by` запрет следует только из классификации.
  for (const entry of HUMAN_ONLY_GATE_COMMANDS) {
    const args =
      entry === "lock --upstream"
        ? `lock --bolt ${BOLT} --upstream dev`
        : `${entry} --bolt ${BOLT}`;
    expectWorkerDenial(
      await verdict(root, `aidlc-gate ${args}`, CALLERS.worker),
      `aidlc-gate ${entry}`,
      entry,
    );
  }
  for (const args of [
    `lock --bolt ${BOLT}`,
    `green --bolt ${BOLT}`,
    `escalate --bolt ${BOLT} --reason r`,
  ]) {
    expect(
      await verdict(root, `aidlc-gate ${args}`, CALLERS.worker),
      args,
    ).toBe("allow");
  }
});

it("worker-human-only-guard AC-9 raising the level with aidlc-run autonomy set is denied for every caller and lowering is allowed to the coordinator", async () => {
  const root = repo("assisted");
  const raises = [
    `aidlc-run autonomy set --intent ${INTENT} --level autonomous --set-by me`,
    `aidlc-run autonomy set --intent ${INTENT} --level=autonomous --set-by me`,
    `integrations/specsmd/bin/aidlc-run autonomy set --intent ${INTENT} --level autonomous --set-by me --reason r`,
    `aidlc-run autonomy set --project --level autonomous --set-by me`,
    `echo ok && aidlc-run autonomy set --intent ${INTENT} --level autonomous --set-by me`,
  ];
  for (const line of raises) {
    for (const name of NAMES) {
      for (const active of [false, true]) {
        const result = await verdict(root, line, CALLERS[name], active);
        expect(result, `${name}: ${line}`).toMatch(/^deny: /);
        expect(result, `${name}: ${line}`).toContain("terminal");
        expect(result, `${name}: ${line}`).toContain("!");
      }
    }
  }
  const lowers = [
    `aidlc-run autonomy set --intent ${INTENT} --level supervised --set-by me`,
    `aidlc-run autonomy set --intent ${INTENT} --level assisted --set-by me`,
    `aidlc-run autonomy set --project --level supervised --set-by me`,
    `aidlc-run autonomy set --project --level assisted --set-by me`,
  ];
  for (const line of lowers) {
    expect(await verdict(root, line, CALLERS.coordinator), line).toBe("allow");
    expect(await verdict(root, line, CALLERS.coordinator, true), line).toBe(
      "allow",
    );
  }
  // EN: A level that is not static or cannot be resolved fails closed.
  // RU: Нестатический или неразрешимый уровень ведет к запрету.
  for (const line of [
    `aidlc-run autonomy set --intent ${INTENT} --level "$LEVEL" --set-by me`,
    `aidlc-run autonomy set --intent ${INTENT} --level \`cat level\` --set-by me`,
  ]) {
    expect(await verdict(root, line, CALLERS.coordinator), line).toMatch(
      /^deny: /,
    );
  }
  const broken = repo("Autonomous");
  expect(
    await verdict(
      broken,
      `aidlc-run autonomy set --intent ${INTENT} --level supervised --set-by me`,
      CALLERS.coordinator,
    ),
  ).toMatch(/^deny: /);
});

it("worker-human-only-guard EC-1 an unparsable line with aidlc-gate or aidlc-run from a worker is denied as cannot be parsed", async () => {
  const root = repo();
  for (const line of [
    `aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by "me`,
    `aidlc-gate status --bolt ${BOLT} 'unterminated`,
    `aidlc-run answer --question q-7f3a9c21 --text 'yes`,
    `aidlc-run ask --question "open`,
  ]) {
    for (const name of ["worker", "subagent"] as const) {
      for (const active of [false, true]) {
        const result = await verdict(root, line, CALLERS[name], active);
        expect(result, `${name}: ${line}`).toMatch(/^deny: /);
        expect(result, `${name}: ${line}`).toContain("cannot be parsed");
      }
    }
  }
});

it("worker-human-only-guard EC-2 bash -c and sh -c around a human-only command are denied like the direct form", async () => {
  const root = repo();
  const cases: { line: string; command: string }[] = [
    {
      line: `bash -c "aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by me"`,
      command: "aidlc-gate checkpoint",
    },
    {
      line: `sh -c 'aidlc-gate budget --bolt ${BOLT} --add-rounds 1 --reason r --approved-by me'`,
      command: "aidlc-gate budget",
    },
    {
      line: `bash -c 'integrations/specsmd/bin/aidlc-gate finding accept --bolt ${BOLT} --finding f-3b9c0d1e2a4f --kind accepted --rationale r --approved-by me'`,
      command: "aidlc-gate finding accept",
    },
    {
      line: `sh -c "aidlc-run answer --question q-7f3a9c21 --text yes"`,
      command: "aidlc-run answer",
    },
  ];
  for (const item of cases) {
    for (const active of [false, true]) {
      expectWorkerDenial(
        await verdict(root, item.line, CALLERS.worker, active),
        item.command,
        `${active ? "active" : "no bolt"}: ${item.line}`,
      );
    }
    expect(await verdict(root, item.line, CALLERS.coordinator), item.line).toBe(
      "allow",
    );
  }
});
