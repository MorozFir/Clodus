// EN: Active verify loops of the bolts of an intent, read from `memory-bank/bolts/<bolt-id>/verification/state.json` in
// EN: the topic worktree, in the recorded worktree of the bolt or at the tip of its recorded branch.
// RU: Активные циклы проверки болтов интента, читаемые из `memory-bank/bolts/<bolt-id>/verification/state.json` в
// RU: worktree topic, в записанном worktree болта или на вершине его записанной ветки.

/**
 * EN: Raised by a body that is not implemented yet.
 * RU: Выбрасывается телом, которое еще не реализовано.
 */
export class NotImplementedError extends Error {
  constructor(message = "not implemented") {
    super(message);
    this.name = "NotImplementedError";
  }
}

/**
 * EN: A bolt whose verify loop is in a phase other than `complete` or `aborted`.
 * RU: Болт, цикл проверки которого находится в фазе, отличной от `complete` и `aborted`.
 */
export interface ActiveVerifyLoop {
  readonly bolt: string;
  readonly phase: string;
  /** EN: Where the state file was read. RU: Где был прочитан файл состояния. */
  readonly source: string;
}

/**
 * EN: The active verify loops of the bolts of `intent`; a state file that cannot be read, is not valid JSON or has an
 * EN: unknown phase is refused (exit 3) naming the file.
 * RU: Активные циклы проверки болтов интента `intent`; файл состояния, который нельзя прочитать, который не является
 * RU: корректным JSON или имеет неизвестную фазу, отклоняется (код 3) с указанием файла.
 */
export function activeVerifyLoops(
  root: string,
  intent: string,
): Promise<ActiveVerifyLoop[]> {
  return Promise.reject(
    new NotImplementedError(`activeVerifyLoops ${intent} ${root}`),
  );
}
