// EN: Gate report (`aidlc-gate-report/v1`): validation and atomic writing.
// RU: Отчет ворот (`aidlc-gate-report/v1`): проверка и атомарная запись.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { canonicalJson } from "./canonical-json.js";
import { Shape } from "./shape.js";
import { FAILURE_CLASSES, type GateReport } from "./types.js";

const KEYS = [
  "schema",
  "gate",
  "bolt",
  "round",
  "attempt",
  "created",
  "ok",
  "exit_code",
  "profile",
  "mode",
  "steps",
  "classifications",
  "problems",
  "not_reproduced",
  "failing_tests",
  "flaky_tests",
  "unreported_tests",
  "tamper",
  "coverage",
  "mutation",
  "advisory_findings",
  "signals",
  "lock_epoch",
  "scope",
  "reviewed_tree",
];
const REQUIRED = [
  "schema",
  "gate",
  "bolt",
  "round",
  "attempt",
  "created",
  "ok",
  "exit_code",
  "profile",
  "steps",
  "reviewed_tree",
];

/**
 * EN: File name `<gate>-<round>-<attempt>.json`.
 * RU: Имя файла `<gate>-<round>-<attempt>.json`.
 */
export function reportFileName(
  gate: "red" | "green",
  round: number,
  attempt: number,
): string {
  if (
    !Number.isInteger(round) ||
    round < 0 ||
    !Number.isInteger(attempt) ||
    attempt < 1
  ) {
    throw new RangeError(
      "round must be an integer >= 0 and attempt an integer >= 1",
    );
  }
  return `${gate}-${String(round)}-${String(attempt)}.json`;
}

function checkRatio(shape: Shape, value: unknown, path: string): void {
  const record = shape.object(value, path, [
    "covered",
    "total",
    "ratio",
    "threshold",
    "status",
  ]);
  if (record === null) {
    return;
  }
  shape.required(
    record,
    ["covered", "total", "ratio", "threshold", "status"],
    path,
  );
  shape.integer(record.covered, `${path}.covered`, 0);
  shape.integer(record.total, `${path}.total`, 0);
  shape.oneOf(record.status, `${path}.status`, ["pass", "fail", "n/a"]);
}

/**
 * EN: Returns the list of problems; an empty list means the report matches the schema.
 * RU: Возвращает список проблем; пустой список означает соответствие схеме.
 */
export function validateGateReport(value: unknown): string[] {
  const shape = new Shape();
  const report = shape.object(value, "$", KEYS);
  if (report === null) {
    return shape.issues;
  }
  shape.required(report, REQUIRED, "$");
  shape.oneOf(report.schema, "schema", ["aidlc-gate-report/v1"]);
  shape.oneOf(report.gate, "gate", ["red", "green"]);
  shape.string(report.bolt, "bolt");
  shape.integer(report.round, "round", 0);
  shape.integer(report.attempt, "attempt", 1);
  shape.string(report.created, "created");
  shape.oneOf(report.ok, "ok", [true, false]);
  shape.oneOf(report.exit_code, "exit_code", [0, 3, 4]);
  shape.string(report.profile, "profile");
  if (report.mode !== undefined) {
    shape.oneOf(report.mode, "mode", ["planned", "findings"]);
  }
  shape.array(report.steps, "steps", (item, path) => {
    const step = shape.object(item, path, [
      "name",
      "status",
      "command",
      "exit_status",
      "duration_ms",
      "detail",
    ]);
    if (step !== null) {
      shape.string(step.name, `${path}.name`);
      shape.oneOf(step.status, `${path}.status`, [
        "pass",
        "fail",
        "skipped",
        "n/a",
        "advisory",
      ]);
    }
  });
  if (report.classifications !== undefined) {
    shape.array(report.classifications, "classifications", (item, path) => {
      const entry = shape.object(item, path, [
        "test",
        "class",
        "accepted",
        "message",
        "criteria",
        "finding",
      ]);
      if (entry !== null) {
        shape.string(entry.test, `${path}.test`);
        shape.oneOf(entry.class, `${path}.class`, FAILURE_CLASSES);
        shape.oneOf(entry.accepted, `${path}.accepted`, [true, false]);
      }
    });
  }
  for (const key of [
    "problems",
    "not_reproduced",
    "failing_tests",
    "flaky_tests",
  ]) {
    if (report[key] !== undefined) {
      shape.strings(report[key], key);
    }
  }
  if (report.unreported_tests !== undefined) {
    shape.array(report.unreported_tests, "unreported_tests", (item, path) => {
      const entry = shape.object(item, path, [
        "test",
        "reason",
        "names_source",
      ]);
      if (entry !== null) {
        shape.string(entry.test, `${path}.test`);
        shape.oneOf(entry.reason, `${path}.reason`, ["not-in-report"]);
        shape.oneOf(entry.names_source, `${path}.names_source`, [
          "runner",
          "scan",
        ]);
      }
    });
  }
  if (report.tamper !== undefined) {
    const tamper = shape.object(report.tamper, "tamper", [
      "ok",
      "modified",
      "added",
      "removed",
    ]);
    if (tamper !== null) {
      shape.oneOf(tamper.ok, "tamper.ok", [true, false]);
      for (const key of ["modified", "added", "removed"]) {
        shape.strings(tamper[key], `tamper.${key}`);
      }
    }
  }
  if (report.coverage !== undefined) {
    const coverage = shape.object(report.coverage, "coverage", [
      "changed_line",
      "changed_branch",
      "files",
      "uncovered_files",
      "notes",
    ]);
    if (coverage !== null) {
      checkRatio(shape, coverage.changed_line, "coverage.changed_line");
      if (coverage.changed_branch !== null) {
        checkRatio(shape, coverage.changed_branch, "coverage.changed_branch");
      }
      shape.array(coverage.files, "coverage.files", (item, path) => {
        const file = shape.object(item, path, ["file", "covered", "total"]);
        if (file !== null) {
          shape.string(file.file, `${path}.file`);
        }
      });
      shape.strings(coverage.uncovered_files, "coverage.uncovered_files");
      shape.strings(coverage.notes, "coverage.notes");
    }
  }
  if (report.mutation !== undefined) {
    const mutation = shape.object(report.mutation, "mutation", [
      "mode",
      "surviving",
    ]);
    if (mutation !== null) {
      shape.oneOf(mutation.mode, "mutation.mode", ["off", "advisory", "gate"]);
      shape.array(mutation.surviving, "mutation.surviving", (item, path) => {
        const mutant = shape.object(item, path, [
          "file",
          "line",
          "mutator",
          "status",
        ]);
        if (mutant !== null) {
          shape.string(mutant.file, `${path}.file`);
        }
      });
    }
  }
  if (report.advisory_findings !== undefined) {
    shape.array(report.advisory_findings, "advisory_findings", (item, path) => {
      const finding = shape.object(item, path, [
        "role",
        "category",
        "file",
        "line",
        "mutator",
      ]);
      if (finding !== null) {
        shape.oneOf(finding.role, `${path}.role`, ["gate"]);
        shape.oneOf(finding.category, `${path}.category`, ["surviving-mutant"]);
      }
    });
  }
  if (report.signals !== undefined) {
    shape.array(report.signals, "signals", (item, path) => {
      const signal = shape.object(item, path, [
        "kind",
        "literal",
        "test_file",
        "production_file",
        "before",
        "after",
      ]);
      if (signal === null) {
        return;
      }
      shape.oneOf(signal.kind, `${path}.kind`, [
        "special-casing",
        "catch-all-handler",
        "widened-tolerance",
      ]);
      shape.string(signal.test_file, `${path}.test_file`);
      if (signal.kind === "special-casing") {
        shape.string(signal.literal, `${path}.literal`);
        shape.string(signal.production_file, `${path}.production_file`);
      } else {
        for (const key of ["before", "after"]) {
          if (typeof signal[key] !== "number" || signal[key] < 0) {
            shape.fail(`${path}.${key}`, "must be a number >= 0");
          }
        }
      }
    });
  }
  if (report.lock_epoch !== undefined) {
    shape.integer(report.lock_epoch, "lock_epoch", 1);
  }
  if (report.scope !== undefined) {
    const scope = shape.object(report.scope, "scope", [
      "production_globs",
      "test_globs",
      "files",
    ]);
    if (scope !== null) {
      shape.required(
        scope,
        ["production_globs", "test_globs", "files"],
        "scope",
      );
      for (const key of ["production_globs", "test_globs", "files"]) {
        shape.strings(scope[key], `scope.${key}`);
      }
    }
  }
  if (report.reviewed_tree !== null) {
    shape.string(report.reviewed_tree, "reviewed_tree", /^[0-9a-f]{40,64}$/);
  }
  return shape.issues;
}

/**
 * EN: Validates, then writes `<gatesDir>/<gate>-<round>-<attempt>.json` atomically; returns the path.
 * RU: Проверяет, затем атомарно записывает `<gatesDir>/<gate>-<round>-<attempt>.json`; возвращает путь.
 */
export async function writeGateReport(
  gatesDir: string,
  report: GateReport,
): Promise<string> {
  const issues = validateGateReport(report);
  if (issues.length > 0) {
    throw new Error(`invalid gate report: ${issues.join("; ")}`);
  }
  await mkdir(gatesDir, { recursive: true });
  const path = join(
    gatesDir,
    reportFileName(report.gate, report.round, report.attempt),
  );
  await writeAtomic(path, canonicalJson(report));
  return path;
}
