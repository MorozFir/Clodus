// EN: Integration state of a bolt derived from the history of the topic branch: the newest commit reachable from the
// EN: reference ref whose `Bolt` trailer equals the bolt id exactly, or whose subject is the historical integration
// EN: subject `merge(<intent-id>): integrate bolt <bolt-id>` with the intent of the bolt.
// RU: Состояние интеграции болта, выведенное из истории ветки topic: самый новый коммит, достижимый из опорной ссылки,
// RU: у которого трейлер `Bolt` точно равен id болта, либо заголовок равен историческому заголовку интеграции
// RU: `merge(<intent-id>): integrate bolt <bolt-id>` с интентом болта.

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
 * EN: The integration commit of a bolt.
 * RU: Коммит интеграции болта.
 */
export interface Integration {
  /** EN: Full object id of the commit. RU: Полный идентификатор объекта коммита. */
  readonly commit: string;
  /** EN: True when the commit has more than one parent. RU: Истина, если у коммита больше одного родителя. */
  readonly merge: boolean;
}

/**
 * EN: The newest commit (topological order) reachable from `refs/heads/<topic>`, or from `HEAD` when that local branch
 * EN: does not exist, whose `Bolt` trailer equals `bolt` exactly or whose subject equals
 * EN: `merge(<intent>): integrate bolt <bolt>`; null when there is none. A failed history walk is refused (exit 3).
 * RU: Самый новый коммит (топологический порядок), достижимый из `refs/heads/<topic>` либо из `HEAD`, если такой
 * RU: локальной ветки нет, у которого трейлер `Bolt` точно равен `bolt` или заголовок равен
 * RU: `merge(<intent>): integrate bolt <bolt>`; null, если такого нет. Неудачный обход истории - отказ (код 3).
 */
export function integrationOf(
  root: string,
  bolt: string,
  intent: string,
  topic: string,
): Promise<Integration | null> {
  return Promise.reject(
    new NotImplementedError(`integrationOf ${bolt} ${intent} ${topic} ${root}`),
  );
}
