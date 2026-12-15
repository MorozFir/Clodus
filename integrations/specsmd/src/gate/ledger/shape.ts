// EN: A small declarative shape checker: type, enum, range and pattern checks, defaults, unknown-field dropping.
//     Issues carry JSON pointers. It is hand-written on purpose (no schema library, design D6).
// RU: Небольшой декларативный проверщик структур: типы, перечисления, диапазоны, шаблоны, значения по умолчанию,
//     отбрасывание неизвестных полей. Замечания содержат JSON-указатели. Написан вручную намеренно (без библиотек схем, D6).

export interface ShapeIssue {
  path: string;
  message: string;
}

interface Common {
  nullable?: boolean;
}

export type Shape = Common &
  (
    | {
        kind: "string";
        minLength?: number;
        pattern?: RegExp;
        values?: readonly string[];
        nullAs?: string;
      }
    | { kind: "number"; min?: number; max?: number; integer?: boolean }
    | { kind: "boolean" }
    | { kind: "array"; items: Shape; minItems?: number }
    | {
        kind: "object";
        fields: Record<string, Field>;
        // EN: Keys outside `fields` whose name matches `key` are checked with `shape` and kept; other keys are dropped.
        // RU: Ключи вне `fields`, имя которых соответствует `key`, проверяются по `shape` и сохраняются; прочие отбрасываются.
        extra?: { key: RegExp; shape: Shape };
      }
    | { kind: "literal"; value: string }
  );

export interface Field {
  shape: Shape;
  optional?: boolean;
  // EN: Value substituted when an optional field is absent; absent defaults leave the field out.
  // RU: Значение при отсутствии необязательного поля; без значения по умолчанию поле опускается.
  default?: unknown;
}

/**
 * EN: JSON pointer of a child (RFC 6901 escaping).
 * RU: JSON-указатель дочернего элемента (экранирование по RFC 6901).
 */
export function child(path: string, key: string | number): string {
  const text = String(key).replaceAll("~", "~0").replaceAll("/", "~1");
  return `${path}/${text}`;
}

export const str = (
  options: Omit<Extract<Shape, { kind: "string" }>, "kind"> = {},
): Shape => ({
  kind: "string",
  ...options,
});
export const num = (
  options: Omit<Extract<Shape, { kind: "number" }>, "kind"> = {},
): Shape => ({
  kind: "number",
  ...options,
});
export const bool: Shape = { kind: "boolean" };
export const enumOf = (
  values: readonly string[],
  options: Common = {},
): Shape => ({
  kind: "string",
  values,
  ...options,
});
export const arr = (
  items: Shape,
  options: Omit<Extract<Shape, { kind: "array" }>, "kind" | "items"> = {},
): Shape => ({
  kind: "array",
  items,
  ...options,
});
export const obj = (
  fields: Record<string, Field>,
  options: Common & { extra?: { key: RegExp; shape: Shape } } = {},
): Shape => ({
  kind: "object",
  fields,
  ...options,
});
export const lit = (value: string): Shape => ({ kind: "literal", value });
export const required = (shape: Shape): Field => ({ shape });
export const optional = (shape: Shape, fallback?: unknown): Field =>
  fallback === undefined
    ? { shape, optional: true }
    : { shape, optional: true, default: fallback };

function describe(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  return typeof value;
}

/**
 * EN: Checks `value` against `shape`; returns the normalized value (unknown fields dropped, defaults filled) or
 *     `undefined` when issues were recorded.
 * RU: Проверяет `value` по `shape`; возвращает нормализованное значение (неизвестные поля отброшены, значения по
 *     умолчанию подставлены) либо `undefined`, если записаны замечания.
 */
export function checkShape(
  shape: Shape,
  value: unknown,
  path: string,
  issues: ShapeIssue[],
): unknown {
  if (value === null && shape.nullable === true) {
    return shape.kind === "string" && shape.nullAs !== undefined
      ? shape.nullAs
      : null;
  }
  const before = issues.length;
  const fail = (message: string): unknown => {
    issues.push({ path, message });
    return undefined;
  };
  switch (shape.kind) {
    case "literal":
      return value === shape.value ? value : fail(`expected "${shape.value}"`);
    case "boolean":
      return typeof value === "boolean"
        ? value
        : fail(`expected boolean, got ${describe(value)}`);
    case "string": {
      if (typeof value !== "string") {
        return fail(`expected string, got ${describe(value)}`);
      }
      if (shape.values !== undefined && !shape.values.includes(value)) {
        return fail(`expected one of ${shape.values.join(", ")}`);
      }
      if (shape.minLength !== undefined && value.length < shape.minLength) {
        return fail(
          `expected at least ${String(shape.minLength)} character(s)`,
        );
      }
      if (shape.pattern !== undefined && !shape.pattern.test(value)) {
        return fail(`does not match ${shape.pattern.source}`);
      }
      return value;
    }
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return fail(`expected number, got ${describe(value)}`);
      }
      if (shape.integer === true && !Number.isInteger(value)) {
        return fail("expected an integer");
      }
      if (shape.min !== undefined && value < shape.min) {
        return fail(`expected a value >= ${String(shape.min)}`);
      }
      if (shape.max !== undefined && value > shape.max) {
        return fail(`expected a value <= ${String(shape.max)}`);
      }
      return value;
    }
    case "array": {
      if (!Array.isArray(value)) {
        return fail(`expected array, got ${describe(value)}`);
      }
      if (shape.minItems !== undefined && value.length < shape.minItems) {
        return fail(`expected at least ${String(shape.minItems)} item(s)`);
      }
      const items = value.map((item: unknown, index) =>
        checkShape(shape.items, item, child(path, index), issues),
      );
      return issues.length === before ? items : undefined;
    }
    case "object": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return fail(`expected object, got ${describe(value)}`);
      }
      const record = value as Record<string, unknown>;
      const result: Record<string, unknown> = {};
      for (const [key, field] of Object.entries(shape.fields)) {
        const present = Object.hasOwn(record, key) && record[key] !== undefined;
        if (!present) {
          if (field.optional !== true) {
            issues.push({
              path: child(path, key),
              message: "required field is missing",
            });
          } else if (field.default !== undefined) {
            result[key] = structuredClone(field.default);
          }
          continue;
        }
        const normalized = checkShape(
          field.shape,
          record[key],
          child(path, key),
          issues,
        );
        if (normalized !== undefined) {
          result[key] = normalized;
        }
      }
      if (shape.extra !== undefined) {
        for (const key of Object.keys(record)) {
          if (
            Object.hasOwn(shape.fields, key) ||
            record[key] === undefined ||
            !shape.extra.key.test(key)
          ) {
            continue;
          }
          const normalized = checkShape(
            shape.extra.shape,
            record[key],
            child(path, key),
            issues,
          );
          if (normalized !== undefined) {
            result[key] = normalized;
          }
        }
      }
      return issues.length === before ? result : undefined;
    }
  }
}
