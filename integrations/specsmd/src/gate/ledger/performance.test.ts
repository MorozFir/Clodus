import { describe, expect, it } from "vitest";
import { createLedger } from "./ledger.js";
import { renderReviewFindings } from "./render.js";
import { triagePlan, tally } from "./triage.js";
import { ingestRound, makeVerdict } from "./test-helpers.js";
import { canonicalJson } from "./canonical.js";
import { validateLedger } from "./validate.js";
import type { FindingOverrides } from "./test-helpers.js";

// EN: Unit success criterion: ledger commands finish in under 2 s on 200 findings.
// RU: Критерий успеха модуля: команды журнала завершаются быстрее 2 с на 200 замечаниях.
describe("ledger performance on 200 findings", () => {
  it("ingests, triages, tallies, renders and validates within 2 seconds", () => {
    const started = performance.now();
    const findings: FindingOverrides[] = Array.from(
      { length: 200 },
      (_, i) => ({
        severity: "medium",
        location: { snippet: `call${String(i)}()` },
      }),
    );
    let ledger = ingestRound(createLedger("demo-bolt"), 1, {
      security: findings,
    });
    const plan = triagePlan(ledger);
    expect(plan).toHaveLength(200);
    const verdicts = plan.map((item) => ({
      ref: item.output,
      verdict: makeVerdict({ finding: item.finding, lens: item.lens }),
    }));
    ledger = tally(ledger, plan, verdicts, {
      now: "2026-10-05T14:10:00Z",
    }).ledger;
    const text = renderReviewFindings(ledger);
    expect(text).toContain("## Summary");
    expect(
      validateLedger(JSON.parse(canonicalJson(ledger)) as unknown).ok,
    ).toBe(true);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
