import { describe, expect, it } from "vitest";
import { blockDocument, contextDocument, denyDocument } from "./output.js";

describe("hook output documents", () => {
  it("denies with the PreToolUse permission decision (design 6.3)", () => {
    const text = denyDocument("managed by aidlc-gate");
    expect(text.endsWith("\n")).toBe(true);
    expect(JSON.parse(text)).toEqual({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: "managed by aidlc-gate",
      },
    });
  });

  it("blocks a stop with decision and reason (design 6.4)", () => {
    expect(JSON.parse(blockDocument("write the report"))).toEqual({
      decision: "block",
      reason: "write the report",
    });
  });

  it("injects additional context at session start (design 6.5)", () => {
    expect(JSON.parse(contextDocument("bolt x is verifying"))).toEqual({
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: "bolt x is verifying",
      },
    });
  });

  it("emits a single line of JSON for text with quotes and new lines", () => {
    const text = denyDocument('line "1"\nline 2');
    expect(text.trimEnd().includes("\n")).toBe(false);
    expect(
      (
        JSON.parse(text) as {
          hookSpecificOutput: { permissionDecisionReason: string };
        }
      ).hookSpecificOutput.permissionDecisionReason,
    ).toBe('line "1"\nline 2');
  });
});
