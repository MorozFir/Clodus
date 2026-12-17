// EN: Failure classification of planned tests (design 4.12).
// RU: Классификация падений запланированных тестов (п. 4.12 дизайна).
import { posix } from "node:path";
import type {
  ParsedTestReport,
  ReportedScope,
  ReportedTest,
} from "./test-report.js";
import { splitTestId } from "./traceability.js";
import {
  ACCEPTED_RED_CLASSES,
  type Classification,
  type FailureClass,
} from "./types.js";

export interface PlannedTest {
  readonly id: string;
  readonly criteria: readonly string[];
  readonly finding?: string;
}

const VITEST_TIMEOUT = /timed out|STACK_TRACE_ERROR/;
const GO_PANIC = /(^|\n)\s*panic: /;
const VITEST_ASSERTION = /AssertionError|Snapshot .* mismatched/;

function excerpt(text: string): string {
  return text.trim().split("\n").slice(0, 6).join("\n").slice(0, 400);
}

function resolveScope(
  file: string,
  report: ParsedTestReport,
  name: string,
): ReportedScope | undefined {
  if (report.format === "vitest-json") {
    const wanted = posix.normalize(file);
    return report.scopes.find((scope) => scope.scope === wanted);
  }
  const dir = posix.dirname(file);
  const candidates =
    dir === "."
      ? report.scopes.length === 1
        ? report.scopes
        : []
      : report.scopes.filter(
          (scope) => scope.scope === dir || scope.scope.endsWith(`/${dir}`),
        );
  return (
    candidates.find((scope) =>
      report.tests.some(
        (test) => test.scope === scope.scope && test.name === name,
      ),
    ) ?? candidates[0]
  );
}

function classifyFailure(
  test: ReportedTest,
  format: ParsedTestReport["format"],
  sentinel: string,
): FailureClass {
  const text = test.output;
  if (sentinel !== "" && text.includes(sentinel)) {
    return "not-implemented";
  }
  if (format === "go-test-json") {
    if (/panic: test timed out/.test(text)) {
      return "timeout";
    }
    return GO_PANIC.test(text) ? "panic" : "assertion";
  }
  if (VITEST_TIMEOUT.test(text)) {
    return "timeout";
  }
  return VITEST_ASSERTION.test(text) ? "assertion" : "panic";
}

function classifyOne(
  planned: PlannedTest,
  report: ParsedTestReport,
  sentinel: string,
): { class: FailureClass; message: string } {
  const { file, name: rawName } = splitTestId(planned.id);
  const name =
    report.format === "go-test-json" ? rawName.replace(/ /g, "_") : rawName;
  const scope = resolveScope(file, report, name);
  const test =
    scope === undefined
      ? undefined
      : report.tests.find(
          (item) => item.scope === scope.scope && item.name === name,
        );
  if (test === undefined) {
    if (scope?.setupFailure != null) {
      return {
        class: scope.setupFailure.kind,
        message: excerpt(scope.setupFailure.message),
      };
    }
    return { class: "missing", message: "planned test is not in the report" };
  }
  switch (test.status) {
    case "passed":
      return { class: "passed", message: "" };
    case "skipped":
      return { class: "missing", message: "test was skipped, not executed" };
    case "failed":
      return {
        class: classifyFailure(test, report.format, sentinel),
        message: excerpt(test.output),
      };
    case "unfinished": {
      if (scope?.timedOut === true) {
        return { class: "timeout", message: excerpt(scope.output) };
      }
      if (scope?.panicked === true) {
        const text = `${test.output}\n${scope.output}`;
        return {
          class:
            sentinel !== "" && text.includes(sentinel)
              ? "not-implemented"
              : "panic",
          message: excerpt(scope.output),
        };
      }
      return { class: "missing", message: "test did not finish" };
    }
  }
}

/**
 * EN: Classifies every planned test against a parsed report; accepted classes prove a right-reason failure.
 * RU: Классифицирует каждый запланированный тест по разобранному отчету; допустимые классы подтверждают падение по правильной причине.
 */
export function classifyTests(
  planned: readonly PlannedTest[],
  report: ParsedTestReport,
  sentinel: string,
): Classification[] {
  return planned.map((item) => {
    const { class: failureClass, message } = classifyOne(
      item,
      report,
      sentinel,
    );
    return {
      test: item.id,
      class: failureClass,
      accepted: ACCEPTED_RED_CLASSES.includes(failureClass),
      message,
      criteria: item.criteria,
      finding: item.finding ?? null,
    };
  });
}
