// EN: Parser of the vitest JSON reporter output.
// RU: Разбор вывода JSON-репортера vitest.
import { isAbsolute, posix, relative } from "node:path";
import type {
  ParsedTestReport,
  ReportedScope,
  ReportedStatus,
  ReportedTest,
} from "./test-report.js";

interface VitestAssertion {
  readonly ancestorTitles?: readonly string[];
  readonly title?: string;
  readonly status?: string;
  readonly failureMessages?: readonly string[];
}

interface VitestSuite {
  readonly name?: string;
  readonly status?: string;
  readonly message?: string;
  readonly assertionResults?: readonly VitestAssertion[];
}

const IMPORT_FAILURE =
  /Cannot find module|Failed to resolve import|Cannot find package|ERR_MODULE_NOT_FOUND|Failed to load url|Does the file exist/i;

function statusOf(status: string | undefined): ReportedStatus {
  if (status === "passed") {
    return "passed";
  }
  if (status === "failed") {
    return "failed";
  }
  return "skipped";
}

function relativeTo(cwd: string, path: string): string {
  if (!isAbsolute(path)) {
    return posix.normalize(path);
  }
  const inside = relative(cwd, path);
  return inside.startsWith("..") || isAbsolute(inside)
    ? path
    : inside.split("\\").join("/");
}

/**
 * EN: Parses the JSON report; suites that failed without any test become setup failures (`build` or `import`).
 * RU: Разбирает JSON-отчет; наборы, упавшие без единого теста, становятся сбоями подготовки (`build` или `import`).
 */
export function parseVitestJson(json: string, cwd: string): ParsedTestReport {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (error) {
    throw new Error("not a vitest JSON report: invalid JSON", { cause: error });
  }
  const suites = (raw as { testResults?: unknown } | null)?.testResults;
  if (!Array.isArray(suites)) {
    throw new Error("not a vitest JSON report: testResults is missing");
  }
  const scopes: ReportedScope[] = [];
  const tests: ReportedTest[] = [];
  for (const suite of suites as VitestSuite[]) {
    const scope = relativeTo(cwd, suite.name ?? "");
    const assertions = suite.assertionResults ?? [];
    const message = suite.message ?? "";
    const failedEarly =
      suite.status === "failed" && assertions.length === 0 && message !== "";
    scopes.push({
      scope,
      setupFailure: failedEarly
        ? { kind: IMPORT_FAILURE.test(message) ? "import" : "build", message }
        : null,
      output: message,
      timedOut: false,
      panicked: false,
    });
    for (const assertion of assertions) {
      tests.push({
        scope,
        name: [...(assertion.ancestorTitles ?? []), assertion.title ?? ""].join(
          " > ",
        ),
        status: statusOf(assertion.status),
        output: (assertion.failureMessages ?? []).join("\n"),
      });
    }
  }
  return { format: "vitest-json", scopes, tests };
}
