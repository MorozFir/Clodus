// EN: Execution limits: `memory-bank/execution.yaml` (schema `aidlc-execution/v1`) with defaults, free memory from
// EN: `/proc/meminfo` and the precedence of `max_parallel_refuters` over `memory-bank/verification.yaml`.
// RU: Лимиты выполнения: `memory-bank/execution.yaml` (схема `aidlc-execution/v1`) со значениями по умолчанию, свободная
// RU: память из `/proc/meminfo` и приоритет `max_parallel_refuters` над `memory-bank/verification.yaml`.
import { NotImplementedError } from "./errors.js";
import type { ExecutionLimits, LoadedLimits } from "./types.js";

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

/**
 * EN: Limits of the YAML `text` of `file`; absent keys take their defaults. An invalid value, a wrong type (no
 * EN: coercion) or an unknown key is a `ConfigError` (exit 5) naming the file, the key and the expected type (stub).
 * RU: Лимиты из YAML-текста `text` файла `file`; отсутствующие ключи берут значения по умолчанию. Неверное значение,
 * RU: неверный тип (без приведения) или неизвестный ключ - `ConfigError` (код 5) с именем файла, ключа и ожидаемого
 * RU: типа (заглушка).
 */
export function parseExecutionLimits(
  _text: string,
  _file: string,
): LoadedLimits {
  throw new NotImplementedError("parseExecutionLimits");
}

/**
 * EN: Limits of `<root>/memory-bank/execution.yaml`; a missing file gives the defaults (stub).
 * RU: Лимиты из `<root>/memory-bank/execution.yaml`; отсутствующий файл дает значения по умолчанию (заглушка).
 */
export function loadExecutionLimits(_root: string): Promise<LoadedLimits> {
  return Promise.reject(new NotImplementedError("loadExecutionLimits"));
}

/**
 * EN: Source of `limitsFromConfig`: the limit keys of the execution settings of the runner (other keys are ignored).
 * RU: Источник `limitsFromConfig`: ключи лимитов из настроек выполнения исполнителя (прочие ключи игнорируются).
 */
export type ExecutionLimitsSource = ExecutionLimits;

/**
 * EN: The limits of a loaded execution configuration of the runner (stub).
 * RU: Лимиты загруженной конфигурации выполнения исполнителя (заглушка).
 */
export function limitsFromConfig(
  _config: ExecutionLimitsSource,
): ExecutionLimits {
  throw new NotImplementedError("limitsFromConfig");
}

/**
 * EN: `MemAvailable` of a meminfo file in MB (kB / 1024, rounded down); undefined when the file or the line is missing
 * EN: (stub).
 * RU: `MemAvailable` файла meminfo в МБ (kB / 1024 с округлением вниз); undefined, если нет файла или строки (заглушка).
 */
export function readMemAvailableMb(
  _file = "/proc/meminfo",
): Promise<number | undefined> {
  return Promise.reject(new NotImplementedError("readMemAvailableMb"));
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
 * EN: warning naming both files (stub).
 * RU: Значение `execution.yaml` побеждает, если оно задано в файле; отличающееся значение в `verification.yaml` дает
 * RU: предупреждение с именами обоих файлов (заглушка).
 */
export function resolveRefuters(
  _execution: LoadedLimits,
  _verification: VerificationRefuters,
): RefutersResolution {
  throw new NotImplementedError("resolveRefuters");
}
