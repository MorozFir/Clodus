// EN: Admission of `aidlc-run start <bolt>`: overlap with a started bolt that is not integrated, `max_parallel_bolts`
// EN: and the free memory threshold; `ignoreLimits` lifts the limits (not the overlap) and adds the note
// EN: `limits-ignored`.
// RU: Допуск `aidlc-run start <bolt>`: пересечение с запущенным и не интегрированным болтом, `max_parallel_bolts` и
// RU: порог свободной памяти; `ignoreLimits` снимает лимиты (но не пересечение) и добавляет заметку `limits-ignored`.
import { NotImplementedError } from "./errors.js";
import type { BoltNode, LoadedLimits, RunState } from "./types.js";

/**
 * EN: Input of `admitStart`.
 * RU: Вход `admitStart`.
 */
export interface AdmitInput {
  readonly bolt: string;
  readonly nodes: readonly BoltNode[];
  readonly state: RunState;
  readonly integrated: ReadonlySet<string>;
  readonly limits: LoadedLimits;
  readonly memAvailableMb: number | undefined;
  readonly ignoreLimits: boolean;
}

/**
 * EN: Decision of `admitStart`: on refusal (`admitted: false`, exit 3 for the runner) `reasons` use the reason format of
 * EN: `next` and `message` names the conflicting bolt and patterns; `notes` go into the run entry.
 * RU: Решение `admitStart`: при отказе (`admitted: false`, код 3 для исполнителя) `reasons` используют формат причин
 * RU: `next`, а `message` называет конфликтующий болт и шаблоны; `notes` попадают в запись запуска.
 */
export interface AdmitResult {
  readonly admitted: boolean;
  readonly reasons: readonly string[];
  readonly notes: readonly string[];
  readonly message: string;
}

/**
 * EN: Decides whether `bolt` may start now; writes nothing (stub).
 * RU: Решает, можно ли запустить `bolt` сейчас; ничего не записывает (заглушка).
 */
export function admitStart(_input: AdmitInput): AdmitResult {
  throw new NotImplementedError("admitStart");
}
