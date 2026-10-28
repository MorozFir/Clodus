// EN: Execution limits: `memory-bank/execution.yaml` (schema `aidlc-execution/v1`) read by the one loader of the runner
// EN: (`loadExecutionSettings`, one schema), free memory from `/proc/meminfo` and the precedence of
// EN: `max_parallel_refuters` over `memory-bank/verification.yaml`.
// RU: Лимиты выполнения: `memory-bank/execution.yaml` (схема `aidlc-execution/v1`), читаемый единственным загрузчиком
// RU: исполнителя (`loadExecutionSettings`, одна схема), свободная память из `/proc/meminfo` и приоритет
// RU: `max_parallel_refuters` над `memory-bank/verification.yaml`.
import { readFile } from "node:fs/promises";
import {
  EXECUTION_FILE,
  EXECUTION_SCHEMA,
  loadExecutionSettings,
} from "../execution-config.js";
import type {
  ExecutionLimits,
  LimitKey,
  LimitSource,
  LoadedLimits,
} from "./types.js";

export { EXECUTION_FILE, EXECUTION_SCHEMA };

/**
 * EN: A fixed valid `ExecutionLimits` value for the fixtures of the scheduler tests; it is not read by the loader,
 * EN: whose defaults are set in `execution-config.ts`.
 * RU: Фиксированное корректное значение `ExecutionLimits` для фикстур тестов планировщика; загрузчик его не читает,
 * RU: его значения по умолчанию заданы в `execution-config.ts`.
 */
export const DEFAULT_LIMITS: ExecutionLimits = {
  backend: "auto",
  max_parallel_bolts: 5,
  verifiers_per_bolt: 2,
  max_parallel_refuters: 4,
  min_free_memory_mb: 0,
  tests: { max_parallel_runs: 1, max_workers: 2 },
};

const LIMIT_KEYS: readonly LimitKey[] = [
  "backend",
  "max_parallel_bolts",
  "verifiers_per_bolt",
  "max_parallel_refuters",
  "min_free_memory_mb",
  "tests.max_parallel_runs",
  "tests.max_workers",
];

/**
 * EN: Limits of `<root>/memory-bank/execution.yaml` from `loadExecutionConfig` of the runner through `limitsFromConfig`,
 * EN: with the source of every value; a missing file gives the defaults and an invalid file the `RunConfigError` of the
 * EN: runner loader (exit 5), reported once.
 * RU: Лимиты из `<root>/memory-bank/execution.yaml` по `loadExecutionConfig` исполнителя через `limitsFromConfig` с
 * RU: источником каждого значения; отсутствующий файл дает значения по умолчанию, неверный файл - `RunConfigError`
 * RU: загрузчика исполнителя (код 5), сообщаемый один раз.
 */
export async function loadExecutionLimits(root: string): Promise<LoadedLimits> {
  const { config, given } = await loadExecutionSettings(root);
  return {
    limits: limitsFromConfig(config),
    sources: Object.fromEntries(
      LIMIT_KEYS.map((key): [LimitKey, LimitSource] => [
        key,
        given.has(key) ? "file" : "default",
      ]),
    ) as Record<LimitKey, LimitSource>,
    file: EXECUTION_FILE,
  };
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
