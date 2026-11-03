// EN: Admission of `aidlc-run start <bolt>` by the scheduler: the bolts of the intent, the loop state, the limits of
// EN: `memory-bank/execution.yaml` (runner loader through `limitsFromConfig`), the free memory and the integrated set are
// EN: given to `admitStart`; a refusal is a `RunRefusedError` (exit 3) with the scheduler message. Nothing is written.
// RU: Допуск `aidlc-run start <bolt>` планировщиком: болты интента, состояние цикла, лимиты `memory-bank/execution.yaml`
// RU: (загрузчик исполнителя через `limitsFromConfig`), свободная память и множество интегрированных болтов передаются в
// RU: `admitStart`; отказ - `RunRefusedError` (код 3) с сообщением планировщика. Ничего не записывается.
import { admitStart } from "./scheduler/admit.js";
import { integratedSet } from "./scheduler/commands.js";
import { readIntentBolts } from "./scheduler/dag.js";
import { loadExecutionLimits } from "./scheduler/limits.js";
import { resolvePorts, type SchedulerPorts } from "./scheduler/ports.js";
import { readRunState } from "./scheduler/state.js";
import type { ExecutionLimits, RunState } from "./scheduler/types.js";
import { RunRefusedError } from "./types.js";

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
 * EN: `RunRefusedError` (exit 3) whose message carries the `admitStart` message when refused. Read-only. `state` is the
 * EN: loop state read by the caller under the run-state lock (`recordRun` with an admission callback); without it the
 * EN: state is read here, which is a preliminary check only.
 * RU: Спрашивает планировщик, можно ли запустить `bolt` сейчас; при допуске возвращает снимок лимитов, при отказе
 * RU: отклоняется с `RunRefusedError` (код 3), сообщение которого содержит сообщение `admitStart`. Только чтение.
 * RU: `state` - состояние цикла, прочитанное вызывающим под блокировкой состояния запусков (`recordRun` с функцией
 * RU: допуска); без него состояние читается здесь, и это лишь предварительная проверка.
 */
export async function admitRun(
  request: AdmissionRequest,
  ports: AdmissionPorts = {},
  given?: RunState,
): Promise<Admission> {
  const { root, intent, bolt } = request;
  const resolved = resolvePorts(ports);
  const nodes = await readIntentBolts(root, intent);
  const loaded = await loadExecutionLimits(root);
  const state = given ?? (await readRunState(root, intent));
  const integrated = await integratedSet(root, intent, nodes, resolved, true);
  // EN: The free memory is read only when a threshold applies, as in `aidlc-run next`.
  // RU: Свободная память читается, только когда действует порог, как в `aidlc-run next`.
  const memAvailableMb =
    loaded.limits.min_free_memory_mb > 0
      ? await resolved.memAvailableMb()
      : undefined;
  const decision = admitStart({
    bolt,
    nodes,
    state,
    integrated,
    limits: loaded,
    memAvailableMb,
    ignoreLimits: false,
  });
  if (!decision.admitted) {
    throw new RunRefusedError(decision.message);
  }
  return { limits: loaded.limits, notes: decision.notes };
}
