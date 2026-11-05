// EN: Role refusal of `aidlc-gate`: a process whose `AIDLC_ROLE` is non-empty and not exactly `coordinator` may not run
// EN: a human-decision command; the refusal (exit 3) happens before any state is read or written. The predicate is the
// EN: single definition of the worker role, shared by the hook (`isWorker` of `bash-rules.ts`) and `aidlc-run`.
// RU: Отказ по роли в `aidlc-gate`: процесс, у которого `AIDLC_ROLE` непуст и не равен в точности `coordinator`, не может
// RU: выполнять команду решения человека; отказ (код 3) происходит до чтения или записи состояния. Предикат - единое
// RU: определение роли рабочего, общее для хука (`isWorker` из `bash-rules.ts`) и `aidlc-run`.
import { isRecommendationRecord } from "../../autonomy/rules.js";
import { AidlcError, type AidlcErrorOptions } from "../../shared/errors.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { HUMAN_ONLY_GATE_COMMANDS } from "../../hook/types.js";

// EN: Environment variable of the role and its only value that is not a worker.
// RU: Переменная окружения роли и единственное ее значение, не означающее рабочего.
export const ROLE_VARIABLE = "AIDLC_ROLE";
export const COORDINATOR_ROLE = "coordinator";

// EN: Options that record who approved or decided; a command carrying one records a human decision.
// RU: Опции, фиксирующие, кто одобрил или решил; команда с одной из них фиксирует решение человека.
const DECISION_OPTIONS = ["approved-by", "decided-by"] as const;

/**
 * EN: A human-decision command run under the worker role; exit code 3.
 * RU: Команда решения человека, запущенная под ролью рабочего; код завершения 3.
 */
export class WorkerRoleError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("worker-role", message, { ...options, exitCode: GATE_EXIT.FAIL });
  }
}

/**
 * EN: True for a worker role value of the environment: `AIDLC_ROLE` is set, non-empty and not exactly `coordinator`
 * EN: (case and blanks count, so `Coordinator` and `coordinator ` are workers).
 * RU: True для значения роли рабочего в окружении: `AIDLC_ROLE` задан, непуст и не равен в точности `coordinator`
 * RU: (регистр и пробелы учитываются, поэтому `Coordinator` и `coordinator ` - рабочие).
 */
export function isWorkerRole(
  vars: Readonly<Record<string, string | undefined>> | undefined,
): boolean {
  const role = vars?.[ROLE_VARIABLE];
  return role !== undefined && role !== "" && role !== COORDINATOR_ROLE;
}

/**
 * EN: Text that names the role value of a refusal: the variable and its value as a JSON string.
 * RU: Текст, называющий значение роли в отказе: переменная и ее значение в виде строки JSON.
 */
export function workerRoleText(
  vars: Readonly<Record<string, string | undefined>>,
): string {
  return `${ROLE_VARIABLE}=${JSON.stringify(vars[ROLE_VARIABLE] ?? "")}`;
}

// EN: Name of the human-decision command of the resolved gate command path, else `null`.
// RU: Имя команды решения человека для разрешенного пути команды ворот, иначе `null`.
function humanDecisionName(
  command: readonly string[],
  hasOption: (name: string) => boolean,
): string | null {
  const name = command.join(" ");
  for (const entry of HUMAN_ONLY_GATE_COMMANDS) {
    const [first = "", second] = entry.split(" ");
    if (second?.startsWith("--") === true) {
      if (name === first && hasOption(second.slice(2))) {
        return entry;
      }
    } else if (name === entry) {
      return entry;
    }
  }
  const option = DECISION_OPTIONS.find((item) => hasOption(item));
  return option === undefined ? null : `${name} --${option}`;
}

/**
 * EN: Refusal reason for a gate command run by a worker, or `null` when the command may run. `command` is the resolved
 * EN: command path (`["conflict", "resolve"]`), `hasOption` tells whether an option was given.
 * RU: Причина отказа для команды ворот, запущенной рабочим, либо `null`, если команда может выполняться. `command` -
 * RU: разрешенный путь команды (`["conflict", "resolve"]`), `hasOption` сообщает, задана ли опция.
 */
export function workerRefusal(
  command: readonly string[],
  hasOption: (name: string) => boolean,
  vars: Readonly<Record<string, string | undefined>>,
  valueOf: (name: string) => string | undefined = () => undefined,
): string | null {
  if (!isWorkerRole(vars)) {
    return null;
  }
  // EN: A recommendation record (CP-A, CP-B, gate resume, procedural conflict) is not a human decision.
  // RU: Запись по рекомендации (CP-A, CP-B, возобновление ворот, процедурный конфликт) не является решением человека.
  if (isRecommendationRecord(command.join(" "), valueOf, hasOption)) {
    return null;
  }
  const human = humanDecisionName(command, hasOption);
  if (human === null) {
    return null;
  }
  return `aidlc-gate ${human} records a human decision and is refused under the worker role (${workerRoleText(vars)}); escalate through the coordinator session (aidlc-run ask)`;
}
