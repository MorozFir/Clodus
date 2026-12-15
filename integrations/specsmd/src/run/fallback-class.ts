// EN: Classifier of the end of a worker on a free client: a pure function over the end state and the last output, plus the
// EN: run-note helpers that mark a free run and a fallback run.
// RU: Классификатор завершения рабочего на бесплатном клиенте: чистая функция над состоянием завершения и последним
// RU: выводом, а также помощники примечаний запуска, помечающие бесплатный запуск и запуск-фолбэк.

import { fallbackSource } from "../models/runs/usage.js";

export { fallbackSource };

// EN: Classes of an end: a limit error, an availability error, or anything else (no fallback).
// RU: Классы завершения: ошибка лимита, ошибка доступности или иное (без фолбэка).
export const END_CLASSES = ["limit", "availability", "other"] as const;
export type EndClass = (typeof END_CLASSES)[number];

// EN: Worker end as the coordinator observes it.
// RU: Завершение рабочего в том виде, как его наблюдает координатор.
export interface WorkerEnd {
  readonly state: "failed" | "completed";
  // EN: Last output of the worker: JSON event lines of `opencode run --format json`, possibly with other text.
  // RU: Последний вывод рабочего: строки событий JSON `opencode run --format json`, возможно с прочим текстом.
  readonly output: string;
}

export interface EndVerdict {
  readonly class: EndClass;
  // EN: Type of the deciding error event, or `null` for class `other` without an error event.
  // RU: Тип решающего события ошибки или `null` для класса `other` без события ошибки.
  readonly type: string | null;
}

// EN: Class table: the first row whose pattern matches the error type or message decides; HTTP 429 is a limit by status.
// EN: Words are matched on word boundaries, so `generate` or `migrate` never match `rate`.
// RU: Таблица классов: решает первая строка, образец которой совпал с типом или сообщением ошибки; HTTP 429 - лимит по
// RU: статусу. Слова сопоставляются по границам слов, поэтому `generate` и `migrate` не совпадают с `rate`.
export const CLASS_PATTERNS: readonly {
  readonly class: Exclude<EndClass, "other">;
  readonly pattern: RegExp;
}[] = [
  {
    class: "limit",
    pattern:
      /\b(rate|ratelimit\w*|quota\w*|limits?|too[\s_-]+many[\s_-]+requests|429)\b/i,
  },
  {
    class: "availability",
    pattern:
      /\b(no[-_ ]route|unavailable|not[\s_-]+available|not[\s_-]+found|unreachable|econnrefused|econnreset|enotfound|etimedout|connection[\s_-]+(refused|reset|closed)|service[\s_-]+unavailable|fetch[\s_-]+failed|50[234])\b/i,
  },
];

const MAX_DEPTH = 3;

interface ErrorEvent {
  readonly type: string;
  readonly message: string;
  readonly status: number | null;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const statusOf = (...places: readonly unknown[]): number | null => {
  for (const place of places) {
    if (isObject(place)) {
      for (const key of ["status", "statusCode", "status_code"]) {
        const value = place[key];
        if (typeof value === "number" && Number.isInteger(value)) {
          return value;
        }
      }
    }
  }
  return null;
};

// EN: Error events found in a text: every JSON line, and the JSON lines inside string values (an envelope of a reader).
// RU: События ошибок в тексте: каждая строка JSON и строки JSON внутри строковых значений (оболочка читателя).
function collectEvents(text: string, depth: number, into: ErrorEvent[]): void {
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      continue;
    }
    walk(parsed, depth, into);
  }
}

function walk(value: unknown, depth: number, into: ErrorEvent[]): void {
  if (Array.isArray(value)) {
    value.forEach((item: unknown) => {
      walk(item, depth, into);
    });
    return;
  }
  if (typeof value === "string") {
    if (depth < MAX_DEPTH && value.includes("{")) {
      collectEvents(value, depth + 1, into);
    }
    return;
  }
  if (!isObject(value)) {
    return;
  }
  const detail = value["error"];
  if (value["type"] === "error" && isObject(detail)) {
    into.push({
      type: typeof detail["type"] === "string" ? detail["type"] : "",
      message: typeof detail["message"] === "string" ? detail["message"] : "",
      status: statusOf(detail, detail["data"], value),
    });
    return;
  }
  Object.values(value).forEach((item) => {
    walk(item, depth, into);
  });
}

function classOf(event: ErrorEvent): EndClass {
  if (event.status === 429) {
    return "limit";
  }
  const text = `${event.type} ${event.message}`;
  for (const row of CLASS_PATTERNS) {
    if (row.pattern.test(text)) {
      return row.class;
    }
  }
  return "other";
}

/**
 * EN: Class of the end of a worker: only a failed end with a structured error event (`{"type":"error","error":{...}}`)
 * EN: can be `limit` or `availability`; plain output, a completed end and a failed end without such an event are
 * EN: `other`. The last error event decides.
 * RU: Класс завершения рабочего: `limit` или `availability` возможны только для завершения с ошибкой и структурным
 * RU: событием ошибки (`{"type":"error","error":{...}}`); обычный вывод, успешное завершение и завершение с ошибкой без
 * RU: такого события - `other`. Решает последнее событие ошибки.
 */
export function classifyEnd(end: WorkerEnd): EndVerdict {
  if (end.state !== "failed") {
    return { class: "other", type: null };
  }
  const events: ErrorEvent[] = [];
  collectEvents(end.output, 0, events);
  const last = events.at(-1);
  return last === undefined
    ? { class: "other", type: null }
    : { class: classOf(last), type: last.type === "" ? null : last.type };
}

// EN: Client of free routing and the run notes that mark a free run and a fallback run.
// RU: Клиент бесплатной маршрутизации и примечания запуска, помечающие бесплатный запуск и запуск-фолбэк.
export const FREE_RUN_NOTE = "free-routed";
export const FALLBACK_FROM_PREFIX = "fallback_from:";
export const FALLBACK_REASON_PREFIX = "fallback_reason:";

/**
 * EN: Value of the first note with `prefix`, or `undefined`.
 * RU: Значение первого примечания с `prefix` или `undefined`.
 */
export function noteValue(
  notes: readonly string[],
  prefix: string,
): string | undefined {
  return notes.find((note) => note.startsWith(prefix))?.slice(prefix.length);
}

/**
 * EN: True for a run started on the free client (its notes carry the mark, or its model is an `opencode/` id).
 * RU: True для запуска на бесплатном клиенте (в его примечаниях есть метка или модель - идентификатор `opencode/`).
 */
export function isFreeRun(run: {
  readonly model: string;
  readonly notes: readonly string[];
}): boolean {
  return run.notes.includes(FREE_RUN_NOTE) || run.model.startsWith("opencode/");
}
