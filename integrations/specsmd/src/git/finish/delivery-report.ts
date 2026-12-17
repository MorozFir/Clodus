import { isWorkerRole, workerRoleText } from "../../gate/loop/worker-role.js";
import { AidlcError, formatError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { RefusalError } from "../errors.js";

// EN: Shared parts of the delivery commands `publish --confirm` and `pr merge --confirm`: the stop-and-report format of a
// EN: failed step, the runner of `pr_tool` calls and the worker-role refusal.
// RU: Общие части команд доставки `publish --confirm` и `pr merge --confirm`: формат отчета об остановке на упавшем шаге,
// RU: исполнитель вызовов `pr_tool` и отказ под ролью рабочего.

/**
 * EN: Result of one `pr_tool` call: exit status and captured output.
 * RU: Результат одного вызова `pr_tool`: код завершения и перехваченный вывод.
 */
export interface PrRunResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Runs one `pr_tool` call given as an argument array (program first) without a shell in `cwd`.
 * RU: Выполняет один вызов `pr_tool`, заданный массивом аргументов (программа первой), без shell в каталоге `cwd`.
 */
export type PrRunner = (
  argv: readonly string[],
  options: { readonly cwd: string },
) => Promise<PrRunResult>;

/**
 * EN: The default runner: the real program, with terminal prompts of git disabled.
 * RU: Исполнитель по умолчанию: настоящая программа с отключенными запросами git в терминале.
 */
export const defaultPrRunner: PrRunner = (argv, options) =>
  exec(argv, { cwd: options.cwd, env: { GIT_TERMINAL_PROMPT: "0" } });

/**
 * EN: The facts of a stopped delivery command: the steps done before the failure, the failed step with its error, the
 * EN: MR/PR URL when one is known and the commands that remain to run, the failed one first.
 * RU: Сведения об остановленной команде доставки: шаги, выполненные до сбоя, упавший шаг с его ошибкой, URL MR/PR, если он
 * RU: известен, и команды, которые остается выполнить, начиная с упавшей.
 */
export interface DeliveryReport {
  readonly finished: readonly string[];
  readonly failed: string;
  readonly error: string;
  readonly url?: string;
  readonly remaining: readonly string[];
}

/**
 * EN: The report lines `finished:`, `failed:`, `MR/PR:` and `remaining:` of a stopped delivery command.
 * RU: Строки отчета `finished:`, `failed:`, `MR/PR:` и `remaining:` остановленной команды доставки.
 */
export function formatDeliveryReport(report: DeliveryReport): string {
  const list = (items: readonly string[]): string =>
    items.length === 0 ? "none" : items.join("; ");
  return [
    `finished: ${list(report.finished)}`,
    `failed: ${report.failed} (${report.error})`,
    `MR/PR: ${report.url ?? "none"}`,
    `remaining: ${list(report.remaining)}`,
  ].join("\n");
}

/**
 * EN: A step of `publish --confirm` or `pr merge --confirm` failed; exit code 1. The message is a summary line followed
 * EN: by the report lines; nothing is retried, forced, closed or edited after it.
 * RU: Шаг `publish --confirm` или `pr merge --confirm` не удался; код завершения 1. Сообщение - строка итога, за которой
 * RU: следуют строки отчета; после него ничего не повторяется, не отправляется принудительно, не закрывается и не правится.
 */
export class DeliveryStepError extends AidlcError {
  readonly report: DeliveryReport;

  constructor(
    command: string,
    report: DeliveryReport,
    options: { cause?: unknown } = {},
  ) {
    super(
      "delivery-step",
      `${command} stopped at \`${report.failed}\`\n${formatDeliveryReport(report)}`,
      options,
    );
    this.report = report;
  }
}

/**
 * EN: Error text of a finished process: the exit status and every non-empty line of stderr (stdout when stderr is
 * EN: empty), joined with ` | `.
 * RU: Текст ошибки завершившегося процесса: код завершения и все непустые строки stderr (stdout, если stderr пуст),
 * RU: соединенные через ` | `.
 */
export function processError(result: PrRunResult): string {
  const source = result.stderr.trim() === "" ? result.stdout : result.stderr;
  const detail = source
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join(" | ");
  return `exit ${String(result.status)}${detail === "" ? "" : `: ${detail}`}`;
}

/**
 * EN: Runs a call and returns its result, or the error text when the program could not be started.
 * RU: Выполняет вызов и возвращает его результат либо текст ошибки, если программу не удалось запустить.
 */
export async function runCall(
  run: PrRunner,
  argv: readonly string[],
  cwd: string,
): Promise<{ result: PrRunResult } | { error: string }> {
  try {
    return { result: await run(argv, { cwd }) };
  } catch (error) {
    return { error: formatError(error) };
  }
}

/**
 * EN: Refuses (exit 3) a delivery command that writes to the remote when the process runs under a worker role; called
 * EN: before any git call, repository read or file write.
 * RU: Отклоняет (код 3) команду доставки, пишущую в удаленный репозиторий, если процесс работает под ролью рабочего;
 * RU: вызывается до любого вызова git, чтения репозитория или записи файла.
 */
export function assertNotWorkerRole(
  command: string,
  vars: Readonly<Record<string, string | undefined>>,
): void {
  if (isWorkerRole(vars)) {
    throw new RefusalError(
      `${command} is refused under the worker role (${workerRoleText(vars)}): only the coordinator session or a developer at the terminal may push or merge; the dry run without --confirm stays available`,
    );
  }
}
