// EN: Tiny shape checks shared by the hand-written validators of the gate files.
// RU: Небольшие проверки формы, общие для рукописных валидаторов файлов ворот.

export type Json = Record<string, unknown>;

export function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * EN: Collects issues as `path: message`.
 * RU: Собирает замечания в виде `путь: сообщение`.
 */
export class Shape {
  readonly issues: string[] = [];

  fail(path: string, message: string): void {
    this.issues.push(`${path}: ${message}`);
  }

  object(
    value: unknown,
    path: string,
    allowed: readonly string[],
  ): Json | null {
    if (!isRecord(value)) {
      this.fail(path, "must be an object");
      return null;
    }
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) {
        this.fail(`${path}.${key}`, "unknown key");
      }
    }
    return value;
  }

  required(record: Json, keys: readonly string[], path: string): void {
    for (const key of keys) {
      if (!(key in record)) {
        this.fail(`${path}.${key}`, "is required");
      }
    }
  }

  string(value: unknown, path: string, pattern?: RegExp): void {
    if (typeof value !== "string" || value === "") {
      this.fail(path, "must be a non-empty string");
    } else if (pattern !== undefined && !pattern.test(value)) {
      this.fail(path, `must match ${String(pattern)}`);
    }
  }

  integer(value: unknown, path: string, min: number): void {
    if (typeof value !== "number" || !Number.isInteger(value) || value < min) {
      this.fail(path, `must be an integer >= ${String(min)}`);
    }
  }

  oneOf(value: unknown, path: string, allowed: readonly unknown[]): void {
    if (!allowed.includes(value)) {
      this.fail(path, `must be one of ${allowed.map(String).join(", ")}`);
    }
  }

  array(
    value: unknown,
    path: string,
    each: (item: unknown, path: string) => void,
  ): void {
    if (!Array.isArray(value)) {
      this.fail(path, "must be an array");
      return;
    }
    value.forEach((item: unknown, index: number) => {
      each(item, `${path}[${String(index)}]`);
    });
  }

  strings(value: unknown, path: string): void {
    this.array(value, path, (item, itemPath) => {
      if (typeof item !== "string") {
        this.fail(itemPath, "must be a string");
      }
    });
  }
}
