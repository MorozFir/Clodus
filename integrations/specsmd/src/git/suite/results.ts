// EN: Store of suite results per commit: one JSON file `<git-common-dir>/aidlc/suite-results/<commit>.json` for each
// EN: commit the project suite ran (or was skipped) on.
// RU: Хранилище результатов набора проверок по коммитам: один JSON-файл `<git-common-dir>/aidlc/suite-results/<commit>.json`
// RU: на каждый коммит, на котором набор проверок выполнялся (или был пропущен).
import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { AidlcError } from "../../shared/errors.js";
import { writeAtomic } from "../../shared/fs-atomic.js";

/**
 * EN: Outcome of the suite on a commit; `skipped` never counts as passing.
 * RU: Итог набора проверок на коммите; `skipped` никогда не считается успешным.
 */
export type SuiteStatus = "passed" | "failed" | "skipped";

/**
 * EN: Recorded result of the suite on one commit.
 * RU: Записанный результат набора проверок на одном коммите.
 */
export interface SuiteResult {
  /** EN: Full 40-hex commit id. RU: Полный 40-символьный шестнадцатеричный id коммита. */
  readonly commit: string;
  /** EN: Configured argument arrays, in order. RU: Настроенные массивы аргументов по порядку. */
  readonly commands: readonly (readonly string[])[];
  readonly status: SuiteStatus;
  /** EN: ISO 8601 time the run ended. RU: Время окончания запуска в ISO 8601. */
  readonly finished_at: string;
  readonly duration_ms: number;
  /** EN: First failing command of a `failed` result. RU: Первая упавшая команда результата `failed`. */
  readonly failed_command?: readonly string[];
  /** EN: Reason given with `--skip-suite` for a `skipped` result. RU: Причина, переданная с `--skip-suite`, для результата `skipped`. */
  readonly reason?: string;
}

/**
 * EN: A commit id that is not 40 lowercase hex characters was given to the result store; exit code 1.
 * RU: Хранилищу результатов передан id коммита, не состоящий из 40 строчных шестнадцатеричных символов; код
 * RU: завершения 1.
 */
export class SuiteResultError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("suite-result", message, options);
  }
}

// EN: A full commit id; it is also the only form that is used as a file name, so no path can be built from other text.
// RU: Полный id коммита; это также единственная форма, используемая как имя файла, поэтому путь нельзя построить из
// RU: другого текста.
const COMMIT_ID = /^[0-9a-f]{40}$/;

const STATUSES: readonly SuiteStatus[] = ["passed", "failed", "skipped"];

/**
 * EN: True for a full commit id of 40 lowercase hex characters.
 * RU: Истина для полного id коммита из 40 строчных шестнадцатеричных символов.
 */
export function isCommitId(value: string): boolean {
  return COMMIT_ID.test(value);
}

/**
 * EN: Path of the result file of `commit` below the common git directory; the commit must be 40 lowercase hex characters.
 * RU: Путь файла результата `commit` в общем каталоге git; коммит должен состоять из 40 строчных шестнадцатеричных символов.
 */
export function suiteResultPath(commonDir: string, commit: string): string {
  if (!isCommitId(commit)) {
    throw new SuiteResultError(
      `suite result of ${JSON.stringify(commit)}: a commit id must be 40 lowercase hex characters`,
    );
  }
  return join(commonDir, "aidlc", "suite-results", `${commit}.json`);
}

/**
 * EN: Writes the result file of `result.commit` and returns its path.
 * RU: Записывает файл результата `result.commit` и возвращает его путь.
 */
export async function writeSuiteResult(
  commonDir: string,
  result: SuiteResult,
): Promise<string> {
  const path = suiteResultPath(commonDir, result.commit);
  await mkdir(dirname(path), { recursive: true });
  await writeAtomic(path, `${JSON.stringify(result, null, 2)}\n`);
  return path;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isArgumentArray(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) &&
    value.every((item: unknown) => typeof item === "string")
  );
}

// EN: The result held by a parsed file of `commit`, or `undefined` when the content is not a result of that commit.
// RU: Результат, содержащийся в разобранном файле `commit`, либо `undefined`, если содержимое не является
// RU: результатом этого коммита.
function resultOf(raw: unknown, commit: string): SuiteResult | undefined {
  if (!isRecord(raw) || raw["commit"] !== commit) {
    return undefined;
  }
  const { commands, status, finished_at, duration_ms } = raw;
  const failed = raw["failed_command"];
  const reason = raw["reason"];
  if (
    !Array.isArray(commands) ||
    !commands.every(isArgumentArray) ||
    typeof status !== "string" ||
    !(STATUSES as readonly string[]).includes(status) ||
    typeof finished_at !== "string" ||
    typeof duration_ms !== "number" ||
    (failed !== undefined && !isArgumentArray(failed)) ||
    (reason !== undefined && typeof reason !== "string")
  ) {
    return undefined;
  }
  return {
    commit,
    commands,
    status: status as SuiteStatus,
    finished_at,
    duration_ms,
    ...(failed === undefined ? {} : { failed_command: failed }),
    ...(reason === undefined ? {} : { reason }),
  };
}

/**
 * EN: The recorded result of exactly `commit`, or `undefined` when there is none. An id that is not a full commit id
 * EN: (abbreviated, or text that would form a path) has no result; a file that does not hold a result of `commit` is
 * EN: not a result either, so the suite runs again.
 * RU: Записанный результат ровно для `commit` либо `undefined`, если его нет. У id, не являющегося полным id коммита
 * RU: (сокращенного или текста, образующего путь), результата нет; файл, не содержащий результата `commit`, тоже не
 * RU: является результатом, поэтому набор запускается снова.
 */
export async function readSuiteResult(
  commonDir: string,
  commit: string,
): Promise<SuiteResult | undefined> {
  if (!isCommitId(commit)) {
    return undefined;
  }
  let text: string;
  try {
    text = await readFile(suiteResultPath(commonDir, commit), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw new SuiteResultError(
      `read suite result of ${commit}: ${(error as Error).message}`,
      { cause: error },
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  return resultOf(raw, commit);
}
