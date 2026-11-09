import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import policySchema from "../schema/mcp-policy.schema.json" with { type: "json" };

// EN: Repository-relative path of the reviewed MCP policy.
// RU: Путь проверенной MCP-политики относительно репозитория.
export const MCP_POLICY_PATH = "memory-bank/mcp-policy.yaml";

// EN: A policy validation error propagated to the fail-closed hook boundary.
// RU: Ошибка проверки политики, передаваемая границе хука с запретом при ошибке.
export class McpPolicyError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "McpPolicyError";
  }
}

interface PolicySchema {
  readonly type?: string;
  readonly const?: unknown;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean;
  readonly properties?: Readonly<Record<string, PolicySchema>>;
  readonly items?: PolicySchema;
  readonly minLength?: number;
}

// EN: Enforce the keywords used by the policy schema; this is deliberately scoped to its object, array and string shapes.
// RU: Проверяем ключевые слова схемы политики; проверка ограничена ее объектами, массивами и строками.
function validatePolicy(
  value: unknown,
  schema: PolicySchema,
  path: string,
): void {
  if ("const" in schema && value !== schema.const) {
    throw new McpPolicyError(`${path} must equal ${String(schema.const)}`);
  }
  if (schema.type === "object") {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new McpPolicyError(`${path} must be an object`);
    }
    const record = value as Record<string, unknown>;
    const properties = schema.properties ?? {};
    for (const key of Object.keys(record)) {
      if (
        !Object.hasOwn(properties, key) &&
        schema.additionalProperties === false
      ) {
        throw new McpPolicyError(`unknown policy key: ${path}.${key}`);
      }
    }
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(record, key)) {
        throw new McpPolicyError(`${path}.${key} is required`);
      }
    }
    for (const [key, child] of Object.entries(properties)) {
      if (Object.hasOwn(record, key))
        validatePolicy(record[key], child, `${path}.${key}`);
    }
  } else if (schema.type === "array") {
    if (!Array.isArray(value))
      throw new McpPolicyError(`${path} must be an array`);
    if (schema.items !== undefined) {
      for (const [index, item] of value.entries()) {
        validatePolicy(item, schema.items, `${path}[${String(index)}]`);
      }
    }
  } else if (schema.type === "string") {
    if (typeof value !== "string")
      throw new McpPolicyError(`${path} must be a string`);
    if (Array.from(value).length < (schema.minLength ?? 0)) {
      throw new McpPolicyError(`${path} is shorter than minLength`);
    }
  } else if (!("const" in schema)) {
    throw new McpPolicyError(`${path}: unsupported policy schema type`);
  }
}

// EN: Validate the complete document against its JSON schema before using any allowlist entry.
// RU: Проверяем весь документ по JSON-схеме до использования любой записи разрешенного списка.
export function loadMcpPolicy(root: string): readonly string[] {
  const document: unknown = parse(
    readFileSync(join(root, MCP_POLICY_PATH), "utf8"),
    { maxAliasCount: 0 },
  );
  validatePolicy(document, policySchema, "policy");
  return (document as { read_only: string[] }).read_only;
}

// EN: Only '*' is special. Match the complete name literally, preserving plain and scoped namespaces.
// RU: Специальным является только '*'. Сопоставляем полное имя буквально, сохраняя обычные и scoped-пространства имен.
export function matchesMcpPattern(name: string, pattern: string): boolean {
  const parts = pattern.split("*");
  const first = parts[0] ?? "";
  if (!name.startsWith(first)) return false;
  if (parts.length === 1) return name === first;
  let offset = first.length;
  for (const part of parts.slice(1, -1)) {
    const found = name.indexOf(part, offset);
    if (found < 0) return false;
    offset = found + part.length;
  }
  const last = parts[parts.length - 1] ?? "";
  return name.endsWith(last) && name.length - last.length >= offset;
}
