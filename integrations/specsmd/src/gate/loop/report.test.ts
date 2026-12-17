// EN: Tests of the report aggregate (design 4.9 step 2, golden-tested per design 9.3).
// RU: Тесты сводки report (дизайн 4.9, шаг 2; golden-тесты по разделу 9.3 дизайна).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PACKAGE_ROOT } from "../../shared/test-helpers.js";
import { applyReports, createLedger } from "../ledger/ledger.js";
import { makeFinding, makeReport } from "../ledger/test-helpers.js";
import type { Ledger } from "../ledger/types.js";
import type { GateReport, TestLock } from "../tests/types.js";
import { addConflict, emptyConflicts, resolveConflict } from "./conflicts.js";
import { buildReportDocument } from "./report.js";
import { acFinding, makeState, NOW } from "./test-helpers.js";

const GOLDEN = join(
  PACKAGE_ROOT,
  "testdata",
  "verification-gates-loop-control",
  "report.golden.json",
);

function ledger(): Ledger {
  const security = makeFinding({ category: "sql-injection" });
  const functional = acFinding({
    category: "unhandled-null",
    rule: null,
    title: "Null heading",
    location: {
      file: "src/x.ts",
      line_start: 2,
      line_end: 2,
      symbol: "y",
      snippet: "export const y = 2;",
    },
  });
  let result = applyReports(createLedger("demo-bolt"), {
    round: 1,
    reports: [
      makeReport("security", [security], 1),
      makeReport("functional", [functional], 1),
    ],
    now: NOW,
  }).ledger;
  result = structuredClone(result);
  const [first, second] = result.findings;
  if (first === undefined || second === undefined) throw new Error("findings");
  first.status = "FIXED";
  first.resolution = {
    kind: "fixed",
    round: 2,
    by: "gate",
    rationale: "",
    follow_up: "",
  };
  second.verification.status = "confirmed";
  result.rounds = [
    {
      round: 1,
      roles: { security: "ok", functional: "ok", "edge-case": "ok" },
      decision: "fix",
      reasons: ["open-load-bearing"],
      load_bearing_open: 1,
    },
    {
      round: 2,
      roles: { security: "ok", functional: "ok", "edge-case": "ok" },
      decision: "done",
      reasons: ["clean"],
      load_bearing_open: 0,
    },
  ];
  return result;
}

const lock: TestLock = {
  schema: "aidlc-test-lock/v1",
  bolt: "demo-bolt",
  epoch: 2,
  created: NOW,
  test_globs: ["**/*.test.ts"],
  files: {
    "src/x.test.ts": {
      sha256: "e".repeat(64),
      tests: ["a", "b"],
      assertions: 3,
      skip_markers: 0,
    },
  },
  amendments: [
    {
      epoch: 2,
      kind: "extension",
      findings: ["f-3b9c0d1e2a4f"],
      files: ["src/x.test.ts"],
    },
  ],
};

function gate(over: Partial<GateReport>): GateReport {
  return {
    schema: "aidlc-gate-report/v1",
    gate: "green",
    bolt: "demo-bolt",
    round: 0,
    attempt: 1,
    created: NOW,
    ok: true,
    exit_code: 0,
    profile: "ts",
    steps: [],
    reviewed_tree: "c".repeat(40),
    ...over,
  };
}

function input() {
  const conflicts = (() => {
    const opened = addConflict(emptyConflicts("demo-bolt"), {
      test: "src/x.test.ts::a",
      ref: "s#AC-1",
      reason: "r",
      now: NOW,
    });
    return resolveConflict(opened.file, {
      id: opened.record.id,
      as: "implementation-wrong",
      approvedBy: "hana",
      now: NOW,
    }).file;
  })();
  return {
    state: makeState({
      phase: "reporting",
      round: 2,
      checkpoints: {
        plan: { approved_by: "hana", at: NOW },
        tests: { approved_by: "hana", at: NOW },
        report: { approved_by: "hana", at: NOW },
      },
      extra_rounds_used: 0,
      lock_epoch: 2,
    }),
    ledger: ledger(),
    conflicts,
    lock,
    gates: [
      gate({ gate: "red", round: 0, ok: true, reviewed_tree: null }),
      gate({ gate: "green", round: 0 }),
      gate({
        gate: "green",
        round: 1,
        attempt: 2,
        ok: false,
        exit_code: 3,
        failing_tests: ["src/x.test.ts::a"],
        reviewed_tree: null,
      }),
      gate({
        gate: "green",
        round: 1,
        attempt: 3,
        advisory_findings: [
          {
            role: "gate",
            category: "surviving-mutant",
            file: "src/x.ts",
            line: 1,
            mutator: "ArithmeticOperator",
          },
        ],
      }),
    ],
    manual: [{ ref: "s#EC-1", reason: "needs a 2 GB file" }],
  };
}

describe("buildReportDocument", () => {
  it("matches the golden file (UPDATE_GOLDEN=1 rewrites it)", () => {
    const text = `${JSON.stringify(buildReportDocument(input()), null, 2)}\n`;
    if (process.env["UPDATE_GOLDEN"] === "1") {
      writeFileSync(GOLDEN, text);
    }
    expect(existsSync(GOLDEN)).toBe(true);
    expect(text).toBe(readFileSync(GOLDEN, "utf8"));
  });

  it("is deterministic for identical input", () => {
    expect(JSON.stringify(buildReportDocument(input()))).toBe(
      JSON.stringify(buildReportDocument(input())),
    );
  });

  it("counts findings by status and severity and lists residual risks", () => {
    const doc = buildReportDocument(input());
    expect(doc.findings.total).toBe(2);
    expect(doc.findings.by_status).toMatchObject({
      OPEN: 1,
      FIXED: 1,
      REFUTED: 0,
      ACCEPTED: 0,
    });
    expect(doc.rounds.map((r) => r.round)).toEqual([1, 2]);
    expect(doc.residual_risks.map((r) => r.status)).toEqual(["OPEN"]);
    expect(doc.gate_advisory).toEqual([
      {
        category: "surviving-mutant",
        file: "src/x.ts",
        line: 1,
        mutator: "ArithmeticOperator",
        round: 1,
      },
    ]);
  });

  it("works for a bolt with no rounds, no lock and no gates", () => {
    const doc = buildReportDocument({
      state: makeState(),
      ledger: createLedger("demo-bolt"),
      conflicts: emptyConflicts("demo-bolt"),
      lock: null,
      gates: [],
      manual: [],
    });
    expect(doc).toMatchObject({
      phase: "planning",
      rounds: [],
      gates: [],
      lock: null,
    });
    expect(doc.findings.total).toBe(0);
  });
});
