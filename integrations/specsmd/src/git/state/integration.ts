import { RefusalError } from "../errors.js";
import { defaultGitRun } from "../worktree/git-run.js";
import type { GitRun } from "../worktree/types.js";

// EN: Integration state of a bolt derived from the history of the topic branch: the newest commit reachable from the
// EN: reference ref whose `Bolt` trailer equals the bolt id exactly, or whose subject is the historical integration
// EN: subject `merge(<intent-id>): integrate bolt <bolt-id>` with the intent of the bolt.
// RU: Состояние интеграции болта, выведенное из истории ветки topic: самый новый коммит, достижимый из опорной ссылки,
// RU: у которого трейлер `Bolt` точно равен id болта, либо заголовок равен историческому заголовку интеграции
// RU: `merge(<intent-id>): integrate bolt <bolt-id>` с интентом болта.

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
 * EN: Key of the trailer that names the integrated bolt.
 * RU: Ключ трейлера, который называет интегрированный болт.
 */
export const BOLT_TRAILER = "Bolt";

/**
 * EN: Key of the trailer that names the intent of the integrated bolt.
 * RU: Ключ трейлера, который называет интент интегрированного болта.
 */
export const INTENT_TRAILER = "Intent";

/**
 * EN: Subject of the integration merge of a bolt, also the historical subject recognised without trailers.
 * RU: Заголовок слияния интеграции болта, он же исторический заголовок, распознаваемый без трейлеров.
 */
export function integrationSubject(intent: string, bolt: string): string {
  return `merge(${intent}): integrate bolt ${bolt}`;
}

// EN: Separators of the log format: records end with RS, fields are split by US.
// RU: Разделители формата журнала: записи завершаются RS, поля разделяются US.
const RECORD = "\x1e";
const FIELD = "\x1f";

interface LogEntry {
  readonly commit: string;
  readonly parents: number;
  readonly subject: string;
  /** EN: Values of the `Bolt` trailers, unfolded and trimmed. RU: Значения трейлеров `Bolt`, развернутые и обрезанные. */
  readonly bolts: readonly string[];
}

// EN: Values of the trailers with the exact key `Bolt` in the output of `%(trailers:only,unfold)`.
// RU: Значения трейлеров с точным ключом `Bolt` в выводе `%(trailers:only,unfold)`.
function boltValues(trailers: string): string[] {
  const values: string[] = [];
  for (const line of trailers.split("\n")) {
    const separator = line.indexOf(":");
    if (separator <= 0) {
      continue;
    }
    if (line.slice(0, separator) === BOLT_TRAILER) {
      values.push(line.slice(separator + 1).trim());
    }
  }
  return values;
}

function parseLog(output: string): LogEntry[] {
  const entries: LogEntry[] = [];
  for (const raw of output.split(RECORD)) {
    const record = raw.replace(/^\n+/, "");
    if (record === "") {
      continue;
    }
    const [commit = "", parents = "", subject = "", trailers = ""] =
      record.split(FIELD);
    entries.push({
      commit,
      parents: parents.split(" ").filter((item) => item !== "").length,
      subject,
      bolts: boltValues(trailers),
    });
  }
  return entries;
}

/**
 * EN: The reference ref of a lookup: `refs/heads/<topic>` when that local branch exists, otherwise `HEAD`.
 * RU: Опорная ссылка поиска: `refs/heads/<topic>`, если такая локальная ветка существует, иначе `HEAD`.
 */
export async function referenceRef(
  root: string,
  topic: string,
  run: GitRun = defaultGitRun,
): Promise<string> {
  const ref = `refs/heads/${topic}`;
  const found = await run(["rev-parse", "--verify", "--quiet", ref], {
    cwd: root,
  });
  return found.status === 0 ? ref : "HEAD";
}

/**
 * EN: The history of a ref read once: every lookup of a bolt answers from the same walk.
 * RU: История ссылки, прочитанная один раз: каждый поиск болта отвечает по одному и тому же обходу.
 */
export class IntegrationHistory {
  private constructor(private readonly entries: readonly LogEntry[]) {}

  /**
   * EN: Walks the history of `ref` in topological order; a failed walk is refused (exit 3) naming the ref.
   * RU: Обходит историю `ref` в топологическом порядке; неудачный обход - отказ (код 3) с указанием ссылки.
   */
  static async read(
    root: string,
    ref: string,
    run: GitRun = defaultGitRun,
  ): Promise<IntegrationHistory> {
    const args = [
      "log",
      "--topo-order",
      `--format=%H${FIELD}%P${FIELD}%s${FIELD}%(trailers:only,unfold)${RECORD}`,
      ref,
      "--",
    ];
    const result = await run(args, { cwd: root });
    if (result.status !== 0) {
      const detail = result.stderr.trim();
      throw new RefusalError(
        `cannot walk the history of ${ref} in ${root}: git log exited with ${String(result.status)}${detail === "" ? "" : `: ${detail}`}`,
      );
    }
    return new IntegrationHistory(parseLog(result.stdout));
  }

  /**
   * EN: The newest commit whose `Bolt` trailer equals `bolt` or whose subject is the integration subject of `bolt`
   * EN: with `intent`; null when there is none.
   * RU: Самый новый коммит, у которого трейлер `Bolt` равен `bolt` или заголовок равен заголовку интеграции `bolt` с
   * RU: `intent`; null, если такого нет.
   */
  find(bolt: string, intent: string): Integration | null {
    const subject = integrationSubject(intent, bolt);
    for (const entry of this.entries) {
      if (entry.bolts.includes(bolt) || entry.subject === subject) {
        return { commit: entry.commit, merge: entry.parents > 1 };
      }
    }
    return null;
  }
}

/**
 * EN: The newest commit (topological order) reachable from `refs/heads/<topic>`, or from `HEAD` when that local branch
 * EN: does not exist, whose `Bolt` trailer equals `bolt` exactly or whose subject equals
 * EN: `merge(<intent>): integrate bolt <bolt>`; null when there is none. A failed history walk is refused (exit 3).
 * RU: Самый новый коммит (топологический порядок), достижимый из `refs/heads/<topic>` либо из `HEAD`, если такой
 * RU: локальной ветки нет, у которого трейлер `Bolt` точно равен `bolt` или заголовок равен
 * RU: `merge(<intent>): integrate bolt <bolt>`; null, если такого нет. Неудачный обход истории - отказ (код 3).
 */
export async function integrationOf(
  root: string,
  bolt: string,
  intent: string,
  topic: string,
): Promise<Integration | null> {
  const history = await IntegrationHistory.read(
    root,
    await referenceRef(root, topic),
  );
  return history.find(bolt, intent);
}
