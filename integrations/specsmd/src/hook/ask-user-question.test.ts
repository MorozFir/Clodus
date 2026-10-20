// EN: `AskUserQuestion` is denied to workers and subagents with a reason that names `aidlc-run ask`.
// RU: `AskUserQuestion` запрещен рабочим и субагентам с причиной, называющей `aidlc-run ask`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  makeTempDir,
  REPOSITORY_ROOT,
} from "../shared/test-helpers.js";
import { checkAskUserQuestion } from "./ask-user-question.js";
import { preToolUse } from "./pre-tool-use.js";
import { input, makeEnv } from "./test-helpers.js";
import type { HookInput } from "./types.js";

afterEach(cleanupTempDirs);

const TOOL_INPUT = {
  questions: [
    {
      question: "Approve the plan?",
      header: "CP-A",
      options: [{ label: "approve" }, { label: "reject" }],
      multiSelect: false,
    },
  ],
};

function askTool(
  cwd: string | undefined,
  overrides: Partial<HookInput> = {},
): HookInput {
  return input({
    event: "PreToolUse",
    toolName: "AskUserQuestion",
    toolInput: TOOL_INPUT,
    cwd,
    ...overrides,
  });
}

function envWith(vars: Record<string, string>) {
  return { ...makeEnv(), vars };
}

describe("AskUserQuestion in pre-tool-use", () => {
  it("denies AskUserQuestion under AIDLC_ROLE worker with a reason naming aidlc-run ask", async () => {
    const root = makeRepo();

    const decision = await preToolUse(
      askTool(root),
      envWith({ AIDLC_ROLE: "worker" }),
    );

    expect(decision.kind).toBe("deny");
    expect(decision.kind === "deny" ? decision.reason : "").toContain(
      "aidlc-run ask",
    );
  });

  it("denies AskUserQuestion for input with agent_id, also outside a work tree, and allows the coordinator", async () => {
    const root = makeRepo();
    const outside = makeTempDir("aidlc-outside-");

    const subagent = await preToolUse(
      askTool(root, { agentId: "agent-7c1d", agentType: "general-purpose" }),
      envWith({}),
    );
    const subagentOutside = await preToolUse(
      askTool(outside, { agentId: "agent-7c1d" }),
      envWith({}),
    );
    const workerWithoutCwd = await preToolUse(
      askTool(undefined),
      envWith({ AIDLC_ROLE: "implementer" }),
    );
    const coordinator = await preToolUse(askTool(root), envWith({}));
    const namedCoordinator = await preToolUse(
      askTool(root),
      envWith({ AIDLC_ROLE: "coordinator" }),
    );

    expect(subagent.kind).toBe("deny");
    expect(subagent.kind === "deny" ? subagent.reason : "").toContain(
      "aidlc-run ask",
    );
    expect(subagentOutside.kind).toBe("deny");
    expect(workerWithoutCwd.kind).toBe("deny");
    expect(coordinator.kind).toBe("allow");
    expect(namedCoordinator.kind).toBe("allow");
  });
});

describe("checkAskUserQuestion", () => {
  it("decides by the worker role and agent_id", () => {
    const root = makeRepo();
    const cases: {
      label: string;
      hook: HookInput;
      vars: Record<string, string>;
      kind: string;
    }[] = [
      {
        label: "worker role",
        hook: askTool(root),
        vars: { AIDLC_ROLE: "worker" },
        kind: "deny",
      },
      {
        label: "other non-empty role",
        hook: askTool(root),
        vars: { AIDLC_ROLE: "implementer" },
        kind: "deny",
      },
      {
        label: "agent id",
        hook: askTool(root, { agentId: "agent-1" }),
        vars: {},
        kind: "deny",
      },
      {
        label: "coordinator role",
        hook: askTool(root),
        vars: { AIDLC_ROLE: "coordinator" },
        kind: "allow",
      },
      {
        label: "empty role",
        hook: askTool(root),
        vars: { AIDLC_ROLE: "" },
        kind: "allow",
      },
      { label: "no role", hook: askTool(root), vars: {}, kind: "allow" },
    ];
    for (const item of cases) {
      const decision = checkAskUserQuestion(item.hook, item.vars);
      expect(decision.kind, item.label).toBe(item.kind);
      if (decision.kind === "deny") {
        expect(decision.reason, item.label).toContain("aidlc-run ask");
      }
    }
  });
});

describe("hook matcher", () => {
  it("includes AskUserQuestion in the PreToolUse matcher of the project settings", () => {
    const settings = JSON.parse(
      readFileSync(join(REPOSITORY_ROOT, ".claude", "settings.json"), "utf8"),
    ) as {
      hooks: { PreToolUse: { matcher: string }[] };
    };

    const matchers = settings.hooks.PreToolUse.flatMap((entry) =>
      entry.matcher.split("|"),
    );

    expect(matchers).toContain("AskUserQuestion");
    expect(matchers).toContain("Agent");
  });
});
