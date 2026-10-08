import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { InvalidInputError, TransitionError } from "./errors.js";
import { findingId, fingerprintOf } from "./fingerprint.js";
import { accept, createLedger } from "./ledger.js";
import {
  readVerdicts,
  tally,
  triagePlan,
  type TriageItem,
  type VerdictFile,
} from "./triage.js";
import {
  getFinding,
  ingestRound,
  makeFinding,
  makeVerdict,
  NOW,
  type FindingOverrides,
} from "./test-helpers.js";
import type { Ledger, Lens, Verdict } from "./types.js";

// EN: Acceptance criteria and edge cases of story triage-vote-tally.
// RU: Критерии приемки и граничные случаи истории triage-vote-tally.

const BOLT = "demo-bolt";

function idOf(overrides: FindingOverrides = {}): string {
  return findingId(fingerprintOf(makeFinding(overrides)));
}

function ledgerWith(
  security: FindingOverrides[],
  others: {
    functional?: FindingOverrides[];
    "edge-case"?: FindingOverrides[];
  } = {},
): Ledger {
  return ingestRound(createLedger(BOLT), 1, { security, ...others });
}

function file(item: TriageItem, overrides: Partial<Verdict> = {}): VerdictFile {
  return {
    ref: item.output,
    verdict: makeVerdict({
      finding: item.finding,
      lens: item.lens,
      ...overrides,
    }),
  };
}

describe("triagePlan", () => {
  it("lists OPEN introduced unverified findings of severity >= medium and uses the independent lens by default", () => {
    const ledger = ledgerWith([], {
      functional: [
        { severity: "medium", rule: null, location: { snippet: "m()" } },
        { severity: "high", rule: null, location: { snippet: "h()" } },
      ],
    });
    const plan = triagePlan(ledger);
    expect(plan.map((p) => p.lens)).toEqual(["independent", "independent"]);
    expect(plan.map((p) => p.finding).sort()).toEqual(
      [
        idOf({ severity: "medium", rule: null, location: { snippet: "m()" } }),
        idOf({ severity: "high", rule: null, location: { snippet: "h()" } }),
      ].sort(),
    );
  });

  it("uses reachability, impact and defenses lenses for security high and critical findings", () => {
    for (const severity of ["high", "critical"] as const) {
      const plan = triagePlan(ledgerWith([{ severity }]));
      expect(plan.map((p) => p.lens)).toEqual([
        "reachability",
        "impact",
        "defenses",
      ]);
      expect(new Set(plan.map((p) => p.finding)).size).toBe(1);
    }
  });

  it("uses one independent verdict for a security finding of medium severity", () => {
    expect(
      triagePlan(ledgerWith([{ severity: "medium" }])).map((p) => p.lens),
    ).toEqual(["independent"]);
  });

  it("uses one independent verdict for a non-security high finding", () => {
    const plan = triagePlan(
      ledgerWith([], { "edge-case": [{ severity: "high", rule: null }] }),
    );
    expect(plan.map((p) => p.lens)).toEqual(["independent"]);
  });

  it("treats a finding reported by security and another role as a security finding", () => {
    const ledger = ledgerWith([{ severity: "high" }], {
      functional: [{ severity: "high" }],
    });
    expect(triagePlan(ledger)).toHaveLength(3);
  });

  it("honors a configured single vote for security findings", () => {
    const plan = triagePlan(ledgerWith([{ severity: "high" }]), {
      securityHighVotes: 1,
    });
    expect(plan.map((p) => p.lens)).toEqual(["independent"]);
  });

  it("skips low findings without a repro and includes low findings with a repro", () => {
    const withRepro = {
      severity: "low" as const,
      rule: null,
      location: { snippet: "r()" },
      repro: { kind: "test" as const, language: "ts", sketch: "x" },
    };
    const without = {
      severity: "low" as const,
      rule: null,
      location: { snippet: "n()" },
    };
    const plan = triagePlan(
      ledgerWith([], { functional: [withRepro, without] }),
    );
    expect(plan.map((p) => p.finding)).toEqual([idOf(withRepro)]);
  });

  it("skips findings that predate the change, advisory findings and decided findings", () => {
    const predates = {
      origin: "predates_change" as const,
      location: { snippet: "p()" },
    };
    const ledger = ledgerWith([predates, { location: { snippet: "ok()" } }]);
    const accepted = accept(ledger, {
      finding: idOf({ location: { snippet: "ok()" } }),
      kind: "accepted",
      rationale: "r",
      approvedBy: "h",
      now: NOW,
    });
    expect(triagePlan(accepted)).toEqual([]);
  });

  it("does not plan a new low finding of round 2 (convergence)", () => {
    let ledger = ledgerWith([
      { severity: "high", location: { snippet: "a()" } },
    ]);
    ledger = ingestRound(ledger, 2, {
      security: [
        { severity: "high", location: { snippet: "a()" } },
        {
          severity: "low",
          location: { snippet: "late()" },
          repro: { kind: "test", language: "ts", sketch: "x" },
        },
      ],
    });
    const planned = new Set(triagePlan(ledger).map((p) => p.finding));
    expect(planned.has(idOf({ location: { snippet: "late()" } }))).toBe(false);
    expect(planned.has(idOf({ location: { snippet: "a()" } }))).toBe(true);
  });

  it("does not plan an already confirmed finding but plans a still unverified one again", () => {
    const ledger = ledgerWith([{ severity: "medium" }]);
    const items = triagePlan(ledger);
    const confirmed = tally(
      ledger,
      items,
      items.map((i) => file(i)),
      { now: NOW },
    ).ledger;
    expect(triagePlan(confirmed)).toEqual([]);
    const unverified = tally(
      ledger,
      items,
      items.map((i) => file(i, { verdict: "unverified" })),
      { now: NOW },
    ).ledger;
    expect(triagePlan(unverified)).toHaveLength(1);
  });

  it("names the verdict file under the current round and sorts items by finding and then by lens in design order", () => {
    let ledger = ledgerWith([
      { severity: "high", location: { snippet: "a()" } },
    ]);
    ledger = ingestRound(ledger, 2, {
      security: [{ severity: "high", location: { snippet: "a()" } }],
    });
    const plan = triagePlan(ledger);
    const id = idOf({ location: { snippet: "a()" } });
    expect(plan.map((p) => p.output)).toEqual([
      `round-2/triage/${id}.reachability.json`,
      `round-2/triage/${id}.impact.json`,
      `round-2/triage/${id}.defenses.json`,
    ]);
  });

  it("returns nothing for an empty ledger", () => {
    expect(triagePlan(createLedger(BOLT))).toEqual([]);
  });
});

describe("tally", () => {
  function panel(): { ledger: Ledger; items: TriageItem[]; id: string } {
    const ledger = ledgerWith([{ severity: "high" }]);
    return {
      ledger,
      items: triagePlan(ledger),
      id: idOf({ severity: "high" }),
    };
  }
  const byLens = (items: TriageItem[], lens: Lens): TriageItem => {
    const found = items.find((i) => i.lens === lens);
    if (found === undefined) {
      throw new Error(`no ${lens} item`);
    }
    return found;
  };

  it("confirms with two of three confirm verdicts and records the votes", () => {
    const { ledger, items, id } = panel();
    const verdicts = [
      file(byLens(items, "reachability")),
      file(byLens(items, "impact")),
      file(byLens(items, "defenses"), { verdict: "refute" }),
    ];
    const result = tally(ledger, items, verdicts, { now: NOW });
    expect(result.results).toEqual([{ finding: id, outcome: "confirmed" }]);
    const record = getFinding(result.ledger, id);
    expect(record.status).toBe("OPEN");
    expect(record.verification.status).toBe("confirmed");
    expect(record.verification.votes).toEqual([
      {
        lens: "reachability",
        verdict: "confirm",
        ref: byLens(items, "reachability").output,
      },
      {
        lens: "impact",
        verdict: "confirm",
        ref: byLens(items, "impact").output,
      },
      {
        lens: "defenses",
        verdict: "refute",
        ref: byLens(items, "defenses").output,
      },
    ]);
    expect(record.load_bearing).toBe(true);
    expect(record.history.at(-1)).toMatchObject({ event: "voted" });
  });

  it("refutes with two refute verdicts that cite evidence and sets the terminal resolution", () => {
    const { ledger, items, id } = panel();
    const verdicts = [
      file(byLens(items, "reachability"), {
        verdict: "refute",
        grounds: "unreachable",
      }),
      file(byLens(items, "impact"), {
        verdict: "refute",
        grounds: "sanitizer-present",
      }),
      file(byLens(items, "defenses")),
    ];
    const result = tally(ledger, items, verdicts, { now: NOW });
    const record = getFinding(result.ledger, id);
    expect(record.status).toBe("REFUTED");
    expect(record.verification.status).toBe("refuted");
    expect(
      record.verification.votes.filter((v) => v.verdict === "refute"),
    ).toHaveLength(2);
    expect(record.resolution).toMatchObject({
      kind: "refuted",
      by: "gate",
      round: 1,
    });
    expect(record.history.map((h) => h.event).slice(-2)).toEqual([
      "voted",
      "refuted",
    ]);
    expect(record.load_bearing).toBe(false);
  });

  it("counts a refute verdict without evidence as unverified", () => {
    const { ledger, items, id } = panel();
    const verdicts = [
      file(byLens(items, "reachability"), { verdict: "refute", evidence: [] }),
      file(byLens(items, "impact"), { verdict: "refute", evidence: [] }),
      file(byLens(items, "defenses")),
    ];
    const result = tally(ledger, items, verdicts, { now: NOW });
    const record = getFinding(result.ledger, id);
    expect(record.status).toBe("OPEN");
    expect(record.verification.status).toBe("unverified");
    expect(
      record.verification.votes.filter((v) => v.verdict === "unverified"),
    ).toHaveLength(2);
  });

  it("keeps a tied panel unverified and flags needs_decision for a critical finding only", () => {
    const high = ledgerWith([{ severity: "high" }]);
    const highItems = triagePlan(high);
    const tie = (items: TriageItem[]): VerdictFile[] => [
      file(byLens(items, "reachability")),
      file(byLens(items, "impact"), { verdict: "refute" }),
      file(byLens(items, "defenses"), { verdict: "unverified" }),
    ];
    const highResult = tally(high, highItems, tie(highItems), { now: NOW });
    expect(highResult.results[0]?.outcome).toBe("unverified");
    expect(getFinding(highResult.ledger, idOf()).needs_decision).toBe(false);
    expect(getFinding(highResult.ledger, idOf()).load_bearing).toBe(false);

    const critical = ledgerWith([{ severity: "critical" }]);
    const criticalItems = triagePlan(critical);
    const criticalResult = tally(critical, criticalItems, tie(criticalItems), {
      now: NOW,
    });
    const record = getFinding(
      criticalResult.ledger,
      idOf({ severity: "critical" }),
    );
    expect(record.verification.status).toBe("unverified");
    expect(record.needs_decision).toBe(true);
    expect(record.load_bearing).toBe(false);
  });

  it("marks a single predates verdict as predates and advisory", () => {
    const ledger = ledgerWith([{ severity: "medium" }]);
    const items = triagePlan(ledger);
    const result = tally(
      ledger,
      items,
      [file(items[0] as TriageItem, { verdict: "predates" })],
      { now: NOW },
    );
    const record = getFinding(result.ledger, idOf({ severity: "medium" }));
    expect(record.verification.status).toBe("predates");
    expect(record.advisory).toBe(true);
    expect(record.load_bearing).toBe(false);
    expect(record.status).toBe("OPEN");
  });

  it.each([
    ["none", "high", "high"],
    ["lower-one", "high", "medium"],
    ["lower-two", "high", "low"],
    ["lower-two", "low", "info"],
    ["lower-one", "info", "info"],
  ] as const)(
    "applies severity_adjustment %s: %s -> %s and keeps severity_reported",
    (adjustment, from, to) => {
      const ledger = ledgerWith([], {
        functional: [
          {
            severity: from,
            rule: null,
            repro: { kind: "test", language: "ts", sketch: "x" },
          },
        ],
      });
      const items = triagePlan(ledger);
      const result = tally(
        ledger,
        items,
        [file(items[0] as TriageItem, { severity_adjustment: adjustment })],
        {
          now: NOW,
        },
      );
      const record = result.ledger.findings[0];
      expect(record?.severity).toBe(to);
      expect(record?.severity_reported).toBe(from);
    },
  );

  it("never increases severity", () => {
    const ledger = ledgerWith([{ severity: "medium" }]);
    const items = triagePlan(ledger);
    for (const adjustment of ["none", "lower-one", "lower-two"] as const) {
      const record = tally(
        ledger,
        items,
        [file(items[0] as TriageItem, { severity_adjustment: adjustment })],
        {
          now: NOW,
        },
      ).ledger.findings[0];
      expect(["medium", "low", "info"]).toContain(record?.severity);
    }
  });

  it("applies the smallest lowering among confirming verdicts of a panel", () => {
    const { ledger, items, id } = panel();
    const verdicts = [
      file(byLens(items, "reachability"), { severity_adjustment: "lower-two" }),
      file(byLens(items, "impact"), { severity_adjustment: "lower-one" }),
      file(byLens(items, "defenses"), { severity_adjustment: "lower-two" }),
    ];
    expect(
      getFinding(tally(ledger, items, verdicts, { now: NOW }).ledger, id)
        .severity,
    ).toBe("medium");
  });

  it("reports INVALID-INPUT naming the missing verdict file", () => {
    const { ledger, items } = panel();
    const verdicts = [
      file(byLens(items, "reachability")),
      file(byLens(items, "impact")),
    ];
    try {
      tally(ledger, items, verdicts, { now: NOW });
      throw new Error("expected tally to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidInputError);
      const invalid = error as InvalidInputError;
      expect(invalid.exitCode).toBe(7);
      expect(invalid.refs).toEqual([byLens(items, "defenses").output]);
      expect(invalid.message).toContain(byLens(items, "defenses").output);
    }
  });

  it("lets the latest verdict per (finding, lens) win and keeps the superseded one in history", () => {
    const ledger = ledgerWith([{ severity: "medium" }]);
    const items = triagePlan(ledger);
    const item = items[0] as TriageItem;
    const verdicts = [
      file(item, { verdict: "refute", grounds: "unreachable" }),
      file(item, { verdict: "confirm" }),
    ];
    const result = tally(ledger, items, verdicts, { now: NOW });
    const record = getFinding(result.ledger, idOf({ severity: "medium" }));
    expect(record.verification.status).toBe("confirmed");
    expect(record.verification.votes).toHaveLength(1);
    const superseded = record.history.filter((h) =>
      h.detail?.includes("superseded"),
    );
    expect(superseded).toHaveLength(1);
    expect(superseded[0]?.detail).toContain("refute");
  });

  it("ignores verdicts for pairs that were not planned", () => {
    const ledger = ledgerWith([{ severity: "medium" }]);
    const items = triagePlan(ledger);
    const stray = file({
      finding: "f-ffffffffffff",
      lens: "impact",
      output: "round-1/triage/x.json",
    });
    const result = tally(ledger, items, [file(items[0] as TriageItem), stray], {
      now: NOW,
    });
    expect(result.ledger.findings).toHaveLength(1);
  });

  it("rejects tallying a finding that is no longer OPEN", () => {
    const ledger = ledgerWith([{ severity: "medium" }]);
    const items = triagePlan(ledger);
    const accepted = accept(ledger, {
      finding: idOf({ severity: "medium" }),
      kind: "accepted",
      rationale: "r",
      approvedBy: "h",
      now: NOW,
    });
    expect(() =>
      tally(accepted, items, [file(items[0] as TriageItem)], { now: NOW }),
    ).toThrow(TransitionError);
  });

  it("does not mutate the input ledger", () => {
    const { ledger, items } = panel();
    const snapshot = structuredClone(ledger);
    tally(
      ledger,
      items,
      items.map((i) => file(i)),
      { now: NOW },
    );
    expect(ledger).toEqual(snapshot);
  });

  it("replaces the votes of an earlier tally when a finding is tallied again in a later round", () => {
    const ledger = ledgerWith([{ severity: "medium" }]);
    const items = triagePlan(ledger);
    const first = tally(
      ledger,
      items,
      [file(items[0] as TriageItem, { verdict: "unverified" })],
      { now: NOW },
    ).ledger;
    const round2 = ingestRound(first, 2, {
      security: [{ severity: "medium" }],
    });
    const items2 = triagePlan(round2);
    expect(items2[0]?.output.startsWith("round-2/")).toBe(true);
    const second = tally(
      round2,
      items2,
      [file(items2[0] as TriageItem, { round: 2 })],
      { now: NOW },
    ).ledger;
    const record = getFinding(second, idOf({ severity: "medium" }));
    expect(record.verification.status).toBe("confirmed");
    expect(record.verification.votes).toHaveLength(1);
    expect(record.history.filter((h) => h.event === "voted")).toHaveLength(2);
  });
});

describe("readVerdicts", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  function verificationDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "ledger-verdicts-"));
    dirs.push(dir);
    return dir;
  }

  function put(dir: string, ref: string, value: unknown): void {
    const path = join(dir, ref);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(
      path,
      typeof value === "string" ? value : JSON.stringify(value),
      "utf8",
    );
  }

  function planFor(): { items: TriageItem[]; id: string } {
    const ledger = ledgerWith([{ severity: "high" }]);
    return { items: triagePlan(ledger), id: idOf({ severity: "high" }) };
  }

  it("reads and validates every planned verdict file", async () => {
    const { items } = planFor();
    const dir = verificationDir();
    for (const item of items) {
      put(
        dir,
        item.output,
        makeVerdict({ finding: item.finding, lens: item.lens }),
      );
    }
    const files = await readVerdicts(dir, items);
    expect(files.map((f) => f.ref)).toEqual(items.map((i) => i.output));
    expect(files.every((f) => f.verdict.verdict === "confirm")).toBe(true);
  });

  it("raises INVALID-INPUT naming every missing file", async () => {
    const { items } = planFor();
    const dir = verificationDir();
    put(
      dir,
      (items[0] as TriageItem).output,
      makeVerdict({
        finding: items[0]?.finding ?? "",
        lens: items[0]?.lens ?? "impact",
      }),
    );
    await expect(readVerdicts(dir, items)).rejects.toMatchObject({
      code: "invalid-input",
      exitCode: 7,
      refs: [(items[1] as TriageItem).output, (items[2] as TriageItem).output],
    });
  });

  it("raises INVALID-INPUT for malformed JSON and schema-invalid verdicts", async () => {
    const { items } = planFor();
    const dir = verificationDir();
    put(dir, (items[0] as TriageItem).output, "{not json");
    put(dir, (items[1] as TriageItem).output, { schema: "aidlc-verdict/v1" });
    put(
      dir,
      (items[2] as TriageItem).output,
      makeVerdict({
        finding: items[2]?.finding ?? "",
        lens: items[2]?.lens ?? "impact",
      }),
    );
    const error = await readVerdicts(dir, items).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InvalidInputError);
    expect((error as InvalidInputError).refs).toEqual([
      (items[0] as TriageItem).output,
      (items[1] as TriageItem).output,
    ]);
  });

  it("raises INVALID-INPUT when a verdict names another finding or lens than its file", async () => {
    const { items } = planFor();
    const dir = verificationDir();
    for (const item of items) {
      put(
        dir,
        item.output,
        makeVerdict({ finding: "f-aaaaaaaaaaaa", lens: item.lens }),
      );
    }
    await expect(readVerdicts(dir, items)).rejects.toBeInstanceOf(
      InvalidInputError,
    );
  });

  it("returns an empty list for an empty plan", async () => {
    expect(await readVerdicts(verificationDir(), [])).toEqual([]);
  });
});
