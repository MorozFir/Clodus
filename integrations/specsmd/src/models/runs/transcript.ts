// EN: Token usage of a finished subagent read from its transcript (JSONL, tolerant to unknown lines).
// RU: Расход токенов завершенного субагента по его транскрипту (JSONL, терпимый к неизвестным строкам).
import type { RunUsage } from "./types.js";

// EN: Sentinel of a stub body; the implementation replaces the stub.
// RU: Сигнальная ошибка тела-заглушки; реализация заменяет заглушку.
class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

// EN: Summed usage and the distinct models of the usage lines in order of first appearance (`<synthetic>` excluded).
// RU: Суммарный расход и различные модели строк с расходом в порядке первого появления (без `<synthetic>`).
export interface TranscriptUsage {
  readonly usage: RunUsage;
  readonly models: string[];
}

/**
 * EN: Sums `message.usage` of the assistant lines of a transcript, deduplicated by `message.id` (the last line wins).
 * EN: A missing, unreadable or usage-free transcript gives null usage.
 * RU: Суммирует `message.usage` строк ассистента транскрипта с дедупликацией по `message.id` (побеждает последняя строка).
 * RU: Отсутствующий, нечитаемый или без расхода транскрипт дает расход `null`.
 */
export function readTranscriptUsage(
  path: string | undefined,
): Promise<TranscriptUsage> {
  return Promise.reject(
    new NotImplementedError(`readTranscriptUsage/${path ?? "none"}`),
  );
}
