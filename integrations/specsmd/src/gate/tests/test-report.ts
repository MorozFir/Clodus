// EN: Common shape of parsed machine test reports (design 4.12).
// RU: Общая форма разобранных машинных отчетов о тестах (п. 4.12 дизайна).
import type { ReportFormat } from "./types.js";

export type ReportedStatus = "passed" | "failed" | "skipped" | "unfinished";

export interface ReportedTest {
  /** EN: Go import path or repository-relative test file. RU: Путь пакета Go или файл теста относительно корня репозитория. */
  readonly scope: string;
  /** EN: `TestName/subtest` (Go) or ancestors and title joined with ` > ` (vitest). RU: `TestName/subtest` (Go) или предки и название через ` > ` (vitest). */
  readonly name: string;
  readonly status: ReportedStatus;
  readonly output: string;
}

export interface ReportedScope {
  readonly scope: string;
  readonly setupFailure: {
    readonly kind: "build" | "import";
    readonly message: string;
  } | null;
  /** EN: Scope-level output (outside any test). RU: Вывод уровня области (вне тестов). */
  readonly output: string;
  readonly timedOut: boolean;
  readonly panicked: boolean;
}

export interface ParsedTestReport {
  readonly format: ReportFormat;
  readonly scopes: readonly ReportedScope[];
  readonly tests: readonly ReportedTest[];
}
