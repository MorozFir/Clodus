// EN: Handlers of `aidlc-run autonomy` and `aidlc-run decide-allowed`; the runner writes the result and exits.
// RU: Обработчики `aidlc-run autonomy` и `aidlc-run decide-allowed`; исполнитель выводит результат и завершается.
import { NotImplementedError } from "./errors.js";

export interface AutonomyIo {
  // EN: Repository work tree root (coordinator worktree).
  // RU: Корень рабочего дерева репозитория (рабочее дерево координатора).
  readonly root: string;
  // EN: Seconds-precision ISO time; the current time when absent.
  // RU: Время ISO с точностью до секунд; текущее время, если не задано.
  readonly now?: () => string;
}

export interface CommandResult {
  // EN: 0 ok, 1 internal, 2 usage, 3 refused, 5 config.
  // RU: 0 успех, 1 внутренняя ошибка, 2 использование, 3 отказ, 5 конфигурация.
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: `aidlc-run autonomy get|set ...`; `argv` is what follows `autonomy`.
 * RU: `aidlc-run autonomy get|set ...`; `argv` - аргументы после `autonomy`.
 */
export function runAutonomyCommand(
  argv: readonly string[],
  io: AutonomyIo,
): Promise<CommandResult> {
  return Promise.reject(
    new NotImplementedError(`autonomy ${argv.join(" ")} in ${io.root}`),
  );
}

/**
 * EN: `aidlc-run decide-allowed ...`; `argv` is what follows `decide-allowed`.
 * RU: `aidlc-run decide-allowed ...`; `argv` - аргументы после `decide-allowed`.
 */
export function runDecideAllowedCommand(
  argv: readonly string[],
  io: AutonomyIo,
): Promise<CommandResult> {
  return Promise.reject(
    new NotImplementedError(`decide-allowed ${argv.join(" ")} in ${io.root}`),
  );
}
