// EN: The suite steps of `aidlc-git integrate` and `aidlc-git intent finish`: run the suite on a commit and record the
// EN: result, record a skip with its reason, find a passing result of a commit, and the texts of a result.
// RU: Шаги набора проверок для `aidlc-git integrate` и `aidlc-git intent finish`: запуск набора на коммите с записью
// RU: результата, запись пропуска с причиной, поиск успешного результата коммита и тексты результата.
import { AidlcError } from "../../shared/errors.js";
import { defaultGitRun } from "../worktree/git-run.js";
import {
  readSuiteResult,
  writeSuiteResult,
  type SuiteResult,
} from "./results.js";
import { runSuite, type SuiteCommand } from "./suite.js";

/**
 * EN: A recorded result and, for a failed run, why its command failed.
 * RU: Записанный результат и, для неудачного запуска, причина ошибки его команды.
 */
export interface SuiteOutcome {
  readonly result: SuiteResult;
  readonly failure?: string;
}

/**
 * EN: Absolute common git directory of the work tree `cwd`, where the suite results are stored.
 * RU: Абсолютный общий каталог git рабочего дерева `cwd`, где хранятся результаты набора.
 */
export async function commonGitDir(cwd: string): Promise<string> {
  const result = await defaultGitRun(
    ["rev-parse", "--path-format=absolute", "--git-common-dir"],
    { cwd },
  );
  const dir = result.stdout.trim();
  if (result.status !== 0 || dir === "") {
    throw new AidlcError(
      "suite-common-dir",
      `locate the common git directory of ${cwd}: ${result.stderr.trim()}`,
    );
  }
  return dir;
}

/**
 * EN: Runs `commands` in the work tree `cwd`, whose `HEAD` is `commit`, and records the result for `commit`.
 * RU: Выполняет `commands` в рабочем дереве `cwd`, чей `HEAD` - `commit`, и записывает результат для `commit`.
 */
export async function runAndRecordSuite(options: {
  readonly cwd: string;
  readonly commit: string;
  readonly commands: readonly SuiteCommand[];
  readonly env: Readonly<Record<string, string | undefined>>;
}): Promise<SuiteOutcome> {
  const run = await runSuite({
    cwd: options.cwd,
    commands: options.commands,
    env: options.env,
  });
  const result: SuiteResult = {
    commit: options.commit,
    commands: options.commands,
    status: run.status,
    finished_at: new Date().toISOString(),
    duration_ms: run.duration_ms,
    ...(run.failed_command === undefined
      ? {}
      : { failed_command: run.failed_command }),
  };
  await writeSuiteResult(await commonGitDir(options.cwd), result);
  return {
    result,
    ...(run.failure === undefined ? {} : { failure: run.failure }),
  };
}

/**
 * EN: Records that the suite was skipped on `commit` with `reason`; a skipped result never counts as passing.
 * RU: Записывает, что набор пропущен на `commit` с причиной `reason`; пропущенный результат никогда не считается
 * RU: успешным.
 */
export async function recordSkippedSuite(options: {
  readonly cwd: string;
  readonly commit: string;
  readonly commands: readonly SuiteCommand[];
  readonly reason: string;
}): Promise<SuiteResult> {
  const result: SuiteResult = {
    commit: options.commit,
    commands: options.commands,
    status: "skipped",
    finished_at: new Date().toISOString(),
    duration_ms: 0,
    reason: options.reason,
  };
  await writeSuiteResult(await commonGitDir(options.cwd), result);
  return result;
}

/**
 * EN: The `passed` result recorded for exactly `commit`, or `undefined`; `failed` and `skipped` results are not passing.
 * RU: Результат `passed`, записанный ровно для `commit`, либо `undefined`; результаты `failed` и `skipped` не являются
 * RU: успешными.
 */
export async function passingSuiteResult(
  cwd: string,
  commit: string,
): Promise<SuiteResult | undefined> {
  const result = await readSuiteResult(await commonGitDir(cwd), commit);
  return result?.status === "passed" ? result : undefined;
}

/**
 * EN: The JSON field `suite` of a command result.
 * RU: Поле JSON `suite` результата команды.
 */
export function suiteSummary(result: SuiteResult): Record<string, unknown> {
  return {
    status: result.status,
    commit: result.commit,
    duration_ms: result.duration_ms,
    ...(result.failed_command === undefined
      ? {}
      : { failed_command: result.failed_command }),
    ...(result.reason === undefined ? {} : { reason: result.reason }),
  };
}

// EN: Characters of an argument that is shown without quotes.
// RU: Символы аргумента, который показывается без кавычек.
const PLAIN_ARGUMENT = /^[\w./:=@+,-]+$/;

// EN: An argument as it is shown in a message: plain when it holds only safe characters, otherwise as a JSON string.
// RU: Аргумент в том виде, в каком он показывается в сообщении: как есть, если в нем только безопасные символы, иначе
// RU: как строка JSON.
function shownArgument(argument: string): string {
  return PLAIN_ARGUMENT.test(argument) ? argument : JSON.stringify(argument);
}

/**
 * EN: A command as it is shown in a message.
 * RU: Команда в том виде, в каком она показывается в сообщении.
 */
export function formatSuiteCommand(command: SuiteCommand): string {
  return command.map(shownArgument).join(" ");
}

/**
 * EN: One line about a passing or skipped result for the text output of a command.
 * RU: Одна строка об успешном или пропущенном результате для текстового вывода команды.
 */
export function suiteLine(result: SuiteResult): string {
  return result.status === "skipped"
    ? `suite skipped on ${result.commit}: ${result.reason ?? ""}`
    : `suite ${result.status} on ${result.commit} in ${String(result.duration_ms)} ms`;
}

/**
 * EN: Text of a failed suite run: the commit, the failed command and why it failed.
 * RU: Текст неудачного запуска набора: коммит, упавшая команда и причина ошибки.
 */
export function suiteFailureText(outcome: SuiteOutcome): string {
  const { result } = outcome;
  const command =
    result.failed_command === undefined
      ? "a command"
      : `command ${formatSuiteCommand(result.failed_command)}`;
  return `suite failed on ${result.commit}: ${command} ${outcome.failure ?? "failed"}`;
}
