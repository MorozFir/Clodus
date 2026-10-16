// EN: Tests of story unreported-locked-tests-signal AC-4: the report schema and the writer accept unreported_tests.
// RU: Тесты истории unreported-locked-tests-signal AC-4: схема отчета и запись принимают unreported_tests.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import { validateGateReport, writeGateReport } from "./gate-report.js";
import { checkSchema, readSchema } from "./test-helpers.js";
import type { GateReport } from "./types.js";

afterEach(cleanupTempDirs);

const BASE = {
  schema: "aidlc-gate-report/v1",
  gate: "green",
  bolt: "b",
  round: 1,
  attempt: 1,
  created: "2026-10-11T14:00:00Z",
  ok: false,
  exit_code: 3,
  profile: "ts",
  steps: [{ name: "stability", status: "fail" }],
  flaky_tests: [],
  reviewed_tree: null,
};
const ENTRY = {
  test: "src/a.test.ts::one",
  reason: "not-in-report",
  names_source: "runner",
};

function withUnreported(value: unknown): Record<string, unknown> {
  return { ...BASE, unreported_tests: value };
}

describe("gate report unreported_tests", () => {
  it("the JSON schema and the writer accept unreported_tests and reports without it; reject a wrong reason", async () => {
    const schema = readSchema("gate-report");
    const valid = withUnreported([ENTRY, { ...ENTRY, names_source: "scan" }]);
    expect(checkSchema(schema, valid)).toEqual([]);
    expect(validateGateReport(valid)).toEqual([]);
    expect(checkSchema(schema, withUnreported([]))).toEqual([]);
    expect(validateGateReport(withUnreported([]))).toEqual([]);

    expect(checkSchema(schema, BASE)).toEqual([]);
    expect(validateGateReport(BASE)).toEqual([]);

    const rejected: unknown[] = [
      [{ ...ENTRY, reason: "flaky" }],
      [{ ...ENTRY, names_source: "guess" }],
      [{ test: ENTRY.test, reason: ENTRY.reason }],
      [{ ...ENTRY, extra: 1 }],
      [{ ...ENTRY, test: 5 }],
      "src/a.test.ts::one",
    ];
    for (const value of rejected) {
      expect(
        checkSchema(schema, withUnreported(value)),
        JSON.stringify(value),
      ).not.toEqual([]);
      expect(
        validateGateReport(withUnreported(value)),
        JSON.stringify(value),
      ).not.toEqual([]);
    }

    const dir = makeTempDir("aidlc-report-");
    const path = await writeGateReport(dir, valid as unknown as GateReport);
    const written = JSON.parse(readFileSync(path, "utf8")) as Record<
      string,
      unknown
    >;
    expect(written["unreported_tests"]).toEqual([
      ENTRY,
      { ...ENTRY, names_source: "scan" },
    ]);
    expect(path).toBe(join(dir, "green-1-1.json"));
  });
});
