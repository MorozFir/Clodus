// EN: Handlers of `aidlc-run ask`, `aidlc-run inbox` and `aidlc-run answer`; `argv[0]` names the command.
// RU: Обработчики `aidlc-run ask`, `aidlc-run inbox` и `aidlc-run answer`; `argv[0]` называет команду.
import { NotImplementedError } from "./types.js";

export interface QuestionsContext {
  // EN: Work tree the command runs in (coordinator or bolt work tree).
  // RU: Рабочее дерево, в котором выполняется команда (координатора или болта).
  readonly root: string;
  // EN: Current time; the clock when absent.
  // RU: Текущее время; системные часы, если не задано.
  readonly now?: () => Date;
  // EN: Process environment; `process.env` when absent.
  // RU: Окружение процесса; `process.env`, если не задано.
  readonly env?: Readonly<Record<string, string | undefined>>;
  // EN: Current directory; `root` when absent.
  // RU: Текущий каталог; `root`, если не задан.
  readonly cwd?: string;
}

export interface QuestionsResult {
  // EN: 0 ok, 1 internal or transport, 2 usage, 3 refused or pending, 5 configuration.
  // RU: 0 успех, 1 внутренняя ошибка или транспорт, 2 использование, 3 отказ или ожидание, 5 конфигурация.
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Runs one of `ask`, `inbox`, `answer` and returns its exit code and output.
 * RU: Выполняет одну из команд `ask`, `inbox`, `answer` и возвращает код завершения и вывод.
 */
export const runQuestionsCommand: (
  argv: readonly string[],
  ctx: QuestionsContext,
) => Promise<QuestionsResult> = () =>
  Promise.reject(new NotImplementedError("runQuestionsCommand"));
