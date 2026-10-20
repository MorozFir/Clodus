// EN: Execution limits: `memory-bank/execution.yaml` (schema `aidlc-execution/v1`) with defaults, free memory from
// EN: `/proc/meminfo` and the precedence of `max_parallel_refuters` over `memory-bank/verification.yaml`.
// RU: Лимиты выполнения: `memory-bank/execution.yaml` (схема `aidlc-execution/v1`) со значениями по умолчанию, свободная
// RU: память из `/proc/meminfo` и приоритет `max_parallel_refuters` над `memory-bank/verification.yaml`.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { ConfigError } from "./errors.js";
import type {
  BackendSetting,
  ExecutionLimits,
  LimitKey,
  LimitSource,
  LoadedLimits,
} from "./types.js";

/** EN: Repository-relative path of the execution settings. RU: Путь настроек выполнения относительно корня репозитория. */
export const EXECUTION_FILE = "memory-bank/execution.yaml";

/** EN: Schema id of the execution settings. RU: Идентификатор схемы настроек выполнения. */
export const EXECUTION_SCHEMA = "aidlc-execution/v1";

/**
 * EN: Defaults of every limit.
 * RU: Значения по умолчанию всех лимитов.
 */
export const DEFAULT_LIMITS: ExecutionLimits = {
  backend: "auto",
  max_parallel_bolts: 5,
  verifiers_per_bolt: 2,
  max_parallel_refuters: 4,
  min_free_memory_mb: 0,
  tests: { max_parallel_runs: 1, max_workers: 2 },
};

const BACKENDS: readonly BackendSetting[] = [
  "auto",
  "orca",
  "subagent",
  "session",
];

const TOP_KEYS = [
  "schema",
  "backend",
  "max_parallel_bolts",
  "verifiers_per_bolt",
  "max_parallel_refuters",
  "min_free_memory_mb",
  "tests",
];

const TEST_KEYS = ["max_parallel_runs", "max_workers"];

const LIMIT_KEYS: readonly LimitKey[] = [
  "backend",
  "max_parallel_bolts",
  "verifiers_per_bolt",
  "max_parallel_refuters",
  "min_free_memory_mb",
  "tests.max_parallel_runs",
  "tests.max_workers",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// EN: An integer of at least `minimum`; strings and fractions are a type error (no coercion).
// RU: Целое не меньше `minimum`; строки и дроби - ошибка типа (без приведения).
function integerAt(
  value: unknown,
  key: string,
  minimum: number,
  file: string,
): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < minimum
  ) {
    throw new ConfigError(
      `${file}: ${key} must be an integer >= ${String(minimum)}, got ${JSON.stringify(value)}`,
    );
  }
  return value;
}

/**
 * EN: Limits of the YAML `text` of `file`; absent keys take their defaults. An invalid value, a wrong type (no
 * EN: coercion) or an unknown key is a `ConfigError` (exit 5) naming the file, the key and the expected type.
 * RU: Лимиты из YAML-текста `text` файла `file`; отсутствующие ключи берут значения по умолчанию. Неверное значение,
 * RU: неверный тип (без приведения) или неизвестный ключ - `ConfigError` (код 5) с именем файла, ключа и ожидаемого
 * RU: типа.
 */
export function parseExecutionLimits(text: string, file: string): LoadedLimits {
  let document: unknown;
  try {
    document = parse(text);
  } catch (error) {
    throw new ConfigError(
      `${file}: invalid YAML: ${error instanceof Error ? (error.message.split("\n")[0] ?? "") : "unreadable"}`,
      { cause: error },
    );
  }
  if (!isRecord(document)) {
    throw new ConfigError(`${file}: the document must be a mapping`);
  }
  if (document["schema"] !== EXECUTION_SCHEMA) {
    throw new ConfigError(
      `${file}: schema must be ${EXECUTION_SCHEMA}, got ${JSON.stringify(document["schema"])}`,
    );
  }
  for (const key of Object.keys(document)) {
    if (!TOP_KEYS.includes(key)) {
      throw new ConfigError(
        `${file}: unknown key ${key}; expected one of ${TOP_KEYS.join(", ")}`,
      );
    }
  }
  const sources = Object.fromEntries(
    LIMIT_KEYS.map((key) => [key, "default"]),
  ) as Record<LimitKey, LimitSource>;
  let backend = DEFAULT_LIMITS.backend;
  let maxParallelBolts = DEFAULT_LIMITS.max_parallel_bolts;
  let verifiers = DEFAULT_LIMITS.verifiers_per_bolt;
  let refuters = DEFAULT_LIMITS.max_parallel_refuters;
  let minFree = DEFAULT_LIMITS.min_free_memory_mb;
  let runs = DEFAULT_LIMITS.tests.max_parallel_runs;
  let workers = DEFAULT_LIMITS.tests.max_workers;

  if ("backend" in document) {
    const value = document["backend"];
    if (
      typeof value !== "string" ||
      !BACKENDS.includes(value as BackendSetting)
    ) {
      throw new ConfigError(
        `${file}: backend must be one of ${BACKENDS.join("|")}, got ${JSON.stringify(value)}`,
      );
    }
    backend = value as BackendSetting;
    sources.backend = "file";
  }
  if ("max_parallel_bolts" in document) {
    maxParallelBolts = integerAt(
      document["max_parallel_bolts"],
      "max_parallel_bolts",
      1,
      file,
    );
    sources.max_parallel_bolts = "file";
  }
  if ("verifiers_per_bolt" in document) {
    verifiers = integerAt(
      document["verifiers_per_bolt"],
      "verifiers_per_bolt",
      1,
      file,
    );
    sources.verifiers_per_bolt = "file";
  }
  if ("max_parallel_refuters" in document) {
    refuters = integerAt(
      document["max_parallel_refuters"],
      "max_parallel_refuters",
      1,
      file,
    );
    sources.max_parallel_refuters = "file";
  }
  if ("min_free_memory_mb" in document) {
    minFree = integerAt(
      document["min_free_memory_mb"],
      "min_free_memory_mb",
      0,
      file,
    );
    sources.min_free_memory_mb = "file";
  }
  if ("tests" in document) {
    const tests = document["tests"];
    if (!isRecord(tests)) {
      throw new ConfigError(
        `${file}: tests must be a mapping with the keys ${TEST_KEYS.join(", ")}, got ${JSON.stringify(tests)}`,
      );
    }
    for (const key of Object.keys(tests)) {
      if (!TEST_KEYS.includes(key)) {
        throw new ConfigError(
          `${file}: unknown key tests.${key}; expected one of ${TEST_KEYS.map((item) => `tests.${item}`).join(", ")}`,
        );
      }
    }
    if ("max_parallel_runs" in tests) {
      runs = integerAt(
        tests["max_parallel_runs"],
        "tests.max_parallel_runs",
        1,
        file,
      );
      sources["tests.max_parallel_runs"] = "file";
    }
    if ("max_workers" in tests) {
      workers = integerAt(tests["max_workers"], "tests.max_workers", 1, file);
      sources["tests.max_workers"] = "file";
    }
  }
  return {
    limits: {
      backend,
      max_parallel_bolts: maxParallelBolts,
      verifiers_per_bolt: verifiers,
      max_parallel_refuters: refuters,
      min_free_memory_mb: minFree,
      tests: { max_parallel_runs: runs, max_workers: workers },
    },
    sources,
    file,
  };
}

/**
 * EN: Limits of `<root>/memory-bank/execution.yaml`; a missing file gives the defaults.
 * RU: Лимиты из `<root>/memory-bank/execution.yaml`; отсутствующий файл дает значения по умолчанию.
 */
export async function loadExecutionLimits(root: string): Promise<LoadedLimits> {
  let text: string;
  try {
    text = await readFile(join(root, EXECUTION_FILE), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {
        limits: DEFAULT_LIMITS,
        sources: Object.fromEntries(
          LIMIT_KEYS.map((key) => [key, "default"]),
        ) as Record<LimitKey, LimitSource>,
        file: EXECUTION_FILE,
      };
    }
    throw new ConfigError(
      `${EXECUTION_FILE}: cannot be read: ${error instanceof Error ? error.message : "unreadable"}`,
      { cause: error },
    );
  }
  return parseExecutionLimits(text, EXECUTION_FILE);
}

/**
 * EN: Source of `limitsFromConfig`: the limit keys of the execution settings of the runner (other keys are ignored).
 * RU: Источник `limitsFromConfig`: ключи лимитов из настроек выполнения исполнителя (прочие ключи игнорируются).
 */
export type ExecutionLimitsSource = ExecutionLimits;

/**
 * EN: The limits of a loaded execution configuration of the runner.
 * RU: Лимиты загруженной конфигурации выполнения исполнителя.
 */
export function limitsFromConfig(
  config: ExecutionLimitsSource,
): ExecutionLimits {
  return {
    backend: config.backend,
    max_parallel_bolts: config.max_parallel_bolts,
    verifiers_per_bolt: config.verifiers_per_bolt,
    max_parallel_refuters: config.max_parallel_refuters,
    min_free_memory_mb: config.min_free_memory_mb,
    tests: {
      max_parallel_runs: config.tests.max_parallel_runs,
      max_workers: config.tests.max_workers,
    },
  };
}

/**
 * EN: `MemAvailable` of a meminfo file in MB (kB / 1024, rounded down); undefined when the file or the line is missing.
 * RU: `MemAvailable` файла meminfo в МБ (kB / 1024 с округлением вниз); undefined, если нет файла или строки.
 */
export async function readMemAvailableMb(
  file = "/proc/meminfo",
): Promise<number | undefined> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    return undefined;
  }
  const match = /^MemAvailable:\s+(\d+)\s*kB\s*$/m.exec(text);
  const kilobytes = match?.[1];
  return kilobytes === undefined
    ? undefined
    : Math.floor(Number(kilobytes) / 1024);
}

/**
 * EN: `loop.max_parallel_refuters` of `memory-bank/verification.yaml` with its file.
 * RU: `loop.max_parallel_refuters` из `memory-bank/verification.yaml` с файлом.
 */
export interface VerificationRefuters {
  readonly file: string;
  readonly value: number | undefined;
}

/**
 * EN: Effective `max_parallel_refuters` and the warnings of the resolution.
 * RU: Действующее `max_parallel_refuters` и предупреждения разрешения.
 */
export interface RefutersResolution {
  readonly value: number;
  readonly warnings: readonly string[];
}

/**
 * EN: The value of `execution.yaml` wins when it is set in the file; a differing value in `verification.yaml` gives a
 * EN: warning naming both files. When `execution.yaml` does not set it, the value of `verification.yaml` applies if
 * EN: present, otherwise the default.
 * RU: Значение `execution.yaml` побеждает, если оно задано в файле; отличающееся значение в `verification.yaml` дает
 * RU: предупреждение с именами обоих файлов. Если `execution.yaml` его не задает, действует значение
 * RU: `verification.yaml` при его наличии, иначе значение по умолчанию.
 */
export function resolveRefuters(
  execution: LoadedLimits,
  verification: VerificationRefuters,
): RefutersResolution {
  const own = execution.limits.max_parallel_refuters;
  if (execution.sources.max_parallel_refuters !== "file") {
    return { value: verification.value ?? own, warnings: [] };
  }
  if (verification.value !== undefined && verification.value !== own) {
    return {
      value: own,
      warnings: [
        `max_parallel_refuters is ${String(own)} in ${execution.file} and ${String(verification.value)} in ${verification.file}; the value of ${execution.file} is used`,
      ],
    };
  }
  return { value: own, warnings: [] };
}
