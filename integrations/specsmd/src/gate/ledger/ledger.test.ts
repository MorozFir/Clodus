import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { findingId, fingerprintOf } from "./fingerprint.js";
import {
  accept,
  applyReports,
  createLedger,
  evaluateLoadBearing,
  lastRound,
  linkTests,
  loadBearingSet,
  markFixed,
  markNotReproduced,
  recordDecision,
} from "./ledger.js";
import { tally, triagePlan } from "./triage.js";
import {
  getFinding,
  ingestRound,
  makeFinding,
  makeReport,
  makeVerdict,
  NOW,
  type FindingOverrides,
} from "./test-helpers.js";
import { TransitionError } from "./errors.js";
import {
  TERMINAL_STATUSES,
  severityRank,
  type Ledger,
  type LedgerFinding,
} from "./types.js";

// EN: Acceptance criteria and edge cases of story ledger-state-machine (and the state-affecting parts of the others).
// RU: Критерии приемки и граничные случаи истории ledger-state-machine (и связанные части других историй).

const BOLT = "demo-bolt";

const ingest = ingestRound;
const get = getFinding;

const SQL = makeFinding();
const SQL_ID = findingId(fingerprintOf(SQL));

function confirm(ledger: Ledger, id: string): Ledger {
  const plan = triagePlan(ledger);
  const items = plan.filter((p) => p.finding === id);
  const verdicts = items.map((item) => ({
    ref: item.output,
    verdict: makeVerdict({
      finding: id,
      lens: item.lens,
      round: lastRound(ledger),
    }),
  }));
  return tally(ledger, items, verdicts, { now: NOW }).ledger;
}

describe("createLedger", () => {
  it("creates an empty ledger for the bolt", () => {
    expect(createLedger(BOLT)).toEqual({
      schema: "aidlc-findings-ledger/v1",
      bolt: BOLT,
      rounds: [],
      findings: [],
      suppressed: [],
    });
  });
});

describe("applyReports: ingestion", () => {
  it("creates an OPEN record with the documented fields", () => {
    const ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    expect(ledger.findings).toHaveLength(1);
    const record = get(ledger, SQL_ID);
    expect(record).toMatchObject({
      id: SQL_ID,
      fingerprint: fingerprintOf(SQL),
      reporters: ["security"],
      first_round: 1,
      last_seen_round: 1,
      baseline_state: "new",
      status: "OPEN",
      verification: { status: "unverified", votes: [] },
      severity: "high",
      severity_reported: "high",
      confidence: 0.85,
      load_bearing: false,
      needs_decision: false,
      advisory: false,
      fix_attempts: 0,
      repro_tests: [],
      regression_of: null,
      resolution: null,
    });
    expect(record.report.title).toBe(SQL.title);
    expect(record.history).toEqual([{ at: NOW, round: 1, event: "ingested" }]);
    expect(ledger.rounds).toEqual([{ round: 1, roles: { security: "ok" } }]);
  });

  it("records failed roles in the round entry", () => {
    const ledger = ingest(createLedger(BOLT), 1, { security: [] }, [
      "edge-case",
    ]);
    expect(ledger.rounds[0]?.roles).toEqual({
      security: "ok",
      "edge-case": "failed",
    });
  });

  it("deduplicates the same fingerprint reported by two roles", () => {
    const ledger = ingest(createLedger(BOLT), 1, {
      security: [{ severity: "medium", confidence: 0.6 }],
      "edge-case": [{ severity: "high", confidence: 0.9 }],
    });
    expect(ledger.findings).toHaveLength(1);
    expect(ledger.findings[0]?.reporters).toEqual(["security", "edge-case"]);
    expect(ledger.findings[0]?.severity).toBe("high");
    expect(ledger.findings[0]?.confidence).toBe(0.9);
  });

  it("marks unchanged and absent states in round 2", () => {
    const other = { location: { snippet: "other()" } };
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}, other] });
    ledger = ingest(ledger, 2, { security: [{}] });
    expect(get(ledger, SQL_ID).baseline_state).toBe("unchanged");
    expect(get(ledger, SQL_ID).last_seen_round).toBe(2);
    const otherId = findingId(fingerprintOf(makeFinding(other)));
    expect(get(ledger, otherId).baseline_state).toBe("absent");
    expect(get(ledger, otherId).last_seen_round).toBe(1);
    expect(get(ledger, otherId).status).toBe("OPEN");
  });

  it("marks the same group with another category as updated", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = ingest(ledger, 2, { security: [{ category: "ac-not-met" }] });
    const updated = ledger.findings.find(
      (f) => f.report.category === "ac-not-met",
    );
    expect(updated?.baseline_state).toBe("updated");
    expect(get(ledger, SQL_ID).baseline_state).toBe("absent");
  });

  it("rejects rounds out of order", () => {
    const empty = createLedger(BOLT);
    expect(() =>
      applyReports(empty, { round: 2, reports: [], now: NOW }),
    ).toThrow(TransitionError);
    const first = ingest(empty, 1, { security: [] });
    expect(() =>
      applyReports(first, { round: 1, reports: [], now: NOW }),
    ).toThrow(/round/);
    expect(() =>
      applyReports(first, { round: 3, reports: [], now: NOW }),
    ).toThrow(TransitionError);
  });

  it("rejects reports of another bolt, another round or a repeated role", () => {
    const empty = createLedger(BOLT);
    expect(() =>
      applyReports(empty, {
        round: 1,
        reports: [makeReport("security", [], 1, "other-bolt")],
        now: NOW,
      }),
    ).toThrow(TransitionError);
    expect(() =>
      applyReports(empty, {
        round: 1,
        reports: [makeReport("security", [], 2)],
        now: NOW,
      }),
    ).toThrow(TransitionError);
    expect(() =>
      applyReports(empty, {
        round: 1,
        reports: [makeReport("security", [], 1), makeReport("security", [], 1)],
        now: NOW,
      }),
    ).toThrow(TransitionError);
  });

  it("does not mutate its input", () => {
    const before = ingest(createLedger(BOLT), 1, { security: [{}] });
    const snapshot = structuredClone(before);
    ingest(before, 2, { security: [{ severity: "low" }] });
    expect(before).toEqual(snapshot);
  });

  it("keeps severity_reported and never raises severity when a finding is reported higher later", () => {
    let ledger = ingest(createLedger(BOLT), 1, {
      security: [{ severity: "medium" }],
    });
    ledger = ingest(ledger, 2, { security: [{ severity: "critical" }] });
    const record = get(ledger, SQL_ID);
    expect(record.severity).toBe("medium");
    expect(record.severity_reported).toBe("medium");
  });

  it("takes needs_decision from the report", () => {
    const ledger = ingest(createLedger(BOLT), 1, {
      functional: [{ needs_decision: true }],
    });
    expect(get(ledger, SQL_ID).needs_decision).toBe(true);
  });

  it("marks findings that predate the change as advisory", () => {
    const ledger = ingest(createLedger(BOLT), 1, {
      security: [{ origin: "predates_change" }],
    });
    expect(get(ledger, SQL_ID).advisory).toBe(true);
  });

  it("records a new low finding of round 2 as advisory (convergence) but not in round 1", () => {
    const low = { severity: "low" as const, location: { snippet: "low()" } };
    let ledger = ingest(createLedger(BOLT), 1, { security: [low] });
    const lowId = findingId(fingerprintOf(makeFinding(low)));
    expect(get(ledger, lowId).advisory).toBe(false);
    const late = { severity: "info" as const, location: { snippet: "late()" } };
    const medium = {
      severity: "medium" as const,
      location: { snippet: "medium()" },
    };
    ledger = ingest(ledger, 2, { security: [late, medium] });
    expect(
      get(ledger, findingId(fingerprintOf(makeFinding(late)))).advisory,
    ).toBe(true);
    expect(
      get(ledger, findingId(fingerprintOf(makeFinding(medium)))).advisory,
    ).toBe(false);
  });

  it("suppresses findings that match a hard exclusion rule", () => {
    const dos = makeFinding({
      category: "dos-volume",
      location: { snippet: "loop()" },
    });
    const report = makeReport("security", [dos, makeFinding()], 1);
    const { ledger } = applyReports(createLedger(BOLT), {
      round: 1,
      reports: [report],
      exclusions: [
        { id: "dos-volume", role: "security", category: "^(dos|rate-limit)" },
      ],
      now: NOW,
    });
    expect(ledger.findings.map((f) => f.id)).toEqual([SQL_ID]);
    expect(ledger.suppressed).toEqual([
      {
        fingerprint: fingerprintOf(dos),
        round: 1,
        reason: "excluded:dos-volume",
      },
    ]);
  });

  it("applies an exclusion only when every given condition matches", () => {
    const dos = makeFinding({ category: "dos-volume" });
    const { ledger } = applyReports(createLedger(BOLT), {
      round: 1,
      reports: [makeReport("functional", [dos], 1)],
      exclusions: [{ id: "dos-volume", role: "security", category: "^dos" }],
      now: NOW,
    });
    expect(ledger.findings).toHaveLength(1);
    expect(ledger.suppressed).toEqual([]);
  });

  it("rejects an invalid exclusion pattern", () => {
    expect(() =>
      applyReports(createLedger(BOLT), {
        round: 1,
        reports: [],
        exclusions: [{ id: "bad", category: "(" }],
        now: NOW,
      }),
    ).toThrow(TransitionError);
  });

  it("counts a fix attempt when a load-bearing finding is seen again in the next round", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = confirm(ledger, SQL_ID);
    expect(get(ledger, SQL_ID).load_bearing).toBe(true);
    ledger = ingest(ledger, 2, { security: [{}] });
    expect(get(ledger, SQL_ID).fix_attempts).toBe(1);
    ledger = ingest(ledger, 3, { security: [{}] });
    expect(get(ledger, SQL_ID).fix_attempts).toBe(2);
  });

  it("treats a still-present previous entry as seen in the round", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    const report = makeReport("security", [], 2);
    report.previous = [
      { id: SQL_ID, state: "still-present", evidence: "src/repo/user.ts:42" },
    ];
    ledger = applyReports(ledger, {
      round: 2,
      reports: [report],
      now: NOW,
    }).ledger;
    expect(get(ledger, SQL_ID).last_seen_round).toBe(2);
  });
});

describe("markFixed: OPEN -> FIXED", () => {
  const TEST_ID = "src/repo/user.test.ts::rejects injection";

  function withLinkedTest(): Ledger {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = confirm(ledger, SQL_ID);
    return linkTests(ledger, { finding: SQL_ID, tests: [TEST_ID], now: NOW });
  }

  it("sets FIXED with resolution.by gate when repro tests pass and the finding is absent in the next round", () => {
    let ledger = withLinkedTest();
    ledger = ingest(ledger, 2, { security: [] });
    const result = markFixed(ledger, {
      passingTests: [TEST_ID, "unrelated"],
      now: NOW,
    });
    expect(result.fixed).toEqual([SQL_ID]);
    const record = get(result.ledger, SQL_ID);
    expect(record.status).toBe("FIXED");
    expect(record.resolution).toEqual({
      kind: "fixed",
      round: 2,
      by: "gate",
      rationale: "",
      follow_up: "",
    });
    expect(record.load_bearing).toBe(false);
    expect(record.history.at(-1)).toMatchObject({ event: "fixed", round: 2 });
  });

  it("does not fix when a linked test is not in the passing set", () => {
    let ledger = withLinkedTest();
    ledger = linkTests(ledger, {
      finding: SQL_ID,
      tests: ["second test"],
      now: NOW,
    });
    ledger = ingest(ledger, 2, { security: [] });
    const result = markFixed(ledger, { passingTests: [TEST_ID], now: NOW });
    expect(result.fixed).toEqual([]);
    expect(get(result.ledger, SQL_ID).status).toBe("OPEN");
  });

  it("does not fix a finding without linked repro tests", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = ingest(ledger, 2, { security: [] });
    expect(
      markFixed(ledger, { passingTests: ["anything"], now: NOW }).fixed,
    ).toEqual([]);
  });

  it("does not fix a finding that is reported again in the round", () => {
    let ledger = withLinkedTest();
    ledger = ingest(ledger, 2, { security: [{}] });
    expect(
      markFixed(ledger, { passingTests: [TEST_ID], now: NOW }).fixed,
    ).toEqual([]);
  });

  it("does not fix a finding when one of its reporter roles failed in the round", () => {
    let ledger = withLinkedTest();
    ledger = ingest(ledger, 2, { functional: [] }, ["security"]);
    expect(
      markFixed(ledger, { passingTests: [TEST_ID], now: NOW }).fixed,
    ).toEqual([]);
  });

  it("does not fix a finding that a reporter marked still-present", () => {
    let ledger = withLinkedTest();
    const report = makeReport("security", [], 2);
    report.previous = [{ id: SQL_ID, state: "still-present", evidence: "x" }];
    ledger = applyReports(ledger, {
      round: 2,
      reports: [report],
      now: NOW,
    }).ledger;
    expect(
      markFixed(ledger, { passingTests: [TEST_ID], now: NOW }).fixed,
    ).toEqual([]);
  });

  it("does not fix in the round where the finding was first reported", () => {
    const ledger = withLinkedTest();
    expect(
      markFixed(ledger, { passingTests: [TEST_ID], now: NOW }).fixed,
    ).toEqual([]);
  });

  it("never touches findings that are already terminal", () => {
    let ledger = withLinkedTest();
    ledger = ingest(ledger, 2, { security: [] });
    const once = markFixed(ledger, { passingTests: [TEST_ID], now: NOW });
    const twice = markFixed(once.ledger, {
      passingTests: [TEST_ID],
      now: "2026-10-06T00:00:00Z",
    });
    expect(twice.fixed).toEqual([]);
    expect(twice.ledger).toEqual(once.ledger);
  });
});

describe("regressions and suppression", () => {
  const TEST_ID = "t::fix";

  function fixedAtRound2(): Ledger {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = confirm(ledger, SQL_ID);
    ledger = linkTests(ledger, { finding: SQL_ID, tests: [TEST_ID], now: NOW });
    ledger = ingest(ledger, 2, { security: [] });
    return markFixed(ledger, { passingTests: [TEST_ID], now: NOW }).ledger;
  }

  it("creates a new OPEN record with regression_of and an -r<round> suffix when a FIXED fingerprint is reported again", () => {
    const ledger = fixedAtRound2();
    const { ledger: next, oscillations } = applyReports(ledger, {
      round: 3,
      reports: [makeReport("security", [SQL], 3)],
      now: NOW,
    });
    const regression = get(next, `${SQL_ID}-r3`);
    expect(regression.status).toBe("OPEN");
    expect(regression.regression_of).toBe(SQL_ID);
    expect(regression.fingerprint).toBe(fingerprintOf(SQL));
    expect(regression.first_round).toBe(3);
    expect(regression.history.map((h) => h.event)).toEqual([
      "ingested",
      "regression",
    ]);
    expect(oscillations).toEqual([`${SQL_ID}-r3`]);
    expect(next.rounds.at(-1)?.oscillation).toEqual([`${SQL_ID}-r3`]);
    expect(get(next, SQL_ID).status).toBe("FIXED");
    expect(next.findings).toHaveLength(2);
  });

  it("chains regressions to the latest record of the fingerprint", () => {
    let ledger = fixedAtRound2();
    ledger = ingest(ledger, 3, { security: [{}] });
    ledger = confirm(ledger, `${SQL_ID}-r3`);
    ledger = linkTests(ledger, {
      finding: `${SQL_ID}-r3`,
      tests: [TEST_ID],
      now: NOW,
    });
    ledger = ingest(ledger, 4, { security: [] });
    ledger = markFixed(ledger, { passingTests: [TEST_ID], now: NOW }).ledger;
    ledger = ingest(ledger, 5, { security: [{}] });
    expect(get(ledger, `${SQL_ID}-r5`).regression_of).toBe(`${SQL_ID}-r3`);
  });

  it("adds a REFUTED fingerprint reported again to suppressed with reason refuted-earlier", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    const items = triagePlan(ledger);
    const verdicts = items.map((item) => ({
      ref: item.output,
      verdict: makeVerdict({
        finding: SQL_ID,
        lens: item.lens,
        verdict: "refute",
        grounds: "sanitizer-present",
      }),
    }));
    ledger = tally(ledger, items, verdicts, { now: NOW }).ledger;
    expect(get(ledger, SQL_ID).status).toBe("REFUTED");
    ledger = ingest(ledger, 2, { security: [{}] });
    expect(ledger.findings).toHaveLength(1);
    expect(get(ledger, SQL_ID).status).toBe("REFUTED");
    expect(ledger.suppressed).toEqual([
      { fingerprint: fingerprintOf(SQL), round: 2, reason: "refuted-earlier" },
    ]);
    expect(get(ledger, SQL_ID).history.at(-1)).toMatchObject({
      event: "suppressed",
      round: 2,
    });
  });

  it("leaves an ACCEPTED finding reported again unchanged", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = accept(ledger, {
      finding: SQL_ID,
      kind: "accepted",
      rationale: "risk accepted",
      approvedBy: "owner",
      now: NOW,
    });
    const before = structuredClone(ledger);
    const next = ingest(ledger, 2, { security: [{}] });
    expect(next.findings).toEqual(before.findings);
    expect(next.suppressed).toEqual([]);
  });

  it("triages a changed snippet as a new finding", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = ingest(ledger, 2, {
      security: [{ location: { snippet: "db.query(sanitize(email))" } }],
    });
    expect(ledger.findings).toHaveLength(2);
  });
});

describe("accept: OPEN -> ACCEPTED", () => {
  const base = () => ingest(createLedger(BOLT), 1, { security: [{}] });
  const request = {
    finding: SQL_ID,
    rationale: "legacy path, removal scheduled",
    approvedBy: "owner",
    now: NOW,
  };

  it("accepts with kind accepted and fills the resolution", () => {
    const ledger = accept(base(), { ...request, kind: "accepted" });
    const record = get(ledger, SQL_ID);
    expect(record.status).toBe("ACCEPTED");
    expect(record.resolution).toEqual({
      kind: "accepted",
      round: 1,
      by: "owner",
      rationale: "legacy path, removal scheduled",
      follow_up: "",
    });
    expect(record.load_bearing).toBe(false);
    expect(record.history.at(-1)).toMatchObject({ event: "accepted" });
  });

  it("defers with kind deferred and keeps the follow-up", () => {
    const ledger = accept(base(), {
      ...request,
      kind: "deferred",
      followUp: "ticket-12",
    });
    expect(get(ledger, SQL_ID).resolution).toMatchObject({
      kind: "deferred",
      follow_up: "ticket-12",
    });
  });

  it("rejects an acceptance without rationale or approver", () => {
    expect(() =>
      accept(base(), { ...request, kind: "accepted", rationale: "   " }),
    ).toThrow(TransitionError);
    expect(() =>
      accept(base(), { ...request, kind: "accepted", approvedBy: "" }),
    ).toThrow(TransitionError);
  });

  it("rejects an unknown finding", () => {
    expect(() =>
      accept(base(), {
        ...request,
        finding: "f-ffffffffffff",
        kind: "accepted",
      }),
    ).toThrow(/f-ffffffffffff/);
  });

  it("rejects accepting a critical finding without force_critical and allows it with the flag", () => {
    const critical = ingest(createLedger(BOLT), 1, {
      security: [{ severity: "critical" }],
    });
    expect(() => accept(critical, { ...request, kind: "accepted" })).toThrow(
      /force/,
    );
    const forced = accept(critical, {
      ...request,
      kind: "accepted",
      forceCritical: true,
    });
    expect(get(forced, SQL_ID).status).toBe("ACCEPTED");
  });

  it("rejects a transition out of every terminal status", () => {
    const accepted = accept(base(), { ...request, kind: "accepted" });
    expect(() => accept(accepted, { ...request, kind: "deferred" })).toThrow(
      TransitionError,
    );
    expect(() =>
      markNotReproduced(accepted, { findings: [SQL_ID], now: NOW }),
    ).toThrow(TransitionError);
    expect(() =>
      linkTests(accepted, { finding: SQL_ID, tests: ["t"], now: NOW }),
    ).toThrow(TransitionError);
  });
});

describe("evaluateLoadBearing", () => {
  function recordWith(
    overrides: Partial<LedgerFinding> & { body?: FindingOverrides },
  ): LedgerFinding {
    const ledger = ingest(createLedger(BOLT), 1, {
      security: [overrides.body ?? {}],
    });
    const record = ledger.findings[0];
    if (record === undefined) {
      throw new Error("no record");
    }
    const rest = { ...overrides };
    delete rest.body;
    return {
      ...record,
      verification: { status: "confirmed", votes: [] },
      ...rest,
    };
  }

  it("is true for a confirmed high finding with confidence 0.7", () => {
    expect(
      evaluateLoadBearing(recordWith({ confidence: 0.7, severity: "high" })),
    ).toBe(true);
  });

  it("is true for a confirmed critical finding", () => {
    expect(
      evaluateLoadBearing(
        recordWith({ confidence: 0.9, severity: "critical" }),
      ),
    ).toBe(true);
  });

  it("is false below the confidence threshold", () => {
    expect(
      evaluateLoadBearing(recordWith({ confidence: 0.69, severity: "high" })),
    ).toBe(false);
  });

  it("is false for a confirmed medium finding without other grounds", () => {
    expect(
      evaluateLoadBearing(recordWith({ confidence: 0.95, severity: "medium" })),
    ).toBe(false);
  });

  it("is true for a confirmed ac-not-met finding of any severity", () => {
    expect(
      evaluateLoadBearing(
        recordWith({
          severity: "low",
          confidence: 0.4,
          body: { category: "ac-not-met" },
        }),
      ),
    ).toBe(true);
  });

  it("is true for a confirmed standards violation that quotes a rule, false without a rule", () => {
    const quoted = recordWith({
      severity: "medium",
      body: {
        category: "standards-violation",
        rule: "standards/coding-standards.md#error-handling",
      },
    });
    expect(evaluateLoadBearing(quoted)).toBe(true);
    const unquoted = recordWith({
      severity: "medium",
      body: { category: "standards-violation", rule: null },
    });
    expect(evaluateLoadBearing(unquoted)).toBe(false);
  });

  it("is true for a confirmed finding with a linked repro test", () => {
    expect(
      evaluateLoadBearing(
        recordWith({ severity: "medium", repro_tests: ["t::x"] }),
      ),
    ).toBe(true);
  });

  it("is false when not confirmed", () => {
    for (const status of [
      "unverified",
      "refuted",
      "predates",
      "not-reproduced",
    ] as const) {
      const record = recordWith({ confidence: 0.9, severity: "critical" });
      expect(
        evaluateLoadBearing({ ...record, verification: { status, votes: [] } }),
        status,
      ).toBe(false);
    }
  });

  it("is false for findings that predate the change", () => {
    const viaOrigin = recordWith({
      confidence: 0.9,
      body: { origin: "predates_change" },
    });
    expect(evaluateLoadBearing({ ...viaOrigin, advisory: false })).toBe(false);
    expect(
      evaluateLoadBearing(recordWith({ confidence: 0.9, advisory: true })),
    ).toBe(false);
  });

  it("is false when the status is not OPEN", () => {
    for (const status of TERMINAL_STATUSES) {
      expect(
        evaluateLoadBearing(recordWith({ confidence: 0.9, status })),
        status,
      ).toBe(false);
    }
  });

  it("loadBearingSet returns the OPEN load-bearing records sorted by id", () => {
    let ledger = ingest(createLedger(BOLT), 1, {
      security: [
        { location: { snippet: "a()" } },
        { location: { snippet: "b()" } },
        { severity: "low", location: { snippet: "c()" } },
      ],
    });
    for (const finding of [...ledger.findings]) {
      if (finding.severity !== "low") {
        ledger = confirm(ledger, finding.id);
      }
    }
    const ids = loadBearingSet(ledger).map((f) => f.id);
    expect(ids).toHaveLength(2);
    expect(ids).toEqual([...ids].sort());
  });
});

describe("not-reproduced and linked tests", () => {
  it("marks not-reproduced: not load-bearing, advisory, still OPEN", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = confirm(ledger, SQL_ID);
    ledger = linkTests(ledger, { finding: SQL_ID, tests: ["t::x"], now: NOW });
    expect(get(ledger, SQL_ID).load_bearing).toBe(true);
    ledger = markNotReproduced(ledger, { findings: [SQL_ID], now: NOW });
    const record = get(ledger, SQL_ID);
    expect(record.status).toBe("OPEN");
    expect(record.verification.status).toBe("not-reproduced");
    expect(record.load_bearing).toBe(false);
    expect(record.advisory).toBe(true);
  });

  it("links tests once, in sorted order, with a linked-test history entry", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = linkTests(ledger, {
      finding: SQL_ID,
      tests: ["b", "a"],
      now: NOW,
    });
    ledger = linkTests(ledger, {
      finding: SQL_ID,
      tests: ["a", "c"],
      now: NOW,
    });
    expect(get(ledger, SQL_ID).repro_tests).toEqual(["a", "b", "c"]);
    expect(
      get(ledger, SQL_ID).history.filter((h) => h.event === "linked-test"),
    ).toHaveLength(2);
  });
});

describe("recordDecision", () => {
  it("stores decision, reasons and the open load-bearing count on the round", () => {
    let ledger = ingest(createLedger(BOLT), 1, { security: [{}] });
    ledger = confirm(ledger, SQL_ID);
    ledger = recordDecision(ledger, {
      round: 1,
      decision: "fix",
      reasons: ["open-load-bearing"],
    });
    expect(ledger.rounds[0]).toMatchObject({
      round: 1,
      decision: "fix",
      reasons: ["open-load-bearing"],
      load_bearing_open: 1,
    });
  });

  it("rejects an unknown round", () => {
    expect(() =>
      recordDecision(createLedger(BOLT), {
        round: 4,
        decision: "done",
        reasons: ["clean"],
      }),
    ).toThrow(TransitionError);
  });
});

describe("property: forward-only state machine", () => {
  type Operation =
    | { kind: "report"; snippets: number[]; severity: number; roles: number }
    | { kind: "confirm"; pick: number }
    | { kind: "refute"; pick: number }
    | { kind: "link"; pick: number }
    | { kind: "fix"; absentAll: boolean }
    | { kind: "accept"; pick: number };

  const operation: fc.Arbitrary<Operation> = fc.oneof(
    fc.record({
      kind: fc.constant("report" as const),
      snippets: fc.uniqueArray(fc.integer({ min: 0, max: 4 }), {
        maxLength: 4,
      }),
      severity: fc.integer({ min: 0, max: 4 }),
      roles: fc.integer({ min: 0, max: 2 }),
    }),
    fc.record({ kind: fc.constant("confirm" as const), pick: fc.nat(10) }),
    fc.record({ kind: fc.constant("refute" as const), pick: fc.nat(10) }),
    fc.record({ kind: fc.constant("link" as const), pick: fc.nat(10) }),
    fc.record({ kind: fc.constant("fix" as const), absentAll: fc.boolean() }),
    fc.record({ kind: fc.constant("accept" as const), pick: fc.nat(10) }),
  );

  const SEVERITY_ORDER = ["critical", "high", "medium", "low", "info"] as const;
  const ROLE_ORDER = ["security", "functional", "edge-case"] as const;

  function step(ledger: Ledger, op: Operation): Ledger {
    const open = ledger.findings.filter((f) => f.status === "OPEN");
    const target =
      open.length === 0 ? undefined : open[op_pick(op) % open.length];
    switch (op.kind) {
      case "report": {
        const round = lastRound(ledger) + 1;
        const role = ROLE_ORDER[op.roles] ?? "security";
        const severity = SEVERITY_ORDER[op.severity] ?? "high";
        const findings = op.snippets.map((n) =>
          makeFinding({
            severity,
            location: { snippet: `call${String(n)}()` },
          }),
        );
        return applyReports(ledger, {
          round,
          reports: [makeReport(role, findings, round)],
          now: NOW,
        }).ledger;
      }
      case "confirm":
      case "refute": {
        if (target === undefined) {
          return ledger;
        }
        const items = triagePlan(ledger).filter((p) => p.finding === target.id);
        if (items.length === 0) {
          return ledger;
        }
        const verdicts = items.map((item) => ({
          ref: item.output,
          verdict: makeVerdict({
            finding: target.id,
            lens: item.lens,
            round: lastRound(ledger),
            verdict: op.kind === "confirm" ? "confirm" : "refute",
          }),
        }));
        return tally(ledger, items, verdicts, { now: NOW }).ledger;
      }
      case "link":
        return target === undefined
          ? ledger
          : linkTests(ledger, {
              finding: target.id,
              tests: [`t::${target.id}`],
              now: NOW,
            });
      case "fix": {
        const passing = ledger.findings.flatMap((f) => f.repro_tests);
        return markFixed(ledger, {
          passingTests: op.absentAll ? passing : [],
          now: NOW,
        }).ledger;
      }
      case "accept":
        return target === undefined
          ? ledger
          : accept(ledger, {
              finding: target.id,
              kind: "accepted",
              rationale: "r",
              approvedBy: "h",
              forceCritical: true,
              now: NOW,
            });
    }
  }

  function op_pick(op: Operation): number {
    return "pick" in op ? op.pick : 0;
  }

  it("never leaves a terminal status, never drops a record and never raises severity", () => {
    fc.assert(
      fc.property(fc.array(operation, { maxLength: 25 }), (operations) => {
        let ledger = createLedger(BOLT);
        for (const op of operations) {
          const before = ledger;
          ledger = step(ledger, op);
          for (const previous of before.findings) {
            const current = get(ledger, previous.id);
            if (
              (TERMINAL_STATUSES as readonly string[]).includes(previous.status)
            ) {
              expect(current.status).toBe(previous.status);
              expect(current.resolution).toEqual(previous.resolution);
            }
            expect(current.severity_reported).toBe(previous.severity_reported);
            expect(severityRank(current.severity)).toBeGreaterThanOrEqual(
              severityRank(previous.severity),
            );
            expect(current.history.length).toBeGreaterThanOrEqual(
              previous.history.length,
            );
          }
          expect(ledger.findings.length).toBeGreaterThanOrEqual(
            before.findings.length,
          );
          const ids = ledger.findings.map((f) => f.id);
          expect(new Set(ids).size).toBe(ids.length);
          for (const finding of ledger.findings) {
            if (finding.status !== "OPEN") {
              expect(finding.load_bearing).toBe(false);
            }
          }
        }
      }),
      { numRuns: 150 },
    );
  });
});
