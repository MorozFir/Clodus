// EN: Handlers of `aidlc-run plan|next|state|cleanup` (`--intent`, `--json`, `--bolt`, `--set-handle`), registered by the
// EN: runner. With `--json` stdout is `{"result": ...}` with sorted keys; a failure prints
// EN: `{"error": {"exit_code": n, "message": "..."}}`. Exit codes: 0 ok, 2 usage, 3 refusal (cycle, missing bolt, kept
// EN: cleanup items), 5 configuration or corrupted state.
// RU: Обработчики `aidlc-run plan|next|state|cleanup` (`--intent`, `--json`, `--bolt`, `--set-handle`), регистрируемые
// RU: исполнителем. С `--json` stdout - `{"result": ...}` с отсортированными ключами; при сбое печатается
// RU: `{"error": {"exit_code": n, "message": "..."}}`. Коды: 0 успех, 2 использование, 3 отказ (цикл, отсутствующий
// RU: болт, сохраненные элементы очистки), 5 конфигурация или поврежденное состояние.
import { NotImplementedError } from "./errors.js";
import type { SchedulerPorts } from "./ports.js";

/**
 * EN: Context of a command: the repository root, the clock and the ports (test seam).
 * RU: Контекст команды: корень репозитория, часы и порты (точка подмены в тестах).
 */
export interface SchedulerContext {
  readonly root: string;
  readonly now?: () => Date;
  readonly ports?: Partial<SchedulerPorts>;
}

/**
 * EN: Output of a command.
 * RU: Вывод команды.
 */
export interface SchedulerCommandResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Runs `plan`, `next`, `state` or `cleanup`; an unknown subcommand or a missing `--intent` is exit 2 (stub).
 * RU: Выполняет `plan`, `next`, `state` или `cleanup`; неизвестная подкоманда или отсутствие `--intent` - код 2
 * RU: (заглушка).
 */
export function runSchedulerCommand(
  _argv: readonly string[],
  _ctx: SchedulerContext,
): Promise<SchedulerCommandResult> {
  return Promise.reject(new NotImplementedError("runSchedulerCommand"));
}
