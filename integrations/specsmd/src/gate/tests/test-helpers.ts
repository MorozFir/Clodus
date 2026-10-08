// EN: Helpers shared by the tests of the test gates only; excluded from the build and from coverage.
// RU: Вспомогательные функции только для тестов тестовых ворот; исключены из сборки и покрытия.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PACKAGE_ROOT } from "../../shared/test-helpers.js";
import type { EffectiveConfig, ProfileConfig, Thresholds } from "./types.js";

export const FIXTURES = join(
  PACKAGE_ROOT,
  "testdata",
  "verification-gates-test-gates",
);
export const SCHEMAS = join(PACKAGE_ROOT, "src", "schema");

/**
 * EN: Reads a parser fixture as text.
 * RU: Читает фикстуру парсера как текст.
 */
export function fixture(name: string): string {
  return readFileSync(join(FIXTURES, name), "utf8");
}

/**
 * EN: Reads a published JSON Schema.
 * RU: Читает опубликованную схему JSON.
 */
export function readSchema(name: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(join(SCHEMAS, `${name}.schema.json`), "utf8"),
  ) as Record<string, unknown>;
}

const NODE = process.execPath;

/**
 * EN: A profile whose commands are `node` scripts, so gate tests are hermetic.
 * RU: Профиль, команды которого являются сценариями `node`, поэтому тесты ворот герметичны.
 */
export function makeProfile(
  overrides: Partial<ProfileConfig> = {},
): ProfileConfig {
  return {
    detect: ["package.json"],
    production_globs: ["src/**/*.ts"],
    test_globs: ["**/*.test.ts", "testdata/**"],
    commands: {
      build: null,
      typecheck: null,
      lint: null,
      test: [NODE, "tools/test.mjs", "{out}"],
      test_selected: null,
      coverage: null,
      mutation: null,
    },
    report_format: "vitest-json",
    coverage_format: "lcov",
    mutation_format: "mutation-testing-json",
    sentinel: "NotImplementedError",
    assertion_patterns: ["expect("],
    skip_patterns: [".skip(", ".only(", ".todo("],
    ...overrides,
  };
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  changed_line_coverage: 0.8,
  changed_branch_coverage: 0.75,
  stability_runs: 3,
};

/**
 * EN: An effective configuration for tests.
 * RU: Эффективная конфигурация для тестов.
 */
export function makeEffective(
  overrides: Partial<EffectiveConfig> = {},
): EffectiveConfig {
  return {
    schema: "aidlc-verification/v1",
    profile: "ts",
    profile_config: makeProfile(),
    thresholds: DEFAULT_THRESHOLDS,
    mutation: { mode: "advisory" },
    loop: {
      max_rounds: 3,
      max_extra_rounds: 1,
      max_red_attempts: 3,
      max_green_attempts: 3,
      max_fix_attempts: 2,
      max_parallel_refuters: 4,
      refuter_votes: { default: 1, security_high: 3 },
    },
    blocking: { severities: ["critical", "high"], min_confidence: 0.7 },
    checkpoints: { implement: "auto" },
    exclusions: [],
    stub_files: [],
    ...overrides,
  };
}

type Json = Record<string, unknown>;

function typeOf(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  if (typeof value === "number" && Number.isInteger(value)) {
    return "integer";
  }
  return typeof value;
}

function resolveRef(root: Json, ref: string): Json {
  let node: unknown = root;
  for (const part of ref.replace(/^#\//, "").split("/")) {
    node = (node as Json)[part];
  }
  return node as Json;
}

/**
 * EN: Minimal structural JSON Schema check (type, enum, const, required, properties, additionalProperties,
 * EN: items, minimum, maximum, minItems, pattern, oneOf, $ref). Returns the list of violations.
 * RU: Минимальная структурная проверка по JSON Schema (type, enum, const, required, properties, additionalProperties,
 * RU: items, minimum, maximum, minItems, pattern, oneOf, $ref). Возвращает список нарушений.
 */
export function checkSchema(
  schema: Json,
  value: unknown,
  root: Json = schema,
  path = "$",
): string[] {
  if (typeof schema.$ref === "string") {
    return checkSchema(resolveRef(root, schema.$ref), value, root, path);
  }
  const issues: string[] = [];
  if (Array.isArray(schema.oneOf)) {
    const matches = (schema.oneOf as Json[]).filter(
      (branch) => checkSchema(branch, value, root, path).length === 0,
    );
    if (matches.length !== 1) {
      issues.push(`${path}: matches ${String(matches.length)} oneOf branches`);
    }
    return issues;
  }
  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type)
      ? (schema.type as string[])
      : [schema.type as string];
    const actual = typeOf(value);
    const ok = allowed.some(
      (type) => type === actual || (type === "number" && actual === "integer"),
    );
    if (!ok) {
      return [`${path}: expected ${allowed.join("|")}, got ${actual}`];
    }
  }
  if (schema.const !== undefined && schema.const !== value) {
    issues.push(`${path}: expected constant ${JSON.stringify(schema.const)}`);
  }
  if (
    Array.isArray(schema.enum) &&
    !(schema.enum as unknown[]).includes(value)
  ) {
    issues.push(`${path}: not in enum`);
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum) {
      issues.push(`${path}: below minimum`);
    }
    if (typeof schema.maximum === "number" && value > schema.maximum) {
      issues.push(`${path}: above maximum`);
    }
  }
  if (
    typeof value === "string" &&
    typeof schema.minLength === "number" &&
    value.length < schema.minLength
  ) {
    issues.push(`${path}: shorter than ${String(schema.minLength)}`);
  }
  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof schema.minProperties === "number" &&
    Object.keys(value).length < schema.minProperties
  ) {
    issues.push(
      `${path}: fewer than ${String(schema.minProperties)} properties`,
    );
  }
  if (typeof value === "string" && typeof schema.pattern === "string") {
    if (!new RegExp(schema.pattern).test(value)) {
      issues.push(`${path}: does not match pattern`);
    }
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) {
      issues.push(`${path}: fewer than ${String(schema.minItems)} items`);
    }
    if (schema.items !== undefined) {
      value.forEach((item, index) => {
        issues.push(
          ...checkSchema(
            schema.items as Json,
            item,
            root,
            `${path}[${String(index)}]`,
          ),
        );
      });
    }
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const record = value as Json;
    for (const key of (schema.required ?? []) as string[]) {
      if (!(key in record)) {
        issues.push(`${path}: missing required "${key}"`);
      }
    }
    const properties = (schema.properties ?? {}) as Record<string, Json>;
    for (const [key, item] of Object.entries(record)) {
      const child = properties[key];
      if (child !== undefined) {
        issues.push(...checkSchema(child, item, root, `${path}.${key}`));
      } else if (schema.additionalProperties === false) {
        issues.push(`${path}: unexpected property "${key}"`);
      } else if (
        typeof schema.additionalProperties === "object" &&
        schema.additionalProperties !== null
      ) {
        issues.push(
          ...checkSchema(
            schema.additionalProperties as Json,
            item,
            root,
            `${path}.${key}`,
          ),
        );
      }
    }
  }
  return issues;
}

export interface FakeTest {
  readonly file: string;
  readonly name: string;
  readonly status: "passed" | "failed" | "skipped";
  readonly message?: string;
}

/**
 * EN: Builds a vitest JSON report for the given tests (`name` uses ' > ' between ancestors and title).
 * RU: Строит отчет vitest JSON для заданных тестов (в `name` предки и название разделены ' > ').
 */
export function vitestJson(cwd: string, tests: readonly FakeTest[]): string {
  const byFile = new Map<string, FakeTest[]>();
  for (const test of tests) {
    byFile.set(test.file, [...(byFile.get(test.file) ?? []), test]);
  }
  return JSON.stringify({
    success: false,
    testResults: [...byFile].map(([file, items]) => ({
      name: join(cwd, file),
      status: items.some((item) => item.status === "failed")
        ? "failed"
        : "passed",
      message: "",
      assertionResults: items.map((item) => {
        const parts = item.name.split(" > ");
        return {
          ancestorTitles: parts.slice(0, -1),
          title: parts.at(-1),
          status: item.status,
          failureMessages: item.message === undefined ? [] : [item.message],
        };
      }),
    })),
  });
}

/**
 * EN: Source of a script that stands in for a test tool: `fake <out|-> <report> <exit> [sleepMs]`.
 * EN: It copies the report to `out` (or prints it), appends its argv to `<report>.calls` and exits with `exit`.
 * RU: Текст сценария, заменяющего средство тестирования: `fake <out|-> <report> <exit> [sleepMs]`.
 * RU: Он копирует отчет в `out` (или печатает), дописывает свои аргументы в `<report>.calls` и завершается с кодом `exit`.
 */
export const FAKE_TOOL = `import { appendFileSync, copyFileSync, readFileSync } from "node:fs";
const [out, report, exit, sleep] = process.argv.slice(2);
appendFileSync(report + ".calls", JSON.stringify(process.argv.slice(2)) + "\\n");
appendFileSync(report + ".env", (process.env.AIDLC_CHANGED_FILES ?? "") + "\\n---\\n");
const finish = () => {
  if (out === "-") process.stdout.write(readFileSync(report));
  else if (out !== "none") copyFileSync(report, out);
  process.exit(Number(exit));
};
if (sleep) setTimeout(finish, Number(sleep)); else finish();
`;

/**
 * EN: Like FAKE_TOOL, but the n-th call (from 1) copies `<report>.<n>` when it exists, else `<report>`.
 * RU: Как FAKE_TOOL, но n-й вызов (с 1) копирует `<report>.<n>`, если файл существует, иначе `<report>`.
 */
export const FAKE_SEQUENCE_TOOL = `import { appendFileSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
const [out, report, exit] = process.argv.slice(2);
appendFileSync(report + ".calls", JSON.stringify(process.argv.slice(2)) + "\\n");
const counter = report + ".count";
const n = (existsSync(counter) ? Number(readFileSync(counter, "utf8")) : 0) + 1;
writeFileSync(counter, String(n));
const source = existsSync(report + "." + n) ? report + "." + n : report;
if (out === "-") process.stdout.write(readFileSync(source)); else copyFileSync(source, out);
process.exit(Number(exit));
`;
