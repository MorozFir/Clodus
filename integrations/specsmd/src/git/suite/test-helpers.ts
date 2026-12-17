// EN: Helpers of the suite tests: probe commands that record each call (directory, HEAD, arguments, time, whether the
// EN: test-run lock was held) and exit with a chosen code, a command that sleeps, and the `suite:` lines of `git.yaml`.
// EN: Excluded from the build and from coverage.
// RU: Вспомогательные функции тестов набора проверок: пробные команды, записывающие каждый вызов (каталог, HEAD,
// RU: аргументы, время, удерживалась ли блокировка тестовых запусков) и завершающиеся с заданным кодом, команда-пауза и
// RU: строки `suite:` файла `git.yaml`. Исключены из сборки и покрытия.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gitSync } from "../../shared/test-helpers.js";
import { makeRealTempDir } from "../test-helpers.js";

/**
 * EN: One recorded call of a probe command.
 * RU: Один записанный вызов пробной команды.
 */
export interface ProbeCall {
  readonly label: string;
  readonly cwd: string;
  /** EN: `git rev-parse HEAD` in the directory of the call; empty outside a work tree. RU: `git rev-parse HEAD` в каталоге вызова; пусто вне рабочего дерева. */
  readonly head: string;
  /** EN: Arguments after the label and the exit code. RU: Аргументы после метки и кода завершения. */
  readonly argv: readonly string[];
  /** EN: `Date.now()` at the start of the call. RU: `Date.now()` в начале вызова. */
  readonly at: number;
  /** EN: The `.lock` file of `<git-common-dir>/aidlc/test-run.lock` existed during the call. RU: Файл `.lock` каталога `<git-common-dir>/aidlc/test-run.lock` существовал во время вызова. */
  readonly lockHeld: boolean;
}

export interface SuiteProbe {
  /** EN: File the calls are appended to. RU: Файл, в который добавляются вызовы. */
  readonly log: string;
  /** EN: Command that records a call with `label` and `args`, then exits with `exit`. RU: Команда, записывающая вызов с `label` и `args` и завершающаяся с кодом `exit`. */
  command(label: string, exit?: number, args?: readonly string[]): string[];
  /** EN: Command that writes its pid to `pidFile` and sleeps for a minute. RU: Команда, записывающая свой pid в `pidFile` и спящая минуту. */
  sleeper(pidFile: string): string[];
  /** EN: Calls recorded so far, in order. RU: Записанные к этому моменту вызовы по порядку. */
  calls(): ProbeCall[];
}

const PROBE_SCRIPT = [
  '"use strict";',
  'const { appendFileSync, existsSync } = require("node:fs");',
  'const { join } = require("node:path");',
  'const { execFileSync } = require("node:child_process");',
  "const [log, label, exit, ...argv] = process.argv.slice(2);",
  "const git = (...args) => {",
  "  try {",
  '    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();',
  "  } catch {",
  '    return "";',
  "  }",
  "};",
  'const common = git("rev-parse", "--path-format=absolute", "--git-common-dir");',
  "const lockHeld =",
  '  common !== "" && existsSync(join(common, "aidlc", "test-run.lock", ".lock"));',
  "appendFileSync(",
  "  log,",
  '  JSON.stringify({ label, cwd: process.cwd(), head: git("rev-parse", "HEAD"), argv, at: Date.now(), lockHeld }) + "\\n",',
  ");",
  "process.exit(Number(exit));",
  "",
].join("\n");

const SLEEP_SCRIPT = [
  '"use strict";',
  'require("node:fs").writeFileSync(process.argv[2], String(process.pid));',
  "setTimeout(() => undefined, 60000);",
  "",
].join("\n");

/**
 * EN: Creates the probe scripts and an empty call log in a new temporary directory outside any repository.
 * RU: Создает пробные скрипты и пустой журнал вызовов в новом временном каталоге вне любого репозитория.
 */
export function makeSuiteProbe(): SuiteProbe {
  const dir = makeRealTempDir("aidlc-suite-probe-");
  const probe = join(dir, "suite-probe.cjs");
  const sleep = join(dir, "suite-sleep.cjs");
  const log = join(dir, "calls.jsonl");
  writeFileSync(probe, PROBE_SCRIPT);
  writeFileSync(sleep, SLEEP_SCRIPT);
  return {
    log,
    command: (label, exit = 0, args = []) => [
      process.execPath,
      probe,
      log,
      label,
      String(exit),
      ...args,
    ],
    sleeper: (pidFile) => [process.execPath, sleep, pidFile],
    calls: () =>
      existsSync(log)
        ? readFileSync(log, "utf8")
            .split("\n")
            .filter((line) => line !== "")
            .map((line) => JSON.parse(line) as ProbeCall)
        : [],
  };
}

/**
 * EN: Lines of `memory-bank/git.yaml` that configure `suite.commands`.
 * RU: Строки `memory-bank/git.yaml`, задающие `suite.commands`.
 */
export function suiteConfigLines(
  commands: readonly (readonly string[])[],
): string[] {
  return [
    "suite:",
    "  commands:",
    ...commands.map((command) => `    - ${JSON.stringify(command)}`),
  ];
}

/**
 * EN: Absolute common git directory of a work tree.
 * RU: Абсолютный общий каталог git рабочего дерева.
 */
export function commonDirOf(dir: string): string {
  return gitSync(
    dir,
    "rev-parse",
    "--path-format=absolute",
    "--git-common-dir",
  );
}

/**
 * EN: Path of the result file of `commit` as the plan defines it.
 * RU: Путь файла результата `commit`, как его определяет план.
 */
export function resultFileOf(dir: string, commit: string): string {
  return join(commonDirOf(dir), "aidlc", "suite-results", `${commit}.json`);
}

/**
 * EN: True while a process with `pid` exists.
 * RU: Истина, пока существует процесс с `pid`.
 */
export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * EN: Environment without the variables that mark a worker process: a call from the terminal of the developer.
 * RU: Окружение без переменных, помечающих процесс рабочего: вызов из терминала разработчика.
 */
export const TERMINAL_ENV: Readonly<Record<string, string>> = {
  AIDLC_ROLE: "",
  AIDLC_BOLT: "",
  AIDLC_COORDINATOR_ROOT: "",
  AIDLC_BACKEND: "",
};
