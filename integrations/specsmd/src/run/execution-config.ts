// EN: Reader of `memory-bank/execution.yaml`, of the intent setting `execution.backend` and of the personal `executor`.
// RU: Чтение `memory-bank/execution.yaml`, настройки намерения `execution.backend` и персонального `executor`.
import {
  NotImplementedError,
  type BackendSetting,
  type OrcaRequirement,
} from "./types.js";

// EN: Repository-relative path of the execution settings.
// RU: Путь настроек выполнения относительно корня репозитория.
export const EXECUTION_FILE = "memory-bank/execution.yaml";

// EN: Schema id of `memory-bank/execution.yaml`.
// RU: Идентификатор схемы `memory-bank/execution.yaml`.
export const EXECUTION_SCHEMA = "aidlc-execution/v1";

export interface ExecutionConfig {
  readonly backend: BackendSetting;
  readonly max_parallel_bolts: number;
  readonly verifiers_per_bolt: number;
  readonly max_parallel_refuters: number;
  readonly memory_threshold_mb: number | null;
  readonly test_concurrency: number;
  readonly orca_required: Readonly<Record<string, readonly OrcaRequirement[]>>;
  readonly accept_coordinator_prompts: boolean;
}

/**
 * EN: Execution settings of `root`; a missing file gives the defaults with `backend: auto` (stub).
 * RU: Настройки выполнения `root`; отсутствующий файл дает значения по умолчанию с `backend: auto` (заглушка).
 */
export function readExecutionConfig(_root: string): Promise<ExecutionConfig> {
  return Promise.reject(new NotImplementedError("readExecutionConfig"));
}

/**
 * EN: `execution.backend` of the intent frontmatter, `null` when absent; an invalid value exits 5 (stub).
 * RU: `execution.backend` из frontmatter намерения, `null`, если ключа нет; неверное значение - код 5 (заглушка).
 */
export function readIntentBackend(
  _root: string,
  _intent: string,
): Promise<BackendSetting | null> {
  return Promise.reject(new NotImplementedError("readIntentBackend"));
}

/**
 * EN: Personal `executor` of `memory-bank/model-selection.local.yaml`; `auto` and absent give `null` (stub).
 * RU: Персональный `executor` из `memory-bank/model-selection.local.yaml`; `auto` и отсутствие дают `null` (заглушка).
 */
export function readPersonalExecutor(
  _root: string,
): Promise<"orca" | "subagent" | null> {
  return Promise.reject(new NotImplementedError("readPersonalExecutor"));
}
