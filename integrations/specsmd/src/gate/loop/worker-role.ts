// EN: Role refusal of `aidlc-gate`: a process whose `AIDLC_ROLE` is non-empty and not exactly `coordinator` may not run
// EN: a human-decision command; the refusal (exit 3) happens before any state is read or written.
// RU: Отказ по роли в `aidlc-gate`: процесс, у которого `AIDLC_ROLE` непуст и не равен в точности `coordinator`, не может
// RU: выполнять команду решения человека; отказ (код 3) происходит до чтения или записи состояния.
/* eslint-disable @typescript-eslint/no-unused-vars -- EN: stub parameters; RU: параметры заглушки */
import { NotImplementedError } from "../../metrics/types.js";

/**
 * EN: True for a worker role value of the environment (stub).
 * RU: True для значения роли рабочего в окружении (заглушка).
 */
export function isWorkerRole(
  _vars: Readonly<Record<string, string | undefined>>,
): boolean {
  throw new NotImplementedError("isWorkerRole");
}

/**
 * EN: Refusal reason for a gate command run by a worker, or `null` when the command may run (stub).
 * RU: Причина отказа для команды ворот, запущенной рабочим, либо `null`, если команда может выполняться (заглушка).
 */
export function workerRefusal(
  _command: readonly string[],
  _hasOption: (name: string) => boolean,
  _vars: Readonly<Record<string, string | undefined>>,
): string | null {
  throw new NotImplementedError("workerRefusal");
}
