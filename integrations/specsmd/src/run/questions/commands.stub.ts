// EN: Commands of the unit human-interface (`ask`, `inbox`, `answer`), not implemented yet: exit 1 with
// EN: `aidlc-run <command>: not implemented (unit human-interface)`.
// RU: Команды модуля human-interface (`ask`, `inbox`, `answer`), пока не реализованы: код 1 с
// RU: `aidlc-run <command>: not implemented (unit human-interface)`.

// EN: Commands this seam answers, in help order.
// RU: Команды, на которые отвечает этот шов, в порядке справки.
export const QUESTION_COMMANDS = ["ask", "inbox", "answer"] as const;

export interface QuestionsContext {
  readonly root: string;
  readonly now?: () => Date;
}

export interface QuestionsResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Runs a question command; `argv` starts with the command name. Not implemented yet: exit 1 naming the unit.
 * RU: Выполняет команду вопросов; `argv` начинается с имени команды. Пока не реализовано: код 1 с именем модуля.
 */
export function runQuestionsCommand(
  argv: string[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: seam parameter of the later unit; RU: параметр шва для будущего модуля
  _ctx: QuestionsContext,
): Promise<QuestionsResult> {
  const command = argv[0] ?? "<command>";
  return Promise.resolve({
    exitCode: 1,
    stdout: "",
    stderr: `aidlc-run ${command}: not implemented (unit human-interface)\n`,
  });
}
