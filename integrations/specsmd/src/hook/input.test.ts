import { describe, expect, it } from "vitest";
import { HookInputError, parseHookInput } from "./input.js";
import { raw } from "./test-helpers.js";

describe("parseHookInput", () => {
  it("maps the protocol fields of a pre-tool-use call", () => {
    const parsed = parseHookInput(
      raw({
        hook_event_name: "PreToolUse",
        tool_name: "Edit",
        tool_input: { file_path: "src/x.ts" },
        cwd: "/work",
        agent_id: "a-1",
        agent_type: "aidlc-implementer",
      }),
    );
    expect(parsed).toEqual({
      event: "PreToolUse",
      toolName: "Edit",
      toolInput: { file_path: "src/x.ts" },
      cwd: "/work",
      agentId: "a-1",
      agentType: "aidlc-implementer",
      stopHookActive: false,
      source: undefined,
    });
  });

  it("reads stop_hook_active and the session start source", () => {
    const parsed = parseHookInput(
      raw({ stop_hook_active: true, source: "compact" }),
    );
    expect(parsed.stopHookActive).toBe(true);
    expect(parsed.source).toBe("compact");
  });

  it("treats a missing agent_id as the main session", () => {
    expect(parseHookInput("{}").agentId).toBeUndefined();
    expect(parseHookInput('{"agent_id":""}').agentId).toBeUndefined();
  });

  it("ignores fields of the wrong type instead of failing", () => {
    const parsed = parseHookInput(
      '{"tool_name":5,"tool_input":[1],"cwd":null,"agent_id":7,"stop_hook_active":"yes","source":{}}',
    );
    expect(parsed).toEqual({
      event: undefined,
      toolName: undefined,
      toolInput: {},
      cwd: undefined,
      agentId: undefined,
      agentType: undefined,
      stopHookActive: false,
      source: undefined,
    });
  });

  it("ignores unknown fields", () => {
    expect(() => parseHookInput('{"future_field":{"a":1}}')).not.toThrow();
  });

  it.each(["", "   ", "{", "[]", "null", '"text"', "12"])(
    "rejects %j with a HookInputError",
    (text) => {
      expect(() => parseHookInput(text)).toThrow(HookInputError);
    },
  );
});
