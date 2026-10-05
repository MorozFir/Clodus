import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyReports } from "./ledger.js";
import {
  FINDINGS_SCHEMA,
  VERDICT_SCHEMA,
  type FindingBody,
  type FindingLocation,
  type Ledger,
  type LedgerFinding,
  type Report,
  type Role,
  type Verdict,
} from "./types.js";

// EN: Test-only builders and a JSON Schema subset evaluator (the project does not depend on a schema library).
// RU: Тестовые построители и вычислитель подмножества JSON Schema (проект не зависит от библиотеки схем).

export const PACKAGE_DIR = join(import.meta.dirname, "..", "..", "..");
export const TESTDATA_DIR = join(
  PACKAGE_DIR,
  "testdata",
  "verification-gates-ledger",
);
export const SCHEMA_DIR = join(PACKAGE_DIR, "src", "schema");

export const NOW = "2026-10-05T14:10:00Z";

export function readJsonFile(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

export function loadSchema(name: string): Record<string, unknown> {
  return readJsonFile(join(SCHEMA_DIR, `${name}.schema.json`)) as Record<
    string,
    unknown
  >;
}

export type FindingOverrides = Partial<Omit<FindingBody, "location">> & {
  location?: Partial<FindingLocation>;
};

/**
 * EN: A complete normalized finding; every field can be overridden.
 * RU: Полное нормализованное замечание; любое поле можно переопределить.
 */
export function makeFinding(overrides: FindingOverrides = {}): FindingBody {
  const { location, ...rest } = overrides;
  return {
    category: "sql-injection",
    rule: "CWE-89",
    title: "SQL built by string concatenation from request parameter",
    claim: "The email parameter reaches the query text unescaped.",
    trigger: "email = \"' OR '1'='1\"",
    impact: "Any caller reads every user row.",
    location: {
      file: "src/repo/user.ts",
      line_start: 42,
      line_end: 47,
      symbol: "findByEmail",
      snippet: 'db.query("SELECT * FROM users WHERE email=\'" + email + "\'")',
      ...location,
    },
    evidence: [{ ref: "src/api/user.ts:18", role: "source", note: "" }],
    severity: "high",
    confidence: 0.85,
    origin: "introduced",
    spec_ref: null,
    recommendation: "Use a parameterized query.",
    needs_decision: false,
    attack: { attacker: "unauthenticated caller", gain: "read all rows" },
    ...rest,
  };
}

/**
 * EN: Raw (not yet validated) form of a finding as a role would write it.
 * RU: Сырая (еще не проверенная) форма замечания, как ее напишет роль.
 */
export function rawFinding(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return { ...structuredClone(makeFinding()), ...overrides };
}

export function rawReport(
  role: Role = "security",
  findings: readonly Record<string, unknown>[] = [rawFinding()],
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    schema: FINDINGS_SCHEMA,
    bolt: "demo-bolt",
    round: 1,
    role,
    base_commit: "a".repeat(40),
    reviewed_tree: "b".repeat(40),
    coverage: [{ file: "src/repo/user.ts", verdict: "candidate", note: "" }],
    findings: structuredClone(findings),
  };
  if (role === "functional") {
    base["ac_verdicts"] = [
      {
        ref: "demo-story#AC-1",
        verdict: "compliant",
        evidence: ["src/repo/user.ts:40"],
      },
    ];
  }
  return { ...base, ...overrides };
}

/**
 * EN: A normalized report (the shape produced by the validators).
 * RU: Нормализованный отчет (форма, которую выдают валидаторы).
 */
export function makeReport(
  role: Role,
  findings: readonly FindingBody[],
  round = 1,
  bolt = "demo-bolt",
): Report {
  return {
    schema: FINDINGS_SCHEMA,
    bolt,
    round,
    role,
    base_commit: "a".repeat(40),
    reviewed_tree: "b".repeat(40),
    coverage: [],
    ac_verdicts: [],
    previous: [],
    findings: structuredClone([...findings]),
    unknowns: [],
  };
}

export function makeVerdict(overrides: Partial<Verdict> = {}): Verdict {
  return {
    schema: VERDICT_SCHEMA,
    bolt: "demo-bolt",
    round: 1,
    finding: "f-000000000000",
    lens: "independent",
    verdict: "confirm",
    grounds: "other",
    evidence: [{ ref: "src/repo/user.ts:42", note: "string concatenation" }],
    severity_adjustment: "none",
    rationale: "The parameter reaches the sink.",
    ...overrides,
  };
}

/**
 * EN: Ingests one round of reports built from finding overrides per role.
 * RU: Принимает один раунд отчетов, собранных из переопределений замечаний по ролям.
 */
export function ingestRound(
  ledger: Ledger,
  round: number,
  reports: Partial<Record<Role, FindingOverrides[]>>,
  failedRoles: Role[] = [],
): Ledger {
  const list = (Object.entries(reports) as [Role, FindingOverrides[]][]).map(
    ([role, findings]) =>
      makeReport(
        role,
        findings.map((f) => makeFinding(f)),
        round,
        ledger.bolt,
      ),
  );
  return applyReports(ledger, { round, reports: list, failedRoles, now: NOW })
    .ledger;
}

export function getFinding(ledger: Ledger, id: string): LedgerFinding {
  const found = ledger.findings.find((f) => f.id === id);
  if (found === undefined) {
    throw new Error(`finding ${id} not found`);
  }
  return found;
}

// ---------------------------------------------------------------------------
// EN: JSON Schema subset: $ref, type, enum, const, required, properties, items, pattern, minLength, minItems,
//     minimum, maximum, if/then/else, allOf. Unknown keywords are ignored; additional properties are allowed.
// RU: Подмножество JSON Schema: $ref, type, enum, const, required, properties, items, pattern, minLength,
//     minItems, minimum, maximum, if/then/else, allOf. Неизвестные ключевые слова игнорируются.
// ---------------------------------------------------------------------------

type Json = unknown;
type SchemaNode = Record<string, Json>;

function typeMatches(type: string, value: Json): boolean {
  switch (type) {
    case "object":
      return (
        typeof value === "object" && value !== null && !Array.isArray(value)
      );
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    default:
      return false;
  }
}

function resolveRef(root: SchemaNode, ref: string): SchemaNode {
  if (!ref.startsWith("#/")) {
    throw new Error(`unsupported $ref ${ref}`);
  }
  let node: Json = root;
  for (const part of ref.slice(2).split("/")) {
    node = (node as SchemaNode)[part];
  }
  return node as SchemaNode;
}

function check(
  root: SchemaNode,
  schemaIn: SchemaNode,
  value: Json,
  path: string,
  errors: string[],
): void {
  let schema = schemaIn;
  const ref = schema["$ref"];
  if (typeof ref === "string") {
    schema = resolveRef(root, ref);
  }
  const type = schema["type"];
  if (type !== undefined) {
    const types = Array.isArray(type) ? (type as string[]) : [type as string];
    if (!types.some((t) => typeMatches(t, value))) {
      errors.push(`${path}: expected ${types.join("|")}`);
      return;
    }
  }
  if ("const" in schema && schema["const"] !== value) {
    errors.push(`${path}: expected const`);
  }
  const enumValues = schema["enum"];
  if (Array.isArray(enumValues) && !enumValues.includes(value)) {
    errors.push(`${path}: not in enum`);
  }
  if (typeof value === "string") {
    const pattern = schema["pattern"];
    if (typeof pattern === "string" && !new RegExp(pattern, "u").test(value)) {
      errors.push(`${path}: pattern`);
    }
    const minLength = schema["minLength"];
    if (typeof minLength === "number" && value.length < minLength) {
      errors.push(`${path}: minLength`);
    }
  }
  if (typeof value === "number") {
    const minimum = schema["minimum"];
    if (typeof minimum === "number" && value < minimum) {
      errors.push(`${path}: minimum`);
    }
    const maximum = schema["maximum"];
    if (typeof maximum === "number" && value > maximum) {
      errors.push(`${path}: maximum`);
    }
  }
  if (Array.isArray(value)) {
    const minItems = schema["minItems"];
    if (typeof minItems === "number" && value.length < minItems) {
      errors.push(`${path}: minItems`);
    }
    const items = schema["items"];
    if (items !== undefined) {
      value.forEach((item, index) => {
        check(
          root,
          items as SchemaNode,
          item,
          `${path}/${String(index)}`,
          errors,
        );
      });
    }
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, Json>;
    const required = schema["required"];
    if (Array.isArray(required)) {
      for (const key of required as string[]) {
        if (!(key in record)) {
          errors.push(`${path}/${key}: required`);
        }
      }
    }
    const properties = schema["properties"] as SchemaNode | undefined;
    if (properties !== undefined) {
      for (const [key, sub] of Object.entries(properties)) {
        if (key in record) {
          check(root, sub as SchemaNode, record[key], `${path}/${key}`, errors);
        }
      }
    }
  }
  const allOf = schema["allOf"];
  if (Array.isArray(allOf)) {
    for (const sub of allOf as SchemaNode[]) {
      check(root, sub, value, path, errors);
    }
  }
  const condition = schema["if"] as SchemaNode | undefined;
  if (condition !== undefined) {
    const conditionErrors: string[] = [];
    check(root, condition, value, path, conditionErrors);
    const branch =
      conditionErrors.length === 0 ? schema["then"] : schema["else"];
    if (branch !== undefined) {
      check(root, branch as SchemaNode, value, path, errors);
    }
  }
}

export function schemaErrors(
  schema: Record<string, unknown>,
  value: Json,
): string[] {
  const errors: string[] = [];
  check(schema, schema, value, "", errors);
  return errors;
}

export function schemaAccepts(
  schema: Record<string, unknown>,
  value: Json,
): boolean {
  return schemaErrors(schema, value).length === 0;
}
