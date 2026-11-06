// EN: Store of suite results per commit: one JSON file `<git-common-dir>/aidlc/suite-results/<commit>.json` for each
// EN: commit the project suite ran (or was skipped) on.
// RU: Хранилище результатов набора проверок по коммитам: один JSON-файл `<git-common-dir>/aidlc/suite-results/<commit>.json`
// RU: на каждый коммит, на котором набор проверок выполнялся (или был пропущен).

/**
 * EN: Sentinel of a body that is not written yet.
 * RU: Маркер тела, которое еще не написано.
 */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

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
 * EN: Path of the result file of `commit` below the common git directory; the commit must be 40 lowercase hex characters.
 * RU: Путь файла результата `commit` в общем каталоге git; коммит должен состоять из 40 строчных шестнадцатеричных символов.
 */
export function suiteResultPath(commonDir: string, commit: string): string {
  void commonDir;
  void commit;
  throw new NotImplementedError("suiteResultPath");
}

/**
 * EN: Writes the result file of `result.commit` and returns its path.
 * RU: Записывает файл результата `result.commit` и возвращает его путь.
 */
export function writeSuiteResult(
  commonDir: string,
  result: SuiteResult,
): Promise<string> {
  void commonDir;
  void result;
  return Promise.reject(new NotImplementedError("writeSuiteResult"));
}

/**
 * EN: The recorded result of exactly `commit`, or `undefined` when there is none.
 * RU: Записанный результат ровно для `commit` либо `undefined`, если его нет.
 */
export function readSuiteResult(
  commonDir: string,
  commit: string,
): Promise<SuiteResult | undefined> {
  void commonDir;
  void commit;
  return Promise.reject(new NotImplementedError("readSuiteResult"));
}
