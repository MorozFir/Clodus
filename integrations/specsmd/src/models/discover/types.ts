// EN: Shared types of model discovery: candidates, probe results and the sentinel error of the stubs.
// RU: Общие типы обнаружения моделей: кандидаты, результаты проверки и ошибка-маркер заглушек.
import type { Effort, Tier } from "../config/scales.js";
import type { EffortMap } from "../config/types.js";

/**
 * EN: Raised by a body that is not implemented yet.
 * RU: Выбрасывается телом, которое еще не реализовано.
 */
export class NotImplementedError extends Error {
  constructor(message = "not implemented") {
    super(message);
    this.name = "NotImplementedError";
  }
}

// EN: One discovered model with the tiers it serves and the effort levels it supports.
// RU: Одна обнаруженная модель с уровнями, которые она обслуживает, и поддерживаемыми уровнями усилия.
export interface Candidate {
  readonly id: string;
  readonly tiers: Tier[];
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
    "exit" | "not-installed" | "timeout" | "signal" | "output-limit";
}

export interface CandidateSet {
  readonly candidates: Candidate[];
  readonly effortMap?: EffortMap;
  readonly notes: string[];
}
