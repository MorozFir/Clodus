// EN: Tests of the phase machine (loop-state-and-phases AC-2, design 4.3).
// RU: Тесты автомата фаз (loop-state-and-phases AC-2, дизайн 4.3).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nextCommand, transitionOwner } from "./phases.js";
import { makeState } from "./test-helpers.js";
import { FINAL_PHASES, PHASES, type Phase } from "./types.js";

const ALLOWED: [Phase, Phase, string][] = [
  ["planning", "test-authoring", "phase"],
  ["test-authoring", "locking", "red"],
  ["locking", "implementing", "checkpoint"],
  ["implementing", "verifying", "green"],
  ["verifying", "triaging", "ingest"],
  ["triaging", "deciding", "tally"],
  ["deciding", "extending-tests", "decide"],
  ["deciding", "reporting", "decide"],
  ["deciding", "awaiting-human", "escalate"],
  ["extending-tests", "implementing", "lock"],
  ["implementing", "awaiting-human", "escalate"],
  ["reporting", "complete", "complete-check"],
  ["reporting", "extending-tests", "resume"],
  ["awaiting-human", "deciding", "resume"],
  ["awaiting-human", "extending-tests", "resume"],
  ["planning", "aborted", "abort"],
  ["awaiting-human", "aborted", "abort"],
];

describe("transitionOwner", () => {
  it.each(ALLOWED)("allows %s -> %s (owned by %s)", (from, to, owner) => {
    expect(transitionOwner(from, to)).toBe(owner);
  });

  it.each([
    ["planning", "implementing"],
    ["planning", "verifying"],
    ["test-authoring", "implementing"],
    ["locking", "verifying"],
    ["verifying", "deciding"],
    ["triaging", "reporting"],
    ["reporting", "implementing"],
    ["complete", "planning"],
    ["aborted", "planning"],
  ] as [Phase, Phase][])("rejects %s -> %s", (from, to) => {
    expect(transitionOwner(from, to)).toBeNull();
  });

  it("never leaves a final phase (property)", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...FINAL_PHASES),
        fc.constantFrom(...PHASES),
        (from, to) => transitionOwner(from, to) === null,
      ),
    );
  });

  it("allows abort from every non-final phase and nothing else into aborted", () => {
    for (const from of PHASES) {
      const expected = FINAL_PHASES.includes(from) ? null : "abort";
      expect(transitionOwner(from, "aborted")).toBe(expected);
    }
  });

  it("lets every active phase hand over to a human", () => {
    for (const from of PHASES) {
      if (FINAL_PHASES.includes(from) || from === "awaiting-human") {
        continue;
      }
      expect(transitionOwner(from, "awaiting-human")).not.toBeNull();
    }
  });
});

describe("nextCommand", () => {
  const cmd = (state: ReturnType<typeof makeState>): string | null =>
    nextCommand(state);

  it("asks for CP-A, then for the phase change", () => {
    expect(cmd(makeState({ phase: "planning" }))).toBe(
      "aidlc-gate checkpoint --bolt demo-bolt --name plan --approved-by <name>",
    );
    expect(
      cmd(
        makeState({
          phase: "planning",
          checkpoints: { plan: { approved_by: "h", at: "t" } },
        }),
      ),
    ).toBe("aidlc-gate phase --bolt demo-bolt --set test-authoring");
  });

  it("points to the gate of each phase", () => {
    expect(cmd(makeState({ phase: "test-authoring" }))).toBe(
      "aidlc-gate red --bolt demo-bolt",
    );
    expect(cmd(makeState({ phase: "locking", lock_pending: true }))).toBe(
      "aidlc-gate lock --bolt demo-bolt",
    );
    expect(cmd(makeState({ phase: "locking", lock_pending: false }))).toBe(
      "aidlc-gate checkpoint --bolt demo-bolt --name tests --approved-by <name>",
    );
    expect(cmd(makeState({ phase: "implementing" }))).toBe(
      "aidlc-gate green --bolt demo-bolt",
    );
    expect(cmd(makeState({ phase: "verifying", round: 2 }))).toBe(
      "aidlc-gate ingest --bolt demo-bolt --round 2",
    );
    expect(cmd(makeState({ phase: "triaging", round: 2 }))).toBe(
      "aidlc-gate tally --bolt demo-bolt --round 2",
    );
    expect(cmd(makeState({ phase: "deciding" }))).toBe(
      "aidlc-gate decide --bolt demo-bolt",
    );
    expect(
      cmd(makeState({ phase: "extending-tests", lock_pending: false })),
    ).toBe("aidlc-gate red --bolt demo-bolt --findings");
    expect(
      cmd(makeState({ phase: "extending-tests", lock_pending: true })),
    ).toBe("aidlc-gate lock --bolt demo-bolt");
  });

  it("asks for CP-C and then the completion check in reporting", () => {
    expect(cmd(makeState({ phase: "reporting" }))).toBe(
      "aidlc-gate checkpoint --bolt demo-bolt --name report --approved-by <name>",
    );
    expect(
      cmd(
        makeState({
          phase: "reporting",
          checkpoints: { report: { approved_by: "h", at: "t" } },
        }),
      ),
    ).toBe("aidlc-gate complete-check --bolt demo-bolt");
  });

  it("offers the human options while awaiting a human and nothing when final", () => {
    const waiting = cmd(
      makeState({
        phase: "awaiting-human",
        escalation: {
          kind: "decision",
          reasons: ["budget"],
          summary: "",
          at: "t",
          resume_phase: "deciding",
        },
      }),
    );
    expect(waiting).toContain("aidlc-gate resume --bolt demo-bolt");
    expect(cmd(makeState({ phase: "complete" }))).toBeNull();
    expect(cmd(makeState({ phase: "aborted" }))).toBeNull();
  });
});
