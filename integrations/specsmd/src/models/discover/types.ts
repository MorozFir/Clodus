// EN: Shared types of model discovery: candidates and probe results.
// RU: Общие типы обнаружения моделей: кандидаты и результаты проверки.
import type { ClientTier, Effort } from "../config/scales.js";
import type { EffortMap } from "../config/types.js";

// EN: One discovered model with the tiers it serves and the effort levels it supports.
// RU: Одна обнаруженная модель с уровнями, которые она обслуживает, и поддерживаемыми уровнями усилия.
export interface Candidate {
  readonly id: string;
  readonly tiers: ClientTier[];
  readonly effort: Effort[];
  readonly source: "list" | "docs" | "manual";
  readonly doc_url?: string;
}

export type ProbeStatus = "ok" | "failed" | "skipped";

// EN: Outcome of one availability probe: status and exit code only, never the output text.
// RU: Итог одной проверки доступности: только статус и код завершения, без текста вывода.
export interface ProbeResult {
  readonly id: string;
  readonly status: ProbeStatus;
  readonly exit_code: number | null;
  readonly reason?:
    | "exit"
    | "not-installed"
    | "spawn-error"
    | "timeout"
    | "signal"
    | "output-limit"
    | "error-event";
  // EN: Class name of the error event of a `json-events` probe; never the message text.
  // RU: Имя класса события ошибки проверки `json-events`; никогда не текст сообщения.
  readonly error_class?: string;
}

export interface CandidateSet {
  readonly candidates: Candidate[];
  readonly effortMap?: EffortMap;
  readonly notes: string[];
}
