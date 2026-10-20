// EN: Backend selection by the ordered decision table (`research/backend-decision-table.md`), rows 1-5 and 10-14.
// RU: Выбор бэкенда по упорядоченной таблице решений (`research/backend-decision-table.md`), строки 1-5 и 10-14.
import {
  NotImplementedError,
  type Backend,
  type BackendSetting,
  type OrcaProbeResult,
  type OrcaRequirement,
  type RuleId,
} from "./types.js";

export interface SelectionBolt {
  readonly id: string;
  readonly type: string;
  readonly avgComplexity: number | null;
  readonly storiesCount: number;
}

export interface SelectionInputs {
  // EN: `--backend`, `null` when absent.
  // RU: `--backend`, `null`, если флага нет.
  readonly flag: Backend | null;
  // EN: `execution.backend` of the intent, `null` when unset.
  // RU: `execution.backend` намерения, `null`, если не задан.
  readonly intentSetting: BackendSetting | null;
  // EN: Personal `executor` (`auto` is `null`).
  // RU: Персональный `executor` (`auto` - это `null`).
  readonly personal: "orca" | "subagent" | null;
  // EN: `backend` of `memory-bank/execution.yaml`; a missing file is `auto`.
  // RU: `backend` из `memory-bank/execution.yaml`; отсутствующий файл - `auto`.
  readonly projectSetting: BackendSetting;
  // EN: Client of the `construction.worker` assignment.
  // RU: Клиент назначения `construction.worker`.
  readonly client: string;
  readonly bolt: SelectionBolt;
  readonly orcaRequired: readonly OrcaRequirement[];
  // EN: `--coordinator-mode`, `null` when unknown.
  // RU: `--coordinator-mode`, `null`, если неизвестен.
  readonly coordinatorMode: string | null;
  readonly acceptCoordinatorPrompts: boolean;
}

export interface Selection {
  readonly backend: Backend;
  readonly rule: RuleId;
  readonly notes: readonly string[];
}

/**
 * EN: First matching row of the table; `probe` runs at most once; a refusal is a `RunRefusedError` (stub).
 * RU: Первая подходящая строка таблицы; `probe` выполняется не более одного раза; отказ - `RunRefusedError` (заглушка).
 */
export function selectBackend(
  _inputs: SelectionInputs,
  _probe: () => Promise<OrcaProbeResult>,
): Promise<Selection> {
  return Promise.reject(new NotImplementedError("selectBackend"));
}
