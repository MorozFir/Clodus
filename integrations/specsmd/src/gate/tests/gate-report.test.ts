// EN: Tests of the gate report file (design 4.14: gates/<gate>-<round>-<attempt>.json).
// RU: Тесты файла отчета ворот (п. 4.14: gates/<gate>-<round>-<attempt>.json).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  reportFileName,
  validateGateReport,
  writeGateReport,
} from "./gate-report.js";
import { checkSchema, readSchema } from "./test-helpers.js";
import type { GateReport } from "./types.js";

afterEach(cleanupTempDirs);

const REPORT: GateReport = {
  schema: "aidlc-gate-report/v1",
  gate: "green",
  bolt: "b",
  round: 1,
  attempt: 2,
  created: "2026-10-05T14:00:00Z",
  ok: false,
  exit_code: 3,
  profile: "ts",
  steps: [{ name: "build", status: "fail", exit_status: 1 }],
  failing_tests: ["a.test.ts::t"],
  reviewed_tree: null,
};

describe("reportFileName", () => {
  it("names files <gate>-<round>-<attempt>.json", () => {
    expect(reportFileName("red", 0, 1)).toBe("red-0-1.json");
    expect(reportFileName("green", 2, 3)).toBe("green-2-3.json");
  });

  it("rejects negative or fractional counters", () => {
    expect(() => reportFileName("red", -1, 1)).toThrow();
    expect(() => reportFileName("red", 1, 0)).toThrow();
    expect(() => reportFileName("red", 1.5, 1)).toThrow();
  });
});

describe("validateGateReport", () => {
  it("accepts a complete report with optional sections", () => {
    const full = {
      ...REPORT,
      ok: true,
      exit_code: 0,
      mode: "planned",
      classifications: [
        {
          test: "a::t",
          class: "assertion",
          accepted: true,
          message: "m",
          criteria: ["s#AC-1"],
          finding: null,
        },
      ],
      tamper: { ok: true, modified: [], added: [], removed: [] },
      coverage: {
        changed_line: {
          covered: 1,
          total: 1,
          ratio: 1,
          threshold: 0.8,
          status: "pass",
        },
        changed_branch: null,
        files: [{ file: "a.ts", covered: 1, total: 1 }],
        uncovered_files: [],
        notes: [],
      },
      mutation: {
        mode: "advisory",
        surviving: [
          { file: "a.ts", line: 1, mutator: "M", status: "Survived" },
        ],
      },
      advisory_findings: [
        {
          role: "gate",
          category: "surviving-mutant",
          file: "a.ts",
          line: 1,
          mutator: "M",
        },
      ],
      signals: [
        {
          kind: "special-casing",
          literal: "abcdef",
          test_file: "t",
          production_file: "p",
        },
        { kind: "catch-all-handler", test_file: "t", before: 0, after: 2 },
        { kind: "widened-tolerance", test_file: "t", before: 1e-6, after: 0.1 },
      ],
      scope: {
        production_globs: ["src/**"],
        test_globs: ["**/*.test.ts"],
        files: ["src/a.ts"],
      },
      lock_epoch: 1,
      reviewed_tree: "a".repeat(40),
    };
    expect(validateGateReport(full)).toEqual([]);
    expect(checkSchema(readSchema("gate-report"), full)).toEqual([]);
  });

  it("names the failing field", () => {
    const issues = validateGateReport({ ...REPORT, exit_code: 9, steps: "x" });
    expect(issues.join("\n")).toMatch(/exit_code/);
    expect(issues.join("\n")).toMatch(/steps/);
  });

  it("rejects a count signal without numbers and an unknown signal kind", () => {
    const issues = validateGateReport({
      ...REPORT,
      signals: [
        { kind: "catch-all-handler", test_file: "t", before: "0", after: 1 },
        { kind: "other", test_file: "t" },
      ],
    });
    expect(issues.join("\n")).toMatch(/signals\[?0\]?.*before/);
    expect(issues.join("\n")).toMatch(/kind/);
    const bad = {
      ...REPORT,
      signals: [{ kind: "widened-tolerance", test_file: "t", before: 1 }],
    };
    expect(checkSchema(readSchema("gate-report"), bad)).not.toEqual([]);
  });

  it("rejects non-objects", () => {
    expect(validateGateReport(null)).not.toEqual([]);
    expect(validateGateReport([])).not.toEqual([]);
  });
});

describe("writeGateReport", () => {
  it("writes canonical JSON atomically and returns the path", async () => {
    const dir = join(makeTempDir(), "verification", "gates");
    const path = await writeGateReport(dir, REPORT);
    expect(path).toBe(join(dir, "green-1-2.json"));
    const text = readFileSync(path, "utf8");
    expect(text.endsWith("\n")).toBe(true);
    const keys = Object.keys(JSON.parse(text) as object);
    expect(keys).toEqual([...keys].sort());
    expect(readdirSync(dir)).toEqual(["green-1-2.json"]);
  });

  it("refuses to write an invalid report", async () => {
    const dir = makeTempDir();
    await expect(
      writeGateReport(dir, {
        ...REPORT,
        exit_code: 9,
      }),
    ).rejects.toThrow(/exit_code/);
    expect(existsSync(join(dir, "green-1-2.json"))).toBe(false);
  });

  it("replaces an earlier report of the same attempt", async () => {
    const dir = makeTempDir();
    await writeGateReport(dir, REPORT);
    await writeGateReport(dir, { ...REPORT, ok: true, exit_code: 0 });
    const parsed = JSON.parse(
      readFileSync(join(dir, "green-1-2.json"), "utf8"),
    ) as GateReport;
    expect(parsed.ok).toBe(true);
  });
});
