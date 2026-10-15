import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { makeDelegateRepo } from "../models/delegate/test-helpers.js";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { runHook } from "./hook-cli.js";
import { updateDocument } from "./output.js";
import { preToolUse } from "./pre-tool-use.js";
import { NOW, input, makeEnv, raw } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const IMPLEMENTER = {
  subagent_type: "aidlc-implementer",
  description: "implement the bolt",
  prompt: "Implement the planned units.",
};

interface Run {
  code: number;
  stdout: string;
  stderr: string;
}

async function run(stdin: string): Promise<Run> {
  let stdout = "";
  let stderr = "";
  const code = await runHook(["pre-tool-use"], {
    stdin: () => Promise.resolve(stdin),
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

const agentStdin = (root: string, toolInput: Record<string, unknown>): string =>
  raw({
    hook_event_name: "PreToolUse",
    tool_name: "Agent",
    tool_input: toolInput,
    cwd: root,
  });

describe("updateDocument", () => {
  it("prints the allow document with the updated input on one line", () => {
    expect(updateDocument({ prompt: "p", model: "mira" })).toBe(
      '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"allow","updatedInput":{"prompt":"p","model":"mira"}}}\n',
    );
  });
});

describe("preToolUse for the Agent tool", () => {
  it("returns the completed input for an aidlc role while a bolt is active", async () => {
    const root = makeDelegateRepo();
    const decision = await preToolUse(
      input({
        event: "PreToolUse",
        toolName: "Agent",
        toolInput: IMPLEMENTER,
        cwd: root,
      }),
      makeEnv(),
    );
    expect(decision).toEqual({
      kind: "update",
      updatedInput: { ...IMPLEMENTER, model: "mira", effort: "m" },
    });
  });

  it("allows a subagent outside aidlc unchanged", async () => {
    const root = makeDelegateRepo();
    const decision = await preToolUse(
      input({
        event: "PreToolUse",
        toolName: "Agent",
        toolInput: { subagent_type: "general-purpose", prompt: "x" },
        cwd: root,
      }),
      makeEnv(),
    );
    expect(decision).toEqual({ kind: "allow" });
  });
});

describe("runHook for the Agent tool", () => {
  it("prints updatedInput with every original field", async () => {
    const root = makeDelegateRepo();
    const toolInput = { ...IMPLEMENTER, run_in_background: true };
    const result = await run(agentStdin(root, toolInput));
    expect(result.code).toBe(0);
    expect(result.stdout).toBe(
      `${JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "allow",
          updatedInput: { ...toolInput, model: "mira", effort: "m" },
        },
      })}\n`,
    );
  });

  it("prints a deny document naming the expected model", async () => {
    const root = makeDelegateRepo();
    const result = await run(
      agentStdin(root, { ...IMPLEMENTER, model: "kenta" }),
    );
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          "aidlc-implementer must run on model mira (bolt demo-bolt, stage verify.implementer); got kenta",
      },
    });
  });

  it("prints nothing for a subagent outside aidlc", async () => {
    const root = makeDelegateRepo();
    const result = await run(
      agentStdin(root, { subagent_type: "general-purpose", prompt: "x" }),
    );
    expect(result.code).toBe(0);
    expect(result.stdout).toBe("");
  });

  it("prints nothing without an active bolt", async () => {
    const root = makeDelegateRepo({ active: false });
    const result = await run(agentStdin(root, IMPLEMENTER));
    expect(result.code).toBe(0);
    expect(result.stdout).toBe("");
  });

  it("denies instead of failing open when the project rules are corrupt", async () => {
    const root = makeDelegateRepo();
    writeFileSync(
      join(root, "memory-bank", "model-selection.yaml"),
      "schema: [unclosed\n",
    );
    const result = await run(agentStdin(root, IMPLEMENTER));
    expect(result.code).toBe(0);
    const document = JSON.parse(result.stdout) as {
      hookSpecificOutput: {
        permissionDecision: string;
        permissionDecisionReason: string;
      };
    };
    expect(document.hookSpecificOutput.permissionDecision).toBe("deny");
    expect(document.hookSpecificOutput.permissionDecisionReason).toContain(
      "aidlc-hook: cannot resolve the model of aidlc-implementer for bolt demo-bolt",
    );
  });
});
