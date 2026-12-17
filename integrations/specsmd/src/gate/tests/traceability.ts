// EN: The `aidlc-traceability` block of `vc-02-test-plan.md` (design 4.5).
// RU: Блок `aidlc-traceability` файла `vc-02-test-plan.md` (п. 4.5 дизайна).
import { parse as parseYaml } from "yaml";
import { AidlcError } from "../../shared/errors.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";

export interface Traceability {
  readonly criteria: Readonly<
    Record<
      string,
      { readonly tests: readonly string[]; readonly manual?: string }
    >
  >;
  readonly properties: readonly {
    readonly ref: string;
    readonly test: string;
  }[];
  readonly extensions: Readonly<
    Record<
      string,
      { readonly tests: readonly string[]; readonly epoch?: number }
    >
  >;
}

/**
 * EN: The block is missing or malformed; the gate condition is not met (exit 3).
 * RU: Блок отсутствует или неверен; условие ворот не выполнено (код 3).
 */
export class TraceabilityError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("traceability", message, { exitCode: GATE_EXIT.FAIL, ...options });
  }
}

const BLOCK =
  /^```yaml[ \t]+aidlc-traceability[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gm;

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * EN: Splits `<file>::<name>` on the first separator.
 * RU: Разделяет `<file>::<name>` по первому разделителю.
 */
export function splitTestId(id: string): { file: string; name: string } {
  const index = id.indexOf("::");
  if (index <= 0 || index + 2 >= id.length) {
    throw new TraceabilityError(
      `test id "${id}" must have the form <file>::<test name>`,
    );
  }
  return { file: id.slice(0, index), name: id.slice(index + 2) };
}

function testList(value: unknown, path: string): string[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new TraceabilityError(`${path}.tests must be an array of test ids`);
  }
  for (const id of value as string[]) {
    splitTestId(id);
  }
  return value as string[];
}

/**
 * EN: Reads the single traceability block of a test plan.
 * RU: Читает единственный блок трассировки плана тестов.
 */
export function extractTraceability(markdown: string): Traceability {
  const blocks = [...markdown.matchAll(BLOCK)];
  if (blocks.length !== 1) {
    throw new TraceabilityError(
      `exactly one aidlc-traceability block is required, found ${blocks.length === 0 ? "none" : String(blocks.length)}`,
    );
  }
  let raw: unknown;
  try {
    raw = parseYaml(blocks[0]?.[1] ?? "");
  } catch (error) {
    throw new TraceabilityError("aidlc-traceability block is not valid YAML", {
      cause: error,
    });
  }
  if (!isRecord(raw) || raw.schema !== "aidlc-traceability/v1") {
    throw new TraceabilityError(
      'aidlc-traceability: schema must be "aidlc-traceability/v1"',
    );
  }
  if (!isRecord(raw.criteria)) {
    throw new TraceabilityError(
      "aidlc-traceability: criteria must be a mapping",
    );
  }
  const criteria: Record<string, { tests: string[]; manual?: string }> = {};
  for (const [ref, entry] of Object.entries(raw.criteria)) {
    if (!isRecord(entry)) {
      throw new TraceabilityError(`criteria.${ref} must be a mapping`);
    }
    if (entry.manual !== undefined && typeof entry.manual !== "string") {
      throw new TraceabilityError(`criteria.${ref}.manual must be a string`);
    }
    criteria[ref] = {
      tests: testList(entry.tests, `criteria.${ref}`),
      ...(typeof entry.manual === "string" ? { manual: entry.manual } : {}),
    };
  }
  const properties: { ref: string; test: string }[] = [];
  if (raw.properties !== undefined) {
    if (!Array.isArray(raw.properties)) {
      throw new TraceabilityError(
        "aidlc-traceability: properties must be an array",
      );
    }
    for (const item of raw.properties as unknown[]) {
      if (
        !isRecord(item) ||
        typeof item.ref !== "string" ||
        typeof item.test !== "string"
      ) {
        throw new TraceabilityError(
          "properties items need string ref and test",
        );
      }
      splitTestId(item.test);
      properties.push({ ref: item.ref, test: item.test });
    }
  }
  const extensions: Record<string, { tests: string[]; epoch?: number }> = {};
  if (raw.extensions !== undefined) {
    if (!isRecord(raw.extensions)) {
      throw new TraceabilityError(
        "aidlc-traceability: extensions must be a mapping",
      );
    }
    for (const [finding, entry] of Object.entries(raw.extensions)) {
      if (!isRecord(entry)) {
        throw new TraceabilityError(`extensions.${finding} must be a mapping`);
      }
      if (entry.epoch !== undefined && !Number.isInteger(entry.epoch)) {
        throw new TraceabilityError(
          `extensions.${finding}.epoch must be an integer`,
        );
      }
      extensions[finding] = {
        tests: testList(entry.tests, `extensions.${finding}`),
        ...(typeof entry.epoch === "number" ? { epoch: entry.epoch } : {}),
      };
    }
  }
  return { criteria, properties, extensions };
}

/**
 * EN: Planned tests of the plan: criteria tests and property tests, each once, with the criteria they cover.
 * RU: Запланированные тесты плана: тесты критериев и свойств, каждый один раз, с покрываемыми критериями.
 */
export function plannedTests(
  traceability: Traceability,
): { id: string; criteria: string[] }[] {
  const byId = new Map<string, string[]>();
  const add = (id: string, ref: string): void => {
    byId.set(id, [...(byId.get(id) ?? []), ref]);
  };
  for (const [ref, entry] of Object.entries(traceability.criteria)) {
    for (const id of entry.tests) {
      add(id, ref);
    }
  }
  for (const property of traceability.properties) {
    add(property.test, property.ref);
  }
  return [...byId].map(([id, criteria]) => ({ id, criteria }));
}

/**
 * EN: Tests linked to findings, optionally only those of one lock epoch.
 * RU: Тесты, связанные с замечаниями, при необходимости только одной эпохи блокировки.
 */
export function extensionTests(
  traceability: Traceability,
  epoch?: number,
): { id: string; finding: string }[] {
  const result: { id: string; finding: string }[] = [];
  for (const [finding, entry] of Object.entries(traceability.extensions)) {
    if (epoch !== undefined && entry.epoch !== epoch) {
      continue;
    }
    for (const id of entry.tests) {
      result.push({ id, finding });
    }
  }
  return result;
}
