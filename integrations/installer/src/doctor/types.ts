// EN: Shared types of the doctor: check results, the injectable options and exit codes.
// RU: Общие типы doctor: результаты проверок, внедряемые опции и коды выхода.
import type { Runner, SystemOptions } from "../system/types.js";

/**
 * EN: Exit codes of `clodus doctor`: 0 when every check passes, 1 when a check fails or a repair fails.
 * RU: Коды выхода `clodus doctor`: 0, когда все проверки пройдены, 1 при проваленной проверке или ремонте.
 */
export const DOCTOR_EXIT = {
  ok: 0,
  failed: 1,
} as const;

/**
 * EN: Outcome of one check: `skip` means the check does not apply (its prerequisite check already failed or the
 * EN: scope is absent) and never fails the run.
 * RU: Итог одной проверки: `skip` означает, что проверка неприменима (ее предусловие уже провалено или уровня нет)
 * RU: и не проваливает запуск.
 */
export type CheckStatus = "pass" | "fail" | "skip";

/**
 * EN: Unprivileged repair that `--fix` can run for a failed check: reinstall of the system tools and binary,
 * EN: rewrite of managed project files, rewrite of the `.gitignore` block.
 * RU: Ремонт без привилегий, который `--fix` может выполнить для проваленной проверки: переустановка системных
 * RU: инструментов и бинарного файла, перезапись managed-файлов проекта, перезапись блока `.gitignore`.
 */
export type RepairKind = "system" | "project-files" | "gitignore";

/**
 * EN: Result of one check. A failed check carries the cause and a repair command; `repairKind` is set when `--fix`
 * EN: repairs it, `privileged` when the repair needs rights the current user lacks (reported only).
 * RU: Результат одной проверки. Проваленная проверка содержит причину и команду ремонта; `repairKind` задан, когда
 * RU: `--fix` ее чинит, `privileged`, когда ремонту нужны права, которых у пользователя нет (только отчет).
 */
export interface CheckResult {
  readonly id: string;
  readonly status: CheckStatus;
  readonly detail?: string;
  readonly cause?: string;
  readonly repair?: string;
  readonly repairKind?: RepairKind;
  readonly privileged?: boolean;
}

/**
 * EN: Options of the doctor; every field is optional, defaults come from the environment.
 * RU: Опции doctor; все поля необязательны, значения по умолчанию берутся из окружения.
 */
export interface DoctorOptions {
  readonly json?: boolean;
  readonly fix?: boolean;
  /** EN: Directory the project checks start from, default cwd. RU: Каталог для проектных проверок, по умолчанию cwd. */
  readonly cwd?: string;
  readonly binDir?: string;
  readonly dataDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** EN: Every external probe goes through the runner. RU: Любая внешняя проверка идет через исполнитель. */
  readonly runner?: Runner;
  readonly version?: string;
  /** EN: Packed templates of the package. RU: Упакованные шаблоны пакета. */
  readonly templatesRoot?: string;
  /** EN: Source checkout used for the MCP registration probe of a source build. RU: Каталог исходников для проверки MCP. */
  readonly sourceDir?: string;
  readonly toolsDir?: string;
  /** EN: Runs the system reinstall of `--fix`; default is `systemUpgrade`. RU: Выполняет системную переустановку `--fix`. */
  readonly reinstallSystem?: (opts: SystemOptions) => Promise<number>;
  readonly out?: (line: string) => void;
  readonly err?: (line: string) => void;
}

/**
 * EN: Resolved context shared by the checks.
 * RU: Разрешенный контекст, общий для проверок.
 */
export interface DoctorContext {
  readonly runner: Runner;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly binDir: string;
  readonly dataDir: string;
  readonly version: string;
  readonly templatesRoot: string | undefined;
  readonly sourceDir: string | undefined;
  /** EN: Root of the git repository of cwd, undefined outside a repository. RU: Корень git-репозитория или undefined. */
  readonly projectRoot: string | undefined;
}
