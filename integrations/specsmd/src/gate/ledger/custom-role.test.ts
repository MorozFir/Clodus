// EN: Tests of custom verifier roles in the findings pipeline (story custom-verifier-registry AC-2): report validation,
// EN: schemas, reporter order and the ledger rendering order.
// RU: Тесты пользовательских ролей верификаторов в конвейере замечаний (история custom-verifier-registry AC-2): проверка
// RU: отчета, схемы, порядок источников и порядок отображения журнала.
import { describe, expect, it } from "vitest";
import { createLedger, applyReports } from "./ledger.js";
import { renderReviewFindings } from "./render.js";
import { validateLedger, validateReport } from "./validate.js";
import {
  loadSchema,
  makeFinding,
  makeReport,
  rawFinding,
  rawReport,
  schemaAccepts,
} from "./test-helpers.js";

const NOW = "2026-12-15T10:00:00Z";

describe("report of a custom role", () => {
  it("validate accepts a custom role id and keeps it", () => {
    const result = validateReport(
      rawReport("performance", [rawFinding({ severity: "low" })]),
    );
    expect(result.ok).toBe(true);
    expect(result.ok && result.value.role).toBe("performance");
  });

  it("validate still refuses a malformed role id", () => {
    expect(validateReport(rawReport("Not A Role")).ok).toBe(false);
    expect(validateReport(rawReport("-x")).ok).toBe(false);
  });

  it("findings.schema.json accepts the custom id and refuses a malformed one", () => {
    const schema = loadSchema("findings");
    expect(
      schemaAccepts(schema, rawReport("performance", [rawFinding()])),
    ).toBe(true);
    expect(schemaAccepts(schema, rawReport("Not A Role", [rawFinding()]))).toBe(
      false,
    );
  });
});

describe("ledger with a custom role", () => {
  function ledgerWithRoles() {
    const finding = makeFinding({});
    return applyReports(createLedger("demo-bolt"), {
      round: 1,
      reports: [
        makeReport("zeta", [finding], 1, "demo-bolt"),
        makeReport("security", [finding], 1, "demo-bolt"),
        makeReport("alpha", [finding], 1, "demo-bolt"),
        makeReport("edge-case", [], 1, "demo-bolt"),
      ],
      failedRoles: [],
      now: NOW,
    }).ledger;
  }

  it("orders reporters built-ins first, then custom ids alphabetically", () => {
    const ledger = ledgerWithRoles();
    expect(ledger.findings[0]?.reporters).toEqual([
      "security",
      "alpha",
      "zeta",
    ]);
  });

  it("records the round roles including custom ids and validates the ledger", () => {
    const ledger = ledgerWithRoles();
    expect(ledger.rounds[0]?.roles).toEqual({
      security: "ok",
      "edge-case": "ok",
      alpha: "ok",
      zeta: "ok",
    });
    expect(validateLedger(JSON.parse(JSON.stringify(ledger))).ok).toBe(true);
    expect(
      schemaAccepts(loadSchema("ledger"), JSON.parse(JSON.stringify(ledger))),
    ).toBe(true);
  });

  it("refuses a bad state of a custom role and drops a malformed role key", () => {
    const ledger = JSON.parse(JSON.stringify(ledgerWithRoles())) as {
      rounds: { roles: Record<string, string> }[];
    };
    const roles = ledger.rounds[0]?.roles ?? {};
    Object.assign(roles, { alpha: "bogus" });
    expect(validateLedger(ledger).ok).toBe(false);
    Object.assign(roles, { alpha: "ok", "Not A Role": "ok" });
    const result = validateLedger(ledger);
    expect(result.ok).toBe(true);
    expect(
      result.ok ? Object.keys(result.value.rounds[0]?.roles ?? {}) : [],
    ).toEqual(expect.arrayContaining(["security", "alpha", "zeta"]));
    expect(result.ok && result.value.rounds[0]?.roles).not.toHaveProperty(
      "Not A Role",
    );
  });

  it("renders the roles of a round built-ins first, then custom ids alphabetically", () => {
    const text = renderReviewFindings(ledgerWithRoles());
    expect(text).toContain("security: ok, edge-case: ok, alpha: ok, zeta: ok");
  });
});
