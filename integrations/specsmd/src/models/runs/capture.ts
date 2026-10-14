// EN: Usage capture of a finished `aidlc-*` subagent for the stop hook (decision D7).
// RU: Захват расхода завершенного субагента `aidlc-*` для хука остановки (решение D7).
import type { RunRecord, Outcome } from "./types.js";

// EN: Sentinel of a stub body; the implementation replaces the stub.
// RU: Сигнальная ошибка тела-заглушки; реализация заменяет заглушку.
class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

// EN: Agent type -> stage key `verify.<role>`.
// RU: Тип агента -> ключ стадии `verify.<роль>`.
export const STAGE_OF_AGENT_TYPE: Readonly<Record<string, string>> = {};

export interface CaptureOptions {
  readonly root: string;
  readonly bolt: string;
  readonly agentType: string;
  readonly transcriptPath?: string;
  readonly outcome: Outcome;
  readonly now: () => string;
}

/**
 * EN: Appends the run record of a finished subagent to the log of the bolt; `null` for an unknown agent type.
 * RU: Добавляет запись запуска завершенного субагента в журнал болта; `null` для неизвестного типа агента.
 */
export function captureSubagentUsage(
  options: CaptureOptions,
): Promise<RunRecord | null> {
  return Promise.reject(
    new NotImplementedError(`captureSubagentUsage/${options.agentType}`),
  );
}
