// EN: Switch of the per-action audit logs (`events.jsonl` records that are not question state, `model-runs.jsonl`).
// RU: Переключатель журналов аудита по действиям (записи `events.jsonl`, не являющиеся состоянием вопросов, и
// RU: `model-runs.jsonl`).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";

// EN: Values of the `audit_log` key of `memory-bank/execution.yaml`.
// RU: Значения ключа `audit_log` в `memory-bank/execution.yaml`.
export const AUDIT_LOG_VALUES = ["on", "off"] as const;
export type AuditLogSetting = (typeof AUDIT_LOG_VALUES)[number];

/**
 * EN: True unless `memory-bank/execution.yaml` of `root` sets `audit_log: off`. A missing or unreadable file, an
 * EN: invalid YAML or another value keeps the logs on (the validation of the key is `loadExecutionSettings`).
 * RU: True, если `memory-bank/execution.yaml` в `root` не задает `audit_log: off`. Отсутствующий или нечитаемый файл,
 * RU: неверный YAML или другое значение оставляют журналы включенными (проверка ключа - `loadExecutionSettings`).
 */
export async function auditLogEnabled(root: string): Promise<boolean> {
  try {
    const raw: unknown = parse(
      await readFile(join(root, "memory-bank", "execution.yaml"), "utf8"),
    );
    return !(
      typeof raw === "object" &&
      raw !== null &&
      (raw as Record<string, unknown>)["audit_log"] === "off"
    );
  } catch {
    return true;
  }
}

/**
 * EN: Same as `auditLogEnabled` for a file inside `<root>/memory-bank/`; a path outside `memory-bank` keeps the logs on.
 * RU: То же, что `auditLogEnabled`, для файла внутри `<root>/memory-bank/`; путь вне `memory-bank` оставляет журналы
 * RU: включенными.
 */
export async function auditLogEnabledFor(file: string): Promise<boolean> {
  const marker = "/memory-bank/";
  const at = file.lastIndexOf(marker);
  return at < 0 ? true : auditLogEnabled(file.slice(0, at));
}
