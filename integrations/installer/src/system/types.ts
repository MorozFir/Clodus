// EN: Shared types of the system scope: exit codes, the injectable runner, the options and the install record.
// RU: Общие типы системного уровня: коды выхода, внедряемый исполнитель, опции и запись установки.

/**
 * EN: Exit codes of the system commands; they follow `scripts/install.sh` where the meaning is the same.
 * RU: Коды выхода системных команд; совпадают с `scripts/install.sh`, где смысл тот же.
 */
export const EXIT = {
  ok: 0,
  error: 1,
  usage: 2,
  missingPrerequisite: 3,
  unsupportedPlatform: 4,
  checksum: 5,
  noRecord: 6,
  declined: 7,
} as const;

/**
 * EN: Result of one external command.
 * RU: Результат одной внешней команды.
 */
export interface RunResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Every OS side effect of the system scope (commands, lookups, downloads) goes through this interface.
 * RU: Любой побочный эффект на ОС системного уровня (команды, поиск, загрузки) проходит через этот интерфейс.
 */
export interface Runner {
  which(command: string): Promise<string | undefined>;
  run(
    command: string,
    args: readonly string[],
    options?: {
      readonly cwd?: string;
      readonly env?: Readonly<Record<string, string | undefined>>;
    },
  ): Promise<RunResult>;
  download(url: string): Promise<Buffer>;
}

/**
 * EN: Options of the system commands; every field is optional, defaults come from the environment.
 * RU: Опции системных команд; все поля необязательны, значения по умолчанию берутся из окружения.
 */
export interface SystemOptions {
  readonly yes?: boolean;
  readonly dryRun?: boolean;
  readonly fromSource?: boolean;
  /** EN: Clients to register: `claude`, `codex`. RU: Клиенты для регистрации: `claude`, `codex`. */
  readonly clients?: readonly string[];
  /** EN: Install the managed SearXNG (needs docker). RU: Установить управляемый SearXNG (нужен docker). */
  readonly searxng?: boolean;
  /** EN: Install gitleaks, default true. RU: Установить gitleaks, по умолчанию true. */
  readonly gitleaks?: boolean;
  readonly providers?: string;
  readonly binDir?: string;
  readonly dataDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly runner?: Runner;
  readonly confirm?: (question: string) => Promise<boolean>;
  readonly out?: (line: string) => void;
  readonly err?: (line: string) => void;
  /** EN: Built tools directory of the package. RU: Каталог собранных инструментов пакета. */
  readonly toolsDir?: string;
  /** EN: Source checkout for `--from-source`. RU: Каталог исходников для `--from-source`. */
  readonly sourceDir?: string;
  /**
   * EN: Project root for the MCP registration (`clodus setup --root`); default the git root of the current directory,
   * EN: `null` for none (registration is skipped).
   * RU: Корень проекта для регистрации MCP (`clodus setup --root`); по умолчанию корень git текущего каталога,
   * RU: `null` - нет (регистрация пропускается).
   */
  readonly projectRoot?: string | null;
  readonly version?: string;
  readonly releaseBaseUrl?: string;
  readonly platform?: string;
  readonly arch?: string;
  readonly nodeVersion?: string;
  readonly isRoot?: boolean;
}

/**
 * EN: Name of the install record file inside the data directory.
 * RU: Имя файла записи установки внутри каталога данных.
 */
export const RECORD_FILE = "install-record.json";

/**
 * EN: System install record with the prior state of every change.
 * RU: Запись системной установки с исходным состоянием каждого изменения.
 */
export interface InstallRecord {
  schema: "clodus-system-install/v1";
  version: string;
  installedAt: string;
  binDir: string;
  dataDir: string;
  /**
   * EN: Installed tools directory; fingerprint is the SHA-256 of the packed tools it was copied from.
   * RU: Каталог установленных инструментов; fingerprint - SHA-256 упакованных инструментов, из которых он скопирован.
   */
  toolsDir?: { path: string; existedBefore: boolean; fingerprint?: string };
  tools: { name: string; link: string; target: string; sha256: string }[];
  binary?: {
    path: string;
    sha256: string;
    origin: "release" | "source";
    backup?: string;
  };
  dataParts: { path: string; existedBefore: boolean }[];
  /** EN: root is the project the registration was written to. RU: root - проект, в который записана регистрация. */
  mcp: { client: string; preExisting: boolean; root?: string }[];
  packages: { name: string; manager: string }[];
  keptPackages: string[];
  /** EN: Managed SearXNG was set up by the installer. RU: Управляемый SearXNG настроен установщиком. */
  searxng?: boolean;
}
