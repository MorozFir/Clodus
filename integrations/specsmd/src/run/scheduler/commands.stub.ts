// EN: Commands of the scheduler bolt (`plan`, `next`, `state`, `cleanup`), not implemented yet: exit 1 with
// EN: `aidlc-run <command>: not implemented (unit bolt-execution)`.
// RU: Команды болта планировщика (`plan`, `next`, `state`, `cleanup`), пока не реализованы: код 1 с
// RU: `aidlc-run <command>: not implemented (unit bolt-execution)`.

// EN: Commands this seam answers, in help order.
// RU: Команды, на которые отвечает этот шов, в порядке справки.
export const SCHEDULER_COMMANDS = ["plan", "next", "state", "cleanup"] as const;

export interface SchedulerContext {
  readonly root: string;
  readonly now?: () => Date;
}

export interface SchedulerResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Runs a scheduler command; `argv` starts with the command name. Not implemented yet: exit 1 naming the unit.
 * RU: Выполняет команду планировщика; `argv` начинается с имени команды. Пока не реализовано: код 1 с именем модуля.
 */
export function runSchedulerCommand(
  argv: string[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: seam parameter of the later unit; RU: параметр шва для будущего модуля
  _ctx: SchedulerContext,
): Promise<SchedulerResult> {
  const command = argv[0] ?? "<command>";
  return Promise.resolve({
    exitCode: 1,
    stdout: "",
    stderr: `aidlc-run ${command}: not implemented (unit bolt-execution)\n`,
  });
}
