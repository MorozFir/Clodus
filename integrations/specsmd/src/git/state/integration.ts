import { RefusalError } from "../errors.js";
import { defaultGitRun } from "../worktree/git-run.js";
import type { GitRun, GitRunResult } from "../worktree/types.js";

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

// EN: Field separator of the log format: NUL, the one byte that git does not keep in commit text, so no subject or
// EN: trailer can shift the fields of a record. Every record has `FIELDS` fields, each ended by NUL, and git ends the
// EN: record with a newline.
// RU: Разделитель полей формата журнала: NUL, единственный байт, который git не сохраняет в тексте коммита, поэтому
// RU: ни заголовок, ни трейлер не сдвигают поля записи. В каждой записи `FIELDS` полей, каждое завершается NUL, а git
// RU: завершает запись переводом строки.
const FIELD = "\0";
const FIELDS = 4;
const OBJECT_ID = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;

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

// EN: Entries of the log output; a record whose commit or parents are not full object ids is refused (exit 3), so a
// EN: malformed output never yields an integration.
// RU: Записи вывода журнала; запись, у которой коммит или родители не являются полными идентификаторами объектов,
// RU: отклоняется (код 3), поэтому неверный вывод никогда не дает интеграцию.
function parseLog(output: string, ref: string): LogEntry[] {
  const fields = output.split(FIELD);
  const entries: LogEntry[] = [];
  for (let index = 0; index + FIELDS <= fields.length; index += FIELDS) {
    const commit = (fields[index] ?? "").replace(/^\n+/, "");
    const parents = (fields[index + 1] ?? "")
      .split(" ")
      .filter((item) => item !== "");
    if (
      !OBJECT_ID.test(commit) ||
      !parents.every((parent) => OBJECT_ID.test(parent))
    ) {
      throw new RefusalError(
        `cannot read the history of ${ref}: git log printed a record without a valid commit id near ${JSON.stringify(commit.slice(0, 80))}`,
      );
    }
    entries.push({
      commit,
      parents: parents.length,
      subject: fields[index + 2] ?? "",
      bolts: boltValues(fields[index + 3] ?? ""),
    });
  }
  const rest = fields.slice(fields.length - (fields.length % FIELDS)).join("");
  if (rest.trim() !== "") {
    throw new RefusalError(
      `cannot read the history of ${ref}: git log printed an incomplete record`,
    );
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
    // EN: The `--grep` filters (combined with OR) keep only the commits with a line starting with `Bolt:` or the
    // EN: integration subject, so the output is bounded by the integrations, not by the whole history; `find`
    // EN: still compares the trailer and the subject exactly.
    // RU: Фильтры `--grep` (объединяются по ИЛИ) оставляют только коммиты со строкой, начинающейся с `Bolt:`, или с
    // RU: заголовком интеграции, поэтому вывод ограничен интеграциями, а не всей историей; `find` по-прежнему
    // RU: точно сравнивает трейлер и заголовок.
    // EN: `--no-show-signature` overrides `log.showSignature`: with it set, git log prints the verification lines of
    // EN: signed commits on stdout ahead of each record. The explicit `--format` already overrides `format.pretty`,
    // EN: and that format prints no decoration, notes or colour, so the records depend only on the history.
    // RU: `--no-show-signature` перекрывает `log.showSignature`: при этой настройке git log печатает строки проверки
    // RU: подписанных коммитов в stdout перед каждой записью. Явный `--format` уже перекрывает `format.pretty`, а этот
    // RU: формат не печатает украшения, заметки и цвет, поэтому записи зависят только от истории.
    const args = [
      "log",
      "--no-show-signature",
      "--topo-order",
      "--grep=^Bolt:",
      "--grep=^merge(.*): integrate bolt ",
      "--format=%H%x00%P%x00%s%x00%(trailers:only,unfold)%x00",
      ref,
      "--",
    ];
    let result: GitRunResult;
    try {
      result = await run(args, { cwd: root });
    } catch (error) {
      throw new RefusalError(
        `cannot walk the history of ${ref} in ${root}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
    if (result.status !== 0) {
      const detail = result.stderr.trim();
      throw new RefusalError(
        `cannot walk the history of ${ref} in ${root}: git log exited with ${String(result.status)}${detail === "" ? "" : `: ${detail}`}`,
      );
    }
    return new IntegrationHistory(parseLog(result.stdout, ref));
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
