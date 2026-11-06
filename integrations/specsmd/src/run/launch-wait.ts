// EN: Readiness wait of an Orca worker terminal: the timeout of the wait and the failure text of a wait that timed out.
// RU: Ожидание готовности терминала рабочего Orca: тайм-аут ожидания и текст сбоя ожидания, истекшего по тайм-ауту.

// EN: Milliseconds `terminal wait --for tui-idle` waits for the agent of a new worker terminal to become idle; an agent
// EN: that starts or updates itself takes up to a few minutes.
// RU: Миллисекунды, которые `terminal wait --for tui-idle` ждет перехода агента нового терминала рабочего в простой;
// RU: агенту, который запускается или обновляется, требуется до нескольких минут.
export const WAIT_TIMEOUT_MS = 300_000;

/**
 * EN: Message of a launch whose readiness wait (`terminal wait --for tui-idle`) timed out; it names the terminal, the
 * EN: timeout and that the task was not sent.
 * RU: Сообщение запуска, у которого ожидание готовности (`terminal wait --for tui-idle`) истекло; называет терминал,
 * RU: тайм-аут и то, что задание не отправлено.
 */
export function waitTimeoutMessage(terminal: string): string {
  return `the agent in Orca terminal ${terminal} did not become ready: terminal wait --for tui-idle timed out after ${String(WAIT_TIMEOUT_MS)} ms; the task was not sent to terminal ${terminal}`;
}
