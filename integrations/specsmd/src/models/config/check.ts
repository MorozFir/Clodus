// EN: Shared building blocks of the configuration validators: issue helpers, key scans and the YAML reader.
// RU: Общие элементы проверки конфигурации: помощники для замечаний, обходы ключей и чтение YAML.
import { readFileSync } from "node:fs";
import { parseDocument } from "yaml";
import { ModelConfigError, type ConfigIssue } from "./errors.js";
import { isTier, TIERS, type Tier } from "./scales.js";

// EN: Allowed characters of a model id: ids later become subprocess arguments.
// RU: Допустимые символы идентификатора модели: идентификаторы позже становятся аргументами подпроцессов.
export const MODEL_ID_PATTERN: RegExp = /^[A-Za-z0-9._:/@-]+$/;

export type Issues = ConfigIssue[];
export type Json = Record<string, unknown>;

export const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** EN: Dotted child path. RU: Дочерний путь через точку. */
export const at = (path: string, key: string | number): string =>
  path === "" ? String(key) : `${path}.${String(key)}`;

/** EN: Path of an array element. RU: Путь элемента массива. */
export const atIndex = (path: string, index: number): string =>
  `${path}[${String(index)}]`;

export const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

const SECRET_KEY = /(key|token|secret|password)/i;

/** EN: Message of an enum issue with the allowed values. RU: Сообщение о значении вне перечисления с допустимыми. */
export const allowedMessage = (allowed: readonly string[]): string =>
  `must be one of: ${allowed.join(", ")}`;

export function checkEnum(
  value: unknown,
  allowed: readonly string[],
  path: string,
  issues: Issues,
): boolean {
  if (typeof value === "string" && allowed.includes(value)) {
    return true;
  }
  issues.push({ path, message: allowedMessage(allowed) });
  return false;
}

/** EN: Reports keys outside `allowed`. RU: Сообщает о ключах вне `allowed`. */
export function rejectUnknown(
  value: Json,
  allowed: readonly string[],
  path: string,
  issues: Issues,
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      issues.push({
        path: at(path, key),
        message: `unknown key; allowed keys: ${allowed.join(", ")}`,
      });
    }
  }
}

export function checkString(
  value: unknown,
  path: string,
  issues: Issues,
): value is string {
  if (typeof value === "string" && value !== "") {
    return true;
  }
  issues.push({ path, message: "must be a non-empty string" });
  return false;
}

export function checkModelId(
  value: unknown,
  path: string,
  issues: Issues,
): value is string {
  if (typeof value !== "string") {
    issues.push({ path, message: "model id must be a string" });
    return false;
  }
  if (!MODEL_ID_PATTERN.test(value)) {
    issues.push({
      path,
      message: `model id "${value}" does not match ${MODEL_ID_PATTERN.source}`,
    });
    return false;
  }
  return true;
}

/** EN: List of model ids without duplicates. RU: Список идентификаторов моделей без дубликатов. */
export function checkModelList(
  value: unknown,
  path: string,
  issues: Issues,
): value is string[] {
  if (!Array.isArray(value)) {
    issues.push({ path, message: "must be a list of model ids" });
    return false;
  }
  const seen = new Set<string>();
  let ok = true;
  for (const [index, item] of value.entries()) {
    if (!checkModelId(item, atIndex(path, index), issues)) {
      ok = false;
    } else if (seen.has(item)) {
      issues.push({
        path: atIndex(path, index),
        message: `duplicate model id "${item}"`,
      });
      ok = false;
    } else {
      seen.add(item);
    }
  }
  return ok;
}

export function checkTier(
  value: unknown,
  path: string,
  issues: Issues,
): value is Tier {
  if (isTier(value)) {
    return true;
  }
  issues.push({ path, message: allowedMessage(TIERS) });
  return false;
}

/** EN: Reports keys that could pollute prototypes, at any depth. RU: Сообщает о ключах прототипов на любой глубине. */
export function scanForbiddenKeys(
  value: unknown,
  path: string,
  issues: Issues,
): void {
  scan(value, path, issues, (key) =>
    FORBIDDEN_KEYS.has(key) ? "forbidden key" : null,
  );
}

/** EN: Reports secret-like keys at any depth; values are never read into messages. RU: Сообщает о секретоподобных ключах; значения не попадают в сообщения. */
export function scanSecretKeys(
  value: unknown,
  path: string,
  issues: Issues,
): void {
  scan(value, path, issues, (key) =>
    SECRET_KEY.test(key)
      ? "secret-like key is not allowed in this file; the value is not shown"
      : null,
  );
}

function scan(
  value: unknown,
  path: string,
  issues: Issues,
  judge: (key: string) => string | null,
): void {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      scan(item, atIndex(path, index), issues, judge);
    }
  } else if (isRecord(value)) {
    for (const [key, item] of Object.entries(value)) {
      const message = judge(key);
      if (message !== null) {
        issues.push({ path: at(path, key), message });
      }
      scan(item, at(path, key), issues, judge);
    }
  }
}

const MAX_ALIASES = 100;

/**
 * EN: Reads and parses a YAML file with the core schema: `undefined` for a missing file, a `ModelConfigError` with line
 * EN: and column for a syntax error, an unresolved tag or an alias overflow.
 * RU: Читает и разбирает файл YAML по базовой схеме: `undefined` для отсутствующего файла, `ModelConfigError` со
 * RU: строкой и столбцом для синтаксической ошибки, неизвестного тега или переполнения псевдонимов.
 */
export function readYaml(path: string): { value: unknown } | undefined {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw new ModelConfigError(
      path,
      [{ path: "", message: "cannot read the file" }],
      { cause: error },
    );
  }
  const document = parseDocument(text, {
    schema: "core",
    uniqueKeys: true,
  });
  const problem = document.errors[0] ?? document.warnings[0];
  if (problem !== undefined) {
    const position = problem.linePos?.[0];
    throw new ModelConfigError(
      path,
      [{ path: "", message: `yaml: ${problem.code}` }],
      {
        cause: problem,
        line: position?.line ?? 1,
        column: position?.col ?? 1,
      },
    );
  }
  try {
    return { value: document.toJS({ maxAliasCount: MAX_ALIASES }) as unknown };
  } catch (error) {
    throw new ModelConfigError(
      path,
      [{ path: "", message: "yaml: alias expansion limit exceeded" }],
      { cause: error, line: 1, column: 1 },
    );
  }
}
