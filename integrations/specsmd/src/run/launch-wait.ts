// EN: Readiness wait of an Orca worker terminal: the failure text of a wait that timed out.
// RU: Ожидание готовности терминала рабочего Orca: текст сбоя ожидания, истекшего по тайм-ауту.
import { NotImplementedError } from "./scheduler/errors.js";

/**
 * EN: Message of a launch whose readiness wait (`terminal wait --for tui-idle`) timed out; it names the terminal.
 * RU: Сообщение запуска, у которого ожидание готовности (`terminal wait --for tui-idle`) истекло; называет терминал.
 */
export function waitTimeoutMessage(terminal: string): string {
  throw new NotImplementedError(`waitTimeoutMessage(${terminal})`);
}
