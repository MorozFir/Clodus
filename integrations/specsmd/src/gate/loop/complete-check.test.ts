// EN: Tests of the completion conditions (complete-check-gate, design 4.9 and 8.4).
// RU: Тесты условий завершения (complete-check-gate, дизайн 4.9 и 8.4).
import { describe, expect, it } from "vitest";
import { createLedger } from "../ledger/ledger.js";
import { makeFinding } from "../ledger/test-helpers.js";
import { applyReports } from "../ledger/ledger.js";
import { makeReport } from "../ledger/test-helpers.js";
import type { Ledger, LedgerFinding } from "../ledger/types.js";
import { addConflict, emptyConflicts } from "./conflicts.js";
import { evaluateCompletion, type CompletionInput } from "./complete-check.js";
import { acFinding, makeState, NOW } from "./test-helpers.js";
import type { GateRef } from "./types.js";

const TREE = "c".repeat(40);
const green: GateRef = {
  round: 1,
  attempt: 1,
  ok: true,
  exit_code: 0,
  path: "memory-bank/bolts/demo-bolt/verification/gates/green-1-1.json",
  reviewed_tree: TREE,
  created: NOW,
};

function cleanLedger(): Ledger {
  const ledger = createLedger("demo-bolt");
  ledger.rounds = [
    {
      round: 1,
      roles: { security: "ok", functional: "ok", "edge-case": "ok" },
      decision: "done",
      reasons: ["clean"],
      load_bearing_open: 0,
    },
  ];
  return ledger;
}

function ledgerWithFinding(
  change: (finding: LedgerFinding) => void,
  body = acFinding(),
): Ledger {
  const ledger = applyReports(createLedger("demo-bolt"), {
    round: 1,
    reports: [makeReport("functional", [body], 1)],
    now: NOW,
  }).ledger;
  const finding = ledger.findings[0];
  if (finding === undefined) throw new Error("no finding");
  change(finding);
  ledger.rounds = [
    {
      round: 1,
      roles: { functional: "ok" },
      decision: "done",
      reasons: ["clean"],
    },
  ];
  return ledger;
}

function passing(over: Partial<CompletionInput> = {}): CompletionInput {
  return {
    state: makeState({
      phase: "reporting",
      round: 1,
      checkpoints: { report: { approved_by: "hana", at: NOW } },
      last_green: green,
    }),
    ledger: cleanLedger(),
    conflicts: emptyConflicts("demo-bolt"),
    tamper: { ok: true, modified: [], added: [], removed: [] },
    currentTree: TREE,
    ...over,
  };
}

function failed(result: ReturnType<typeof evaluateCompletion>): string[] {
  return result.conditions.filter((c) => !c.ok).map((c) => c.name);
}

describe("evaluateCompletion", () => {
  it("passes with exit 0 when every condition holds (AC-1)", () => {
    const result = evaluateCompletion(passing());
    expect(result).toMatchObject({ ok: true, exitCode: 0 });
    expect(failed(result)).toEqual([]);
  });

  it("lists every condition with pass/fail and a detail (AC-5)", () => {
    const names = evaluateCompletion(passing()).conditions.map((c) => c.name);
    expect(names).toEqual([
      "state-present",
      "phase",
      "checkpoint-report",
      "last-decision-done",
      "green-passed",
      "green-tree-current",
      "no-open-load-bearing",
      "no-open-needs-decision",
      "dispositions-complete",
      "no-open-conflict",
      "lock-intact",
    ]);
    for (const condition of evaluateCompletion(passing()).conditions) {
      expect(typeof condition.detail).toBe("string");
    }
  });

  it("is idempotent in phase complete", () => {
    const input = passing();
    if (input.state === null) throw new Error("no state");
    input.state = { ...input.state, phase: "complete" };
    expect(evaluateCompletion(input).ok).toBe(true);
  });

  it("fails with exit 3 naming the tree mismatch when production code changed after green (AC-2)", () => {
    const result = evaluateCompletion(passing({ currentTree: "d".repeat(40) }));
    expect(result.exitCode).toBe(3);
    expect(failed(result)).toEqual(["green-tree-current"]);
    const detail =
      result.conditions.find((c) => c.name === "green-tree-current")?.detail ??
      "";
    expect(detail).toContain(TREE);
    expect(detail).toContain("d".repeat(40));
  });

  it("fails when the tree cannot be computed", () => {
    expect(failed(evaluateCompletion(passing({ currentTree: null })))).toEqual([
      "green-tree-current",
    ]);
  });

  it("fails when no green gate passed", () => {
    const input = passing();
    if (input.state === null) throw new Error("no state");
    input.state = { ...input.state, last_green: null };
    expect(failed(evaluateCompletion(input))).toContain("green-passed");
    input.state = {
      ...input.state,
      last_green: { ...green, ok: false, exit_code: 3, reviewed_tree: null },
    };
    expect(failed(evaluateCompletion(input))).toContain("green-passed");
  });

  it("fails with exit 3 listing an open load-bearing finding (AC-3)", () => {
    const ledger = ledgerWithFinding((f) => {
      f.verification.status = "confirmed";
      f.load_bearing = true;
    });
    const result = evaluateCompletion(passing({ ledger }));
    expect(result.exitCode).toBe(3);
    expect(failed(result)).toContain("no-open-load-bearing");
    const id = ledger.findings[0]?.id ?? "";
    expect(
      result.conditions.find((c) => c.name === "no-open-load-bearing")?.detail,
    ).toContain(id);
  });

  it("fails on an open needs_decision finding", () => {
    const ledger = ledgerWithFinding((f) => {
      f.needs_decision = true;
      f.severity = "critical";
    });
    expect(failed(evaluateCompletion(passing({ ledger })))).toContain(
      "no-open-needs-decision",
    );
  });

  it("requires a disposition for open medium and not-reproduced findings", () => {
    const medium = ledgerWithFinding(
      (f) => {
        f.verification.status = "confirmed";
      },
      acFinding({ category: "unhandled-null", rule: null }),
    );
    expect(failed(evaluateCompletion(passing({ ledger: medium })))).toEqual([
      "dispositions-complete",
    ]);
    const notReproduced = ledgerWithFinding((f) => {
      f.severity = "low";
      f.advisory = true;
      f.verification.status = "not-reproduced";
    });
    expect(
      failed(evaluateCompletion(passing({ ledger: notReproduced }))),
    ).toEqual(["dispositions-complete"]);
  });

  it("accepts resolved findings and ignores low, pre-existing and refuted ones", () => {
    const accepted = ledgerWithFinding((f) => {
      f.status = "ACCEPTED";
    });
    expect(evaluateCompletion(passing({ ledger: accepted })).ok).toBe(true);
    const low = ledgerWithFinding((f) => {
      f.severity = "low";
    });
    expect(evaluateCompletion(passing({ ledger: low })).ok).toBe(true);
    const predates = ledgerWithFinding((f) => {
      f.advisory = true;
      f.verification.status = "predates";
    });
    expect(evaluateCompletion(passing({ ledger: predates })).ok).toBe(true);
    const originPredates = ledgerWithFinding((f) => {
      f.advisory = true;
      f.report = makeFinding({ origin: "predates_change" });
    });
    expect(evaluateCompletion(passing({ ledger: originPredates })).ok).toBe(
      true,
    );
  });

  it("fails on an open conflict", () => {
    const conflicts = addConflict(emptyConflicts("demo-bolt"), {
      test: "src/x.test.ts::a",
      ref: "s#AC-1",
      reason: "r",
      now: NOW,
    }).file;
    expect(failed(evaluateCompletion(passing({ conflicts })))).toEqual([
      "no-open-conflict",
    ]);
  });

  it("requires phase reporting and CP-C", () => {
    const input = passing();
    if (input.state === null) throw new Error("no state");
    input.state = { ...input.state, phase: "verifying", checkpoints: {} };
    expect(failed(evaluateCompletion(input))).toEqual([
      "phase",
      "checkpoint-report",
    ]);
  });

  it("requires a last decision of done", () => {
    const ledger = cleanLedger();
    ledger.rounds = [
      {
        round: 1,
        roles: { security: "ok" },
        decision: "fix",
        reasons: ["open-load-bearing"],
      },
    ];
    expect(failed(evaluateCompletion(passing({ ledger })))).toEqual([
      "last-decision-done",
    ]);
    expect(
      failed(
        evaluateCompletion(passing({ ledger: createLedger("demo-bolt") })),
      ),
    ).toEqual(["last-decision-done"]);
  });

  it("exits 4 when a locked test was modified, added or removed (AC-4)", () => {
    for (const tamper of [
      { ok: false, modified: ["src/x.test.ts"], added: [], removed: [] },
      { ok: false, modified: [], added: ["src/y.test.ts"], removed: [] },
      { ok: false, modified: [], added: [], removed: ["src/x.test.ts"] },
    ]) {
      const result = evaluateCompletion(passing({ tamper }));
      expect(result.exitCode).toBe(4);
      expect(failed(result)).toEqual(["lock-intact"]);
    }
  });

  it("exits 4 when the lock cannot be read", () => {
    const result = evaluateCompletion(
      passing({ tamper: null, lockProblem: "cannot read test lock" }),
    );
    expect(result.exitCode).toBe(4);
    expect(
      result.conditions.find((c) => c.name === "lock-intact")?.detail,
    ).toContain("cannot read");
  });

  it("tamper takes precedence over other failures", () => {
    const result = evaluateCompletion(
      passing({
        currentTree: "d".repeat(40),
        tamper: { ok: false, modified: ["a.test.ts"], added: [], removed: [] },
      }),
    );
    expect(result.exitCode).toBe(4);
    expect(failed(result)).toEqual(["green-tree-current", "lock-intact"]);
  });

  it("exits 3 for a missing state file (edge case)", () => {
    const result = evaluateCompletion({
      state: null,
      ledger: null,
      conflicts: null,
      tamper: null,
      currentTree: null,
    });
    expect(result).toMatchObject({ ok: false, exitCode: 3 });
    expect(failed(result)).toContain("state-present");
  });
});
