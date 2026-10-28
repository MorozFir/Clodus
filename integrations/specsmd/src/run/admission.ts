// EN: Admission of `aidlc-run start <bolt>` by the scheduler: the bolts of the intent, the loop state, the limits of
// EN: `memory-bank/execution.yaml` (runner loader through `limitsFromConfig`), the free memory and the integrated set are
// EN: given to `admitStart`; a refusal is a `RunRefusedError` (exit 3) with the scheduler message. Nothing is written.
// RU: Допуск `aidlc-run start <bolt>` планировщиком: болты интента, состояние цикла, лимиты `memory-bank/execution.yaml`
// RU: (загрузчик исполнителя через `limitsFromConfig`), свободная память и множество интегрированных болтов передаются в
// RU: `admitStart`; отказ - `RunRefusedError` (код 3) с сообщением планировщика. Ничего не записывается.
import type { SchedulerPorts } from "./scheduler/ports.js";
import type { ExecutionLimits } from "./scheduler/types.js";
import { NotImplementedError } from "./types.js";

/**
 * EN: Injectable ports of the admission: the integration check and the free memory; the scheduler defaults otherwise.
 * RU: Подставляемые порты допуска: проверка интеграции и свободная память; иначе значения планировщика по умолчанию.
 */
export type AdmissionPorts = Partial<
  Pick<SchedulerPorts, "isIntegrated" | "memAvailableMb">
>;

/**
 * EN: The bolt to admit and the coordinator root whose loop state and settings are read.
 * RU: Допускаемый болт и корень координатора, чьи состояние цикла и настройки читаются.
 */
export interface AdmissionRequest {
  readonly root: string;
  readonly intent: string;
  readonly bolt: string;
}

/**
 * EN: An admitted start: the limits snapshot of the run entry and the notes of the admission.
 * RU: Допущенный запуск: снимок лимитов для записи запуска и заметки допуска.
 */
export interface Admission {
  readonly limits: ExecutionLimits;
  readonly notes: readonly string[];
}

/**
 * EN: Asks the scheduler whether `bolt` may start now; resolves with the limits snapshot when admitted, rejects with a
 * EN: `RunRefusedError` (exit 3) whose message carries the `admitStart` message when refused. Read-only.
 * RU: Спрашивает планировщик, можно ли запустить `bolt` сейчас; при допуске возвращает снимок лимитов, при отказе
 * RU: отклоняется с `RunRefusedError` (код 3), сообщение которого содержит сообщение `admitStart`. Только чтение.
 */
export function admitRun(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _request: AdmissionRequest,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _ports: AdmissionPorts = {},
): Promise<Admission> {
  return Promise.reject(new NotImplementedError("admitRun"));
}
