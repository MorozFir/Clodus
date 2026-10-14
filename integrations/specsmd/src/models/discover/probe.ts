// EN: Availability probe: one minimal client call per candidate model; only status and exit code are kept.
// RU: Проверка доступности: один минимальный вызов клиента на кандидата; сохраняются только статус и код завершения.
/* eslint-disable @typescript-eslint/no-unused-vars -- EN: stub bodies ignore their parameters until the implementation. RU: тела заглушек не используют параметры до реализации. */
import { NotImplementedError, type ProbeResult } from "./types.js";

export const PROBE_TIMEOUT_MS = 60_000;
export const MODEL_PLACEHOLDER = "{model}";

/**
 * EN: The probe command with the id substituted inside the elements that hold the placeholder.
 * RU: Команда проверки с подстановкой идентификатора внутри элементов с шаблоном.
 */
export function probeArgv(_command: readonly string[], _id: string): string[] {
  throw new NotImplementedError();
}

/**
 * EN: Probes the ids one after another; never throws for a failed probe.
 * RU: Проверяет идентификаторы последовательно; неудачная проверка не бросает исключение.
 */
export function probeModels(
  _command: readonly string[],
  _ids: readonly string[],
  _options: { cwd: string },
): Promise<ProbeResult[]> {
  return Promise.reject(new NotImplementedError());
}

/**
 * EN: The value recorded in `models.<id>.probe`.
 * RU: Значение, записываемое в `models.<id>.probe`.
 */
export function probeValue(_result: ProbeResult): string {
  throw new NotImplementedError();
}
