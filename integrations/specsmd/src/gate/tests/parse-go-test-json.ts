// EN: Parser of `go test -json` (NDJSON) output.
// RU: Разбор вывода `go test -json` (NDJSON).
import type {
  ParsedTestReport,
  ReportedScope,
  ReportedStatus,
  ReportedTest,
} from "./test-report.js";

interface GoEvent {
  readonly Action?: string;
  readonly Package?: string;
  readonly Test?: string;
  readonly Output?: string;
  readonly FailedBuild?: string;
}

const IMPORT_FAILURE =
  /no required module provides package|cannot find package|is not in std|could not import|cannot find module providing package/;

interface MutableScope {
  output: string[];
  failedBuild: boolean;
}

interface MutableTest {
  scope: string;
  name: string;
  status: ReportedStatus;
  output: string[];
}

function parseLine(line: string): GoEvent | null {
  if (!line.trim().startsWith("{")) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(line);
    return typeof value === "object" && value !== null ? value : null;
  } catch {
    // EN: Non-JSON lines (toolchain noise) are not events. RU: Строки не в JSON (шум инструментов) не являются событиями.
    return null;
  }
}

/**
 * EN: Parses the event stream into scopes (packages) and tests; events of unknown shape are skipped.
 * RU: Разбирает поток событий на области (пакеты) и тесты; события неизвестной формы пропускаются.
 */
export function parseGoTestJson(ndjson: string): ParsedTestReport {
  const scopes = new Map<string, MutableScope>();
  const tests = new Map<string, MutableTest>();
  for (const line of ndjson.split("\n")) {
    const event = parseLine(line);
    if (event?.Package === undefined || event.Action === undefined) {
      continue;
    }
    const scope = scopes.get(event.Package) ?? {
      output: [],
      failedBuild: false,
    };
    scopes.set(event.Package, scope);
    const name =
      event.Test === undefined || event.Test === "" ? undefined : event.Test;
    if (name === undefined) {
      if (event.Action === "output" && event.Output !== undefined) {
        scope.output.push(event.Output);
      } else if (event.Action === "fail" && event.FailedBuild !== undefined) {
        scope.failedBuild = true;
      }
      continue;
    }
    const key = `${event.Package}\0${name}`;
    const test = tests.get(key) ?? {
      scope: event.Package,
      name,
      status: "unfinished" as ReportedStatus,
      output: [],
    };
    tests.set(key, test);
    switch (event.Action) {
      case "output":
        test.output.push(event.Output ?? "");
        break;
      case "pass":
        test.status = "passed";
        break;
      case "fail":
        test.status = "failed";
        break;
      case "skip":
        test.status = "skipped";
        break;
      default:
        break;
    }
  }
  const reportedScopes: ReportedScope[] = [...scopes].map(([scope, value]) => {
    const output = value.output.join("");
    return {
      scope,
      setupFailure: value.failedBuild
        ? {
            kind: IMPORT_FAILURE.test(output) ? "import" : "build",
            message: output.trim(),
          }
        : null,
      output,
      timedOut: /(^|\n)panic: test timed out after/.test(output),
      panicked: /(^|\n)panic: /.test(output),
    };
  });
  const reportedTests: ReportedTest[] = [...tests.values()].map((test) => ({
    scope: test.scope,
    name: test.name,
    status: test.status,
    output: test.output.join(""),
  }));
  return {
    format: "go-test-json",
    scopes: reportedScopes,
    tests: reportedTests,
  };
}
