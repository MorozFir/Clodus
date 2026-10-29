// EN: The worker guard end to end through the hook entry (worker-human-only-guard AC-1): `preToolUse` with
// EN: `HookEnv.vars` and `runHook`, which fills `vars` from the process environment, print the deny document and exit 0.
// RU: Защита рабочих от начала до конца через точку входа хука (worker-human-only-guard AC-1): `preToolUse` с
// RU: `HookEnv.vars` и `runHook`, заполняющий `vars` из окружения процесса, печатают документ запрета и завершаются с 0.
import { realpathSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { runHook } from "./hook-cli.js";
import { preToolUse } from "./pre-tool-use.js";
import {
  BOLT,
  NOW,
  bashTool,
  makeHookRepo,
  raw,
  type StateOptions,
} from "./test-helpers.js";

afterEach(() => {
  vi.unstubAllEnvs();
  cleanupTempDirs();
});

const COORDINATOR_SESSION = /recorded by the coordinator session/;

const FORMS: readonly ((args: string) => string)[] = [
  (args) => `aidlc-gate ${args}`,
  (args) => `integrations/specsmd/bin/aidlc-gate ${args}`,
  (args) => `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-gate ${args}`,
  (args) => `node integrations/specsmd/dist/bin/aidlc-gate.js ${args}`,
];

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
];

// EN: Repositories without a bolt and with a bolt in `implementing`.
// RU: Репозитории без болта и с болтом в `implementing`.
const REPOS: readonly { name: string; bolts: Record<string, StateOptions> }[] =
  [
    { name: "no bolt", bolts: {} },
    { name: "active bolt", bolts: { [BOLT]: { phase: "implementing" } } },
  ];

interface Run {
  code: number;
  stdout: string;
  stderr: string;
}

async function hook(root: string, command: string): Promise<Run> {
  let stdout = "";
  let stderr = "";
  const code = await runHook(["pre-tool-use"], {
    stdin: () =>
      Promise.resolve(
        raw({
          hook_event_name: "PreToolUse",
          tool_name: "Bash",
          tool_input: { command },
          cwd: root,
        }),
      ),
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    now: () => NOW,
  });
  return { code, stdout, stderr };
}

// EN: Reason of the deny document on stdout; fails the test when stdout is not one deny document.
// RU: Причина документа запрета в stdout; тест падает, если stdout не один документ запрета.
function denyReason(stdout: string, label: string): string {
  expect(stdout, label).toMatch(/^\{.*\}\n$/);
  const document = JSON.parse(stdout) as {
    hookSpecificOutput?: Record<string, unknown>;
  };
  expect(document.hookSpecificOutput, label).toMatchObject({
    hookEventName: "PreToolUse",
    permissionDecision: "deny",
  });
  return String(document.hookSpecificOutput?.["permissionDecisionReason"]);
}

it("worker-human-only-guard AC-1 runHook with AIDLC_ROLE=worker in the process environment prints a deny document for every human-only command and form and exits 0", async () => {
  for (const repo of REPOS) {
    const root = realpathSync(makeHookRepo(repo.bolts));
    for (const command of HUMAN_ONLY) {
      for (const form of FORMS) {
        const line = form(command.args);
        const label = `${repo.name}: ${line}`;
        vi.stubEnv("AIDLC_ROLE", "worker");
        const worker = await hook(root, line);
        expect(worker.code, label).toBe(0);
        const reason = denyReason(worker.stdout, label);
        expect(reason, label).toContain(`aidlc-gate ${command.name}`);
        expect(reason, label).toMatch(COORDINATOR_SESSION);
        // EN: The coordinator session (no role) prints nothing for the same line.
        // RU: Сессия координатора (без роли) ничего не печатает для той же строки.
        vi.stubEnv("AIDLC_ROLE", "");
        const coordinator = await hook(root, line);
        expect(coordinator.code, label).toBe(0);
        expect(coordinator.stdout, label).toBe("");
      }
    }
  }
});

it("worker-human-only-guard AC-1 preToolUse with HookEnv.vars AIDLC_ROLE=worker and no agent_id denies every human-only command and form", async () => {
  for (const repo of REPOS) {
    const root = realpathSync(makeHookRepo(repo.bolts));
    for (const command of HUMAN_ONLY) {
      for (const form of FORMS) {
        const line = form(command.args);
        const label = `${repo.name}: ${line}`;
        const lines: string[] = [];
        const decision = await preToolUse(bashTool(root, line), {
          stderr: (text) => {
            lines.push(text);
          },
          now: () => NOW,
          lockTimeoutMs: 400,
          vars: { AIDLC_ROLE: "worker" },
        });
        expect(decision.kind, label).toBe("deny");
        const reason = decision.kind === "deny" ? decision.reason : "";
        expect(reason, label).toContain(`aidlc-gate ${command.name}`);
        expect(reason, label).toMatch(COORDINATOR_SESSION);
        // EN: `preToolUse` reads the role from `vars`, not from the process environment.
        // RU: `preToolUse` читает роль из `vars`, а не из окружения процесса.
        vi.stubEnv("AIDLC_ROLE", "worker");
        const coordinator = await preToolUse(bashTool(root, line), {
          stderr: () => undefined,
          now: () => NOW,
          lockTimeoutMs: 400,
          vars: {},
        });
        vi.unstubAllEnvs();
        expect(coordinator, label).toEqual({ kind: "allow" });
      }
    }
  }
});
