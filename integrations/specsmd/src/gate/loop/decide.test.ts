// EN: Table-driven tests of the termination decision (decide-termination, design 4.8).
// RU: Табличные тесты решения о завершении (decide-termination, дизайн 4.8).
import { describe, expect, it } from "vitest";
import { applyReports } from "../ledger/ledger.js";
import { acFinding, makeState, NOW } from "./test-helpers.js";
import {
  buildDecideInput,
  decideTermination,
  workSets,
  type DecideInput,
} from "./decide.js";
import { emptyConflicts, addConflict } from "./conflicts.js";
import { createLedger } from "../ledger/ledger.js";
import { makeFinding, makeReport } from "../ledger/test-helpers.js";
import type { Ledger } from "../ledger/types.js";

const base: DecideInput = {
  round: 1,
  maxRounds: 3,
  maxFixAttempts: 2,
  roles: { security: "ok", functional: "ok", "edge-case": "ok" },
  openConflict: false,
  needsDecision: [],
  regressions: [],
  loadBearing: [],
  reproRequired: [],
  previousWorkSet: null,
  attemptsExhausted: [],
};

function decide(over: Partial<DecideInput>) {
  return decideTermination({ ...base, ...over });
}

describe("decideTermination: every row of design 4.8", () => {
  it.each([
    ["1 open conflict", { openConflict: true }, "escalate", ["conflict"], 6],
    [
      "2 needs_decision",
      { needsDecision: ["f-1"] },
      "escalate",
      ["decision-needed"],
      6,
    ],
    [
      "3 failed verifier with an empty set",
      { roles: { security: "ok", functional: "failed", "edge-case": "ok" } },
      "escalate",
      ["verifier-failure"],
      6,
    ],
    [
      "4 regression",
      { regressions: ["f-1-r2"], loadBearing: ["f-2"] },
      "escalate",
      ["oscillation"],
      6,
    ],
    ["5 clean", {}, "done", ["clean"], 0],
    ["6 budget", { round: 3, loadBearing: ["f-1"] }, "escalate", ["budget"], 6],
    [
      "7 no progress (equal)",
      { round: 2, loadBearing: ["f-1", "f-2"], previousWorkSet: 2 },
      "escalate",
      ["no-progress"],
      6,
    ],
    [
      "7 no progress (more)",
      { round: 2, loadBearing: ["f-1", "f-2", "f-3"], previousWorkSet: 2 },
      "escalate",
      ["no-progress"],
      6,
    ],
    [
      "8 fix attempts",
      { loadBearing: ["f-1"], attemptsExhausted: ["f-1"] },
      "escalate",
      ["no-progress"],
      6,
    ],
    ["9 fix", { loadBearing: ["f-1"] }, "fix", ["open-load-bearing"], 3],
    [
      "9 fix with progress",
      { round: 2, loadBearing: ["f-1"], previousWorkSet: 2 },
      "fix",
      ["open-load-bearing"],
      3,
    ],
  ] as [string, Partial<DecideInput>, string, string[], number][])(
    "%s",
    (_name, over, decision, reasons, exitCode) => {
      expect(decide(over)).toEqual({ decision, reasons, exitCode });
    },
  );
});

describe("decideTermination: precedence", () => {
  it("a conflict wins over everything", () => {
    expect(
      decide({
        openConflict: true,
        needsDecision: ["f-1"],
        regressions: ["f-1-r2"],
        round: 3,
        loadBearing: ["f-2"],
      }).reasons,
    ).toEqual(["conflict"]);
  });

  it("needs_decision wins over a failed verifier, oscillation and budget", () => {
    expect(
      decide({
        needsDecision: ["f-1"],
        roles: { security: "failed" },
        regressions: ["f-9-r2"],
        round: 3,
      }).reasons,
    ).toEqual(["decision-needed"]);
  });

  it("a failed verifier wins over oscillation, clean and budget", () => {
    expect(
      decide({ roles: { security: "failed" }, regressions: ["f-9-r2"] })
        .reasons,
    ).toEqual(["verifier-failure"]);
    expect(decide({ roles: { security: "failed" } }).decision).toBe("escalate");
  });

  it("oscillation escalates even when every other rule would allow a fix", () => {
    const result = decide({
      regressions: ["f-1-r2"],
      loadBearing: ["f-2"],
      round: 1,
    });
    expect(result).toEqual({
      decision: "escalate",
      reasons: ["oscillation"],
      exitCode: 6,
    });
  });

  it("clean wins over the budget on the last round", () => {
    expect(decide({ round: 3 })).toMatchObject({
      decision: "done",
      reasons: ["clean"],
    });
  });

  it("budget wins over no-progress and fix attempts", () => {
    expect(
      decide({
        round: 3,
        loadBearing: ["f-1"],
        previousWorkSet: 1,
        attemptsExhausted: ["f-1"],
      }).reasons,
    ).toEqual(["budget"]);
  });

  it("no-progress needs a previous round and a round >= 2", () => {
    expect(
      decide({ round: 1, loadBearing: ["f-1"], previousWorkSet: 0 }).decision,
    ).toBe("fix");
    expect(
      decide({ round: 2, loadBearing: ["f-1"], previousWorkSet: null })
        .decision,
    ).toBe("fix");
  });

  it("extra rounds raise the budget", () => {
    expect(
      decide({ round: 3, maxRounds: 4, loadBearing: ["f-1"] }).decision,
    ).toBe("fix");
    expect(
      decide({ round: 4, maxRounds: 4, loadBearing: ["f-1"] }).reasons,
    ).toEqual(["budget"]);
  });
});

describe("decideTermination: repro-required findings (coordinator note 1)", () => {
  it("routes unverified medium findings to the fix loop", () => {
    expect(decide({ reproRequired: ["f-1"] })).toEqual({
      decision: "fix",
      reasons: ["repro-required"],
      exitCode: 3,
    });
  });

  it("lists both reasons when both sets are non-empty", () => {
    expect(
      decide({ loadBearing: ["f-1"], reproRequired: ["f-2"] }).reasons,
    ).toEqual(["open-load-bearing", "repro-required"]);
  });

  it("counts them in the budget and no-progress rules", () => {
    expect(decide({ round: 3, reproRequired: ["f-1"] }).reasons).toEqual([
      "budget",
    ]);
    expect(
      decide({
        round: 2,
        loadBearing: ["f-1"],
        reproRequired: ["f-2"],
        previousWorkSet: 2,
      }).reasons,
    ).toEqual(["no-progress"]);
  });

  it("an empty load-bearing set is not clean while a repro is required", () => {
    expect(decide({ reproRequired: ["f-1"] }).decision).not.toBe("done");
  });
});

describe("workSets and buildDecideInput", () => {
  function ledgerWith(...findings: ReturnType<typeof makeFinding>[]): Ledger {
    return applyReports(createLedger("demo-bolt"), {
      round: 1,
      reports: [makeReport("functional", findings, 1)],
      now: NOW,
    }).ledger;
  }

  it("splits findings into load-bearing, repro-required and needs-decision", () => {
    const unverified = ledgerWith(acFinding({ severity: "medium" }));
    const sets = workSets(unverified);
    expect(sets.loadBearing).toEqual([]);
    expect(sets.reproRequired.map((f) => f.id)).toEqual(
      unverified.findings.map((f) => f.id),
    );

    const confirmed = structuredClone(unverified);
    const only = confirmed.findings[0];
    if (only === undefined) throw new Error("no finding");
    only.verification.status = "confirmed";
    only.load_bearing = true;
    expect(workSets(confirmed).loadBearing).toHaveLength(1);
    expect(workSets(confirmed).reproRequired).toHaveLength(0);

    const critical = structuredClone(unverified);
    const c = critical.findings[0];
    if (c === undefined) throw new Error("no finding");
    c.needs_decision = true;
    expect(workSets(critical).needsDecision).toHaveLength(1);
    expect(workSets(critical).reproRequired).toHaveLength(0);
  });

  it("ignores low findings, advisory findings and findings that are not OPEN", () => {
    const low = ledgerWith(
      acFinding({
        severity: "low",
        repro: { kind: "none", language: "ts", sketch: "" },
      }),
    );
    expect(workSets(low).reproRequired).toHaveLength(0);
    const advisory = structuredClone(ledgerWith(acFinding()));
    const a = advisory.findings[0];
    if (a === undefined) throw new Error("no finding");
    a.advisory = true;
    expect(workSets(advisory).reproRequired).toHaveLength(0);
    const fixed = structuredClone(ledgerWith(acFinding()));
    const f = fixed.findings[0];
    if (f === undefined) throw new Error("no finding");
    f.status = "ACCEPTED";
    expect(workSets(fixed).reproRequired).toHaveLength(0);
  });

  it("builds the input from the last round, the previous work set and the conflicts", () => {
    const ledger = ledgerWith(acFinding({ severity: "medium" }));
    const state = makeState({
      phase: "deciding",
      round: 1,
      round_stats: [],
    });
    const input = buildDecideInput(ledger, state, emptyConflicts("demo-bolt"));
    expect(input).toMatchObject({
      round: 1,
      maxRounds: 3,
      maxFixAttempts: 2,
      openConflict: false,
      previousWorkSet: null,
      loadBearing: [],
    });
    expect(input.reproRequired).toHaveLength(1);
    expect(input.roles).toEqual({ functional: "ok" });

    const second = buildDecideInput(
      ledger,
      makeState({
        round: 2,
        extra_rounds_used: 1,
        round_stats: [{ round: 1, load_bearing: 2, repro_required: 1 }],
      }),
      addConflict(emptyConflicts("demo-bolt"), {
        test: "a.test.ts::t",
        ref: "s#AC-1",
        reason: "r",
        now: NOW,
      }).file,
    );
    expect(second.maxRounds).toBe(4);
    expect(second.previousWorkSet).toBe(3);
    expect(second.openConflict).toBe(true);
  });

  it("marks work-set findings whose fix attempts reached the limit", () => {
    const ledger = structuredClone(ledgerWith(acFinding()));
    const only = ledger.findings[0];
    if (only === undefined) throw new Error("no finding");
    only.verification.status = "confirmed";
    only.load_bearing = true;
    only.fix_attempts = 2;
    const input = buildDecideInput(
      ledger,
      makeState({ round: 1 }),
      emptyConflicts("demo-bolt"),
    );
    expect(input.attemptsExhausted).toEqual([only.id]);
  });

  it("reports regressions of the current round", () => {
    const ledger = structuredClone(ledgerWith(acFinding()));
    ledger.rounds = [
      {
        round: 1,
        roles: { functional: "ok" },
        oscillation: ["f-aaaaaaaaaaaa-r1"],
      },
    ];
    const input = buildDecideInput(
      ledger,
      makeState({ round: 1 }),
      emptyConflicts("demo-bolt"),
    );
    expect(input.regressions).toEqual(["f-aaaaaaaaaaaa-r1"]);
  });
});
