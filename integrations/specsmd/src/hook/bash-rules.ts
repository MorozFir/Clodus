// EN: Bash rules of design 6.3: completion gate, human-only commands in workers and role runs, the autonomy level raise
// EN: guard, write-like commands against guarded paths and the read-only allowlist. Best effort: interpreter one-liners and
// EN: indirect writes are not detected, the test lock hash of `aidlc-gate green` and `complete-check` is the backstop.
// RU: Правила Bash из дизайна 6.3: ворота завершения, команды только для человека в рабочих и запусках ролей, защита от
// RU: повышения уровня автономии, команды записи против
// RU: охраняемых путей и список разрешенных команд для ролей только для чтения. По возможности: однострочники
// RU: интерпретаторов и косвенная запись не обнаруживаются, страховка - хеш блокировки тестов в `aidlc-gate green`
// RU: и `complete-check`.
import { readdirSync } from "node:fs";
import { isAbsolute, posix } from "node:path";
import { isRecommendationArgs } from "../autonomy/rules.js";
import { isWorkerRole } from "../gate/loop/worker-role.js";
import { globMatch } from "../shared/glob.js";
import type { GuardView } from "./active.js";
import { checkGit, type GitContext } from "./git-rules.js";
import { checkLocalSettingsAdd } from "./local-settings-rule.js";
import {
  holdsLevelFiles,
  levelDenial,
  levelFileOf,
} from "./autonomy-level-guard.js";
import { checkMcpControl } from "./mcp-controls.js";
import { checkRemovalPath, checkWritePath, type Caller } from "./path-rules.js";
import {
  parseCommandLine,
  type ParsedCommandLine,
  type Redirect,
  type SimpleCommand,
} from "./shell.js";
import {
  ALLOW,
  HUMAN_ONLY_GATE_COMMANDS,
  deny,
  type Decision,
} from "./types.js";
import {
  findWorktreeRoot,
  listDirectories,
  relativeToRoot,
} from "./worktree.js";

export interface BashContext {
  readonly root: string;
  readonly cwd: string;
  readonly views: readonly GuardView[];
  readonly caller: Caller;
  readonly warn: (message: string) => void;
  // EN: Environment of the hook process passed in by the caller; the rules never read `process.env`.
  // RU: Окружение процесса хука, переданное вызывающим; правила никогда не читают `process.env`.
  readonly vars?: Readonly<Record<string, string | undefined>>;
}

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);
const GATE_WORD = /^aidlc-gate(?:\.js|\.ts)?$/;
const NODE_WORDS = new Set(["node", "nodejs"]);
const SINK_FILES = new Set(["/dev/null", "/dev/stdout", "/dev/stderr"]);
const MAX_EXPANSION = 2000;
const MAX_DIRECTORIES = 20_000;

// EN: Arguments without options; everything after `--` is an operand.
// RU: Аргументы без опций; все после `--` - операнды.
function operands(args: readonly string[]): string[] {
  const result: string[] = [];
  let options = true;
  for (const arg of args) {
    if (options && arg === "--") {
      options = false;
    } else if (!options || !arg.startsWith("-") || arg === "-") {
      result.push(arg);
    }
  }
  return result;
}

const hasFlag = (args: readonly string[], pattern: RegExp): boolean =>
  args.some((arg) => pattern.test(arg));

// ---------------------------------------------------------------------------
// EN: Completion gate.  RU: Ворота завершения.
// ---------------------------------------------------------------------------

// EN: Bolt id requested by `node .../bolt-complete.cjs <id>` (or by running the script directly), else `null`.
// RU: Идентификатор болта из `node .../bolt-complete.cjs <id>` (или прямого запуска скрипта), иначе `null`.
function completionTarget(words: readonly string[]): string | null {
  const first = baseName(words[0] ?? "");
  let scriptIndex = -1;
  if (first === "bolt-complete.cjs") {
    scriptIndex = 0;
  } else if (NODE_WORDS.has(first)) {
    scriptIndex = words.findIndex(
      (word, position) => position > 0 && !word.startsWith("-"),
    );
    if (
      scriptIndex === -1 ||
      baseName(words[scriptIndex] ?? "") !== "bolt-complete.cjs"
    ) {
      return null;
    }
  }
  if (scriptIndex === -1) {
    return null;
  }
  return (
    words.slice(scriptIndex + 1).find((word) => !word.startsWith("-")) ?? null
  );
}

async function checkCompletion(
  words: readonly string[],
  views: readonly GuardView[],
): Promise<Decision> {
  const id = completionTarget(words);
  const view = id === null ? undefined : views.find((item) => item.bolt === id);
  if (view === undefined) {
    return ALLOW;
  }
  if (view.state === null) {
    return deny(
      `bolt ${view.bolt}: completion cannot be evaluated because its state is invalid (${view.problem ?? "unreadable"}); run aidlc-gate status --bolt ${view.bolt}`,
    );
  }
  try {
    const { evaluateCompletion, gatherCompletionInput } =
      await import("../gate/loop/complete-check.js");
    const result = evaluateCompletion(await gatherCompletionInput(view.paths));
    if (result.ok) {
      return ALLOW;
    }
    const failing = result.conditions
      .filter((condition) => !condition.ok)
      .map((condition) => `${condition.name}: ${condition.detail}`)
      .join("; ");
    return deny(
      `bolt ${view.bolt} is a verified bolt and aidlc-gate complete-check fails: ${failing}`,
    );
  } catch (error) {
    return deny(
      `bolt ${view.bolt}: completion cannot be evaluated (${error instanceof Error ? error.message : String(error)})`,
    );
  }
}

// ---------------------------------------------------------------------------
// EN: Human-only gate commands.  RU: Команды ворот только для человека.
// ---------------------------------------------------------------------------

// EN: Arguments of an `aidlc-gate` invocation (direct, through a path, or through `node`), else `null`.
// RU: Аргументы вызова `aidlc-gate` (напрямую, по пути или через `node`), иначе `null`.
export function gateArguments(words: readonly string[]): string[] | null {
  const first = words[0] ?? "";
  if (GATE_WORD.test(baseName(first))) {
    return words.slice(1);
  }
  if (
    NODE_WORDS.has(baseName(first)) &&
    GATE_WORD.test(baseName(words[1] ?? ""))
  ) {
    return words.slice(2);
  }
  return null;
}

// EN: Options of `aidlc-gate` that take no value; the word after any other option is that option's value.
// RU: Опции `aidlc-gate` без значения; слово после любой другой опции - ее значение.
const GATE_FLAGS = new Set([
  "--json",
  "--help",
  "-h",
  "--reinit",
  "--reject",
  "--findings",
  "--extra-round",
  "--force-critical",
  "--recommendation",
]);
const SUBSTITUTION = /[$`]/;

// EN: True when the arguments give `option` (`--upstream`, `--upstream=<x>`) or may give it at run time: an option whose
// EN: name holds an expansion (`--$OPT`) or an expansion word that is not the value of the option before it (`$OPTS`).
// EN: Values of options (`--bolt upstream-relock`) are not option words, so they never match.
// RU: True, если аргументы задают `option` (`--upstream`, `--upstream=<x>`) или могут задать ее при запуске: опция, имя
// RU: которой содержит подстановку (`--$OPT`), или слово-подстановка, не являющееся значением предшествующей опции
// RU: (`$OPTS`). Значения опций (`--bolt upstream-relock`) не являются словами опций и никогда не совпадают.
function mayGiveOption(args: readonly string[], option: string): boolean {
  return args.some((word, position) => {
    const name = word.split("=")[0] ?? word;
    if (name === option) {
      return true;
    }
    if (word.startsWith("-")) {
      return SUBSTITUTION.test(name);
    }
    const previous = position === 0 ? "" : (args[position - 1] ?? "");
    const isValue =
      previous.startsWith("-") &&
      !previous.includes("=") &&
      !GATE_FLAGS.has(previous);
    return !isValue && SUBSTITUTION.test(word);
  });
}

// EN: Name of the human-decision command in the arguments of `aidlc-gate` (an entry of `HUMAN_ONLY_GATE_COMMANDS`), else
// EN: `null`. A one-word entry matches anywhere in the arguments, a subcommand pair matches as adjacent words.
// RU: Имя команды решения человека в аргументах `aidlc-gate` (запись `HUMAN_ONLY_GATE_COMMANDS`), иначе `null`. Запись из
// RU: одного слова совпадает в любом месте аргументов, пара подкоманд - как соседние слова.
export function humanOnlyCommand(args: readonly string[]): string | null {
  for (const entry of HUMAN_ONLY_GATE_COMMANDS) {
    const [first = "", second] = entry.split(" ");
    if (second === undefined) {
      if (args.includes(first)) {
        return entry;
      }
    } else if (second.startsWith("--")) {
      // EN: The option form (`lock --upstream`) records a human approval; the command without the option does not.
      // RU: Форма с опцией (`lock --upstream`) фиксирует решение человека; команда без опции - нет.
      if (args.includes(first) && mayGiveOption(args, second)) {
        return entry;
      }
    } else {
      const position = args.indexOf(first);
      if (position !== -1 && args[position + 1] === second) {
        return entry;
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// EN: Worker guard and level raise guard (story worker-human-only-guard).
// RU: Защита рабочих и защита от повышения уровня (история worker-human-only-guard).
// ---------------------------------------------------------------------------

const RUN_WORD = /^aidlc-run(?:\.js|\.ts)?$/;
// EN: The text names a gate or run command; quotes and backslashes are removed first, as the shell removes them.
// RU: Текст называет команду ворот или запуска; кавычки и обратные косые черты сначала удаляются, как их удаляет оболочка.
const GATE_OR_RUN = /aidlc-(?:gate|run)/;
const RUN_MENTION = /aidlc-run/;
const SHELL_NAMES = new Set(["bash", "sh", "zsh", "dash", "ksh", "fish"]);
// EN: A command word known only at run time: an expansion, a substitution, a glob or a brace expansion.
// RU: Слово команды, известное только при запуске: подстановка, подстановка команды, шаблон или фигурные скобки.
const EXPANDING = /[$`*?[{]/;
// EN: A program word whose name is known only at run time: its last path segment holds an expansion, a command
// EN: substitution, a glob, a brace expansion or ANSI-C quoting (`aidlc-g?te`, `$G`, `$(echo x)`, `aidlc-ga$''te`).
// RU: Слово программы, имя которой известно только при запуске: его последний сегмент пути содержит подстановку,
// RU: подстановку команды, шаблон, фигурные скобки или ANSI-C кавычки (`aidlc-g?te`, `$G`, `$(echo x)`, `aidlc-ga$''te`).
const RUN_TIME_NAME = /[$`*?[\]{}()]/;
// EN: The test builtins are literal program words even though their names are bracket characters.
// RU: Встроенные команды проверки - литеральные слова программы, хотя их имена состоят из скобок.
const TEST_BUILTINS = new Set(["[", "[["]);
const AUTONOMY_MENTION = /\bautonomy\b/;
const ASSIGNMENT_WORD = /^[A-Za-z_][A-Za-z0-9_]*=/;
// EN: Commands that run a script file: a shell with a script operand, `source` and `.`.
// RU: Команды, выполняющие файл скрипта: оболочка с операндом-скриптом, `source` и `.`.
const SOURCE_WORDS = new Set(["source", "."]);
const APPROVAL_OPTION = /^--(?:approved-by|decided-by)(?:=|$)/;
// EN: `aidlc-run` commands that answer or route a question; only the coordinator session runs them.
// RU: Команды `aidlc-run`, отвечающие на вопрос или распределяющие его; их выполняет только сессия координатора.
const COORDINATOR_RUN_COMMANDS = new Set(["answer", "inbox", "mcp"]);
/**
 * EN: Options of a command that runs the command given in its arguments (`env -u AIDLC_ROLE aidlc-gate ...`, `sudo`,
 * EN: `node <script>`), as words or as a command string (`script -qc "<line>"`, `su -c "<line>"`, `ssh host "<line>"`).
 * EN: Short options are letters, so a cluster (`-oL`, `-qc`) is read letter by letter: a value letter takes the rest of
 * EN: the cluster or, at its end, the next word. An option outside the table is unknown and fails closed (see `launch`).
 * RU: Опции команды, запускающей команду из своих аргументов (`env -u AIDLC_ROLE aidlc-gate ...`, `sudo`,
 * RU: `node <скрипт>`), словами или строкой команды (`script -qc "<строка>"`, `su -c "<строка>"`, `ssh host "<строка>"`).
 * RU: Короткие опции - буквы, поэтому группа (`-oL`, `-qc`) читается по буквам: буква со значением берет остаток группы
 * RU: или, в ее конце, следующее слово. Опция вне таблицы неизвестна и ведет к запрету при сомнении (см. `launch`).
 */
interface LauncherSpec {
  // EN: Short option letters that take a value.
  // RU: Буквы коротких опций со значением.
  readonly values?: string;
  // EN: Short option letters that take no value.
  // RU: Буквы коротких опций без значения.
  readonly flags?: string;
  readonly longValues?: readonly string[];
  readonly longFlags?: readonly string[];
  // EN: Options whose value is a command line (`-c`, `--command`, `-S`).
  // RU: Опции, значение которых - командная строка (`-c`, `--command`, `-S`).
  readonly commands?: readonly string[];
  // EN: Operands of the launcher itself before the program (the duration of `timeout`, the lock file of `flock`).
  // RU: Собственные операнды запускающей программы перед программой (длительность `timeout`, файл блокировки `flock`).
  readonly operands?: number;
  // EN: False when no word is the program (`su`, `script`): every word is read as an option, an operand or a tool word.
  // RU: False, если ни одно слово не является программой (`su`, `script`): каждое слово читается как опция, операнд или
  // RU: слово программы ворот.
  readonly program?: boolean;
  // EN: `-<digits>` is an option without a value (`nice -5`).
  // RU: `-<цифры>` - опция без значения (`nice -5`).
  readonly numeric?: boolean;
  // EN: `NAME=value` words before the program are assignments (`env`, `sudo`).
  // RU: Слова `ИМЯ=значение` перед программой - присваивания (`env`, `sudo`).
  readonly assignments?: boolean;
  // EN: The words after the options are joined and parsed again by a shell on another host (`ssh`), so the quote marks
  // EN: of the local line say nothing about them.
  // RU: Слова после опций склеиваются и заново разбираются оболочкой на другом узле (`ssh`), поэтому метки кавычек
  // RU: локальной строки ничего о них не говорят.
  readonly remote?: boolean;
}

const NODE_OPTIONS: LauncherSpec = {
  values: "eprC",
  flags: "icvh",
  longValues: [
    "--eval",
    "--print",
    "--require",
    "--import",
    "--loader",
    "--experimental-loader",
    "--conditions",
    "--input-type",
    "--title",
    "--inspect-port",
    "--env-file",
    "--watch-path",
    "--test-name-pattern",
    "--test-reporter",
    "--test-reporter-destination",
    "--redirect-warnings",
    "--disable-warning",
    "--tsconfig",
  ],
  longFlags: [
    "--test",
    "--watch",
    "--inspect",
    "--inspect-brk",
    "--enable-source-maps",
    "--no-warnings",
    "--no-deprecation",
    "--trace-warnings",
    "--trace-uncaught",
    "--throw-deprecation",
    "--pending-deprecation",
    "--expose-gc",
    "--experimental-vm-modules",
    "--experimental-strip-types",
    "--preserve-symlinks",
    "--abort-on-uncaught-exception",
    "--frozen-intrinsics",
    "--interactive",
    "--check",
    "--no-cache",
    "--version",
    "--help",
  ],
};

const SU_OPTIONS: LauncherSpec = {
  values: "cgGswuC",
  flags: "lmpfP",
  longValues: [
    "--command",
    "--session-command",
    "--group",
    "--supp-group",
    "--shell",
    "--whitelist-environment",
    "--user",
  ],
  longFlags: ["--login", "--preserve-environment", "--fast", "--pty"],
  commands: ["-c", "--command", "-C", "--session-command"],
  program: false,
};

const LAUNCHER_OPTIONS: ReadonlyMap<string, LauncherSpec> = new Map<
  string,
  LauncherSpec
>([
  [
    "env",
    {
      values: "uCS",
      flags: "i0v",
      longValues: ["--unset", "--chdir", "--split-string"],
      longFlags: [
        "--ignore-environment",
        "--null",
        "--debug",
        "--block-signal",
        "--default-signal",
        "--ignore-signal",
        "--list-signal-handling",
      ],
      commands: ["-S", "--split-string"],
      assignments: true,
    },
  ],
  ["nice", { values: "n", longValues: ["--adjustment"], numeric: true }],
  ["nohup", {}],
  [
    "timeout",
    {
      values: "sk",
      flags: "v",
      longValues: ["--signal", "--kill-after"],
      longFlags: ["--foreground", "--preserve-status", "--verbose"],
      operands: 1,
    },
  ],
  ["stdbuf", { values: "ioe", longValues: ["--input", "--output", "--error"] }],
  ["setsid", { flags: "cfw", longFlags: ["--ctty", "--fork", "--wait"] }],
  [
    "sudo",
    {
      values: "ugCDhprtUT",
      flags: "EHnSbiskKABPlveV",
      longValues: [
        "--user",
        "--group",
        "--close-from",
        "--chdir",
        "--host",
        "--prompt",
        "--role",
        "--type",
        "--other-user",
        "--command-timeout",
      ],
      longFlags: [
        "--preserve-env",
        "--set-home",
        "--non-interactive",
        "--stdin",
        "--background",
        "--login",
        "--shell",
        "--reset-timestamp",
        "--remove-timestamp",
        "--askpass",
        "--bell",
        "--preserve-groups",
        "--list",
        "--validate",
        "--edit",
      ],
      assignments: true,
    },
  ],
  ["doas", { values: "uC", flags: "nsL" }],
  // EN: The parser drops the reserved words `time`, `command`, `exec` and `nohup`; their options stay (see `RESERVED_OPTIONS`).
  // RU: Разборщик удаляет зарезервированные слова `time`, `command`, `exec` и `nohup`; их опции остаются (см. `RESERVED_OPTIONS`).
  ["command", { flags: "pvV" }],
  ["exec", { values: "a", flags: "cl" }],
  [
    "time",
    {
      values: "fo",
      flags: "pavq",
      longValues: ["--format", "--output"],
      longFlags: ["--append", "--verbose", "--quiet", "--portability"],
    },
  ],
  ["builtin", {}],
  [
    "ionice",
    {
      values: "cnpPu",
      flags: "t",
      longValues: ["--class", "--classdata", "--pid", "--pgid", "--uid"],
      longFlags: ["--ignore"],
    },
  ],
  [
    "chrt",
    {
      values: "TPD",
      flags: "bdfiorRamvp",
      longValues: ["--sched-runtime", "--sched-period", "--sched-deadline"],
      longFlags: [
        "--batch",
        "--deadline",
        "--fifo",
        "--idle",
        "--other",
        "--rr",
        "--reset-on-fork",
        "--all-tasks",
        "--max",
        "--verbose",
        "--pid",
      ],
      operands: 1,
    },
  ],
  [
    "taskset",
    {
      flags: "acp",
      longFlags: ["--all-tasks", "--cpu-list", "--pid"],
      operands: 1,
    },
  ],
  [
    "flock",
    {
      values: "wEc",
      flags: "sxeunoFv",
      longValues: ["--timeout", "--wait", "--conflict-exit-code", "--command"],
      longFlags: [
        "--shared",
        "--exclusive",
        "--unlock",
        "--nonblock",
        "--nb",
        "--close",
        "--no-fork",
        "--verbose",
      ],
      commands: ["-c", "--command"],
      operands: 1,
    },
  ],
  [
    "npx",
    {
      values: "pcw",
      flags: "yq",
      longValues: [
        "--package",
        "--call",
        "--workspace",
        "--cache",
        "--userconfig",
        "--registry",
        "--loglevel",
      ],
      longFlags: [
        "--yes",
        "--no",
        "--quiet",
        "--silent",
        "--workspaces",
        "--include-workspace-root",
        "--ignore-existing",
        "--no-install",
        "--prefer-offline",
        "--prefer-online",
        "--offline",
      ],
      commands: ["-c", "--call"],
    },
  ],
  ["node", NODE_OPTIONS],
  ["nodejs", NODE_OPTIONS],
  ["tsx", NODE_OPTIONS],
  [
    "script",
    {
      values: "cEomIOBT",
      flags: "aefqh",
      longValues: [
        "--command",
        "--echo",
        "--output-limit",
        "--logging-format",
        "--log-in",
        "--log-out",
        "--log-io",
        "--log-timing",
      ],
      longFlags: ["--append", "--return", "--flush", "--force", "--quiet"],
      commands: ["-c", "--command"],
      program: false,
    },
  ],
  ["su", SU_OPTIONS],
  ["runuser", SU_OPTIONS],
  ["sg", { values: "c", commands: ["-c"], operands: 1 }],
  [
    "watch",
    {
      values: "nq",
      flags: "bceCdgprtwx",
      longValues: ["--interval", "--equexit"],
      longFlags: [
        "--beep",
        "--color",
        "--no-color",
        "--differences",
        "--errexit",
        "--chgexit",
        "--precise",
        "--no-title",
        "--no-wrap",
        "--exec",
      ],
    },
  ],
  [
    "ssh",
    {
      values: "bcDEeFIiJLlmOopQRSWwB",
      flags: "46AaCfGgKkMNnqsTtVvXxYy",
      operands: 1,
      remote: true,
    },
  ],
  ["unbuffer", { flags: "p" }],
  [
    "chroot",
    {
      longValues: ["--userspec", "--groups"],
      longFlags: ["--skip-chdir"],
      operands: 1,
    },
  ],
  [
    "nsenter",
    {
      values: "tSG",
      flags: "amuinpUCTrwFZe",
      longValues: ["--target", "--setuid", "--setgid"],
      longFlags: [
        "--all",
        "--mount",
        "--uts",
        "--ipc",
        "--net",
        "--pid",
        "--user",
        "--cgroup",
        "--time",
        "--root",
        "--wd",
        "--no-fork",
        "--preserve-credentials",
      ],
    },
  ],
  [
    "unshare",
    {
      values: "SGRw",
      flags: "muinpUCTfrc",
      longValues: ["--setuid", "--setgid", "--root", "--wd", "--propagation"],
      longFlags: [
        "--mount",
        "--uts",
        "--ipc",
        "--net",
        "--pid",
        "--user",
        "--cgroup",
        "--time",
        "--fork",
        "--map-root-user",
        "--map-current-user",
        "--mount-proc",
        "--kill-child",
      ],
    },
  ],
  [
    "strace",
    {
      values: "oepsabEIOPSUuX",
      flags: "fcCdDFhiknqrtTvVwxyzZ",
    },
  ],
  [
    "ltrace",
    {
      values: "oepsalLnuxADFw",
      flags: "cCfhirStTV",
    },
  ],
  ["firejail", { longFlags: ["--quiet", "--noprofile", "--private"] }],
  [
    "systemd-run",
    {
      values: "upEMH",
      flags: "tPqGrdS",
      longValues: [
        "--unit",
        "--property",
        "--setenv",
        "--machine",
        "--host",
        "--description",
        "--slice",
        "--uid",
        "--gid",
        "--nice",
        "--working-directory",
      ],
      longFlags: [
        "--user",
        "--system",
        "--scope",
        "--pty",
        "--pipe",
        "--quiet",
        "--collect",
        "--wait",
        "--remain-after-exit",
        "--same-dir",
        "--no-block",
        "--no-ask-password",
        "--shell",
      ],
    },
  ],
  [
    "xvfb-run",
    {
      values: "nsefpw",
      flags: "al",
      longValues: [
        "--server-num",
        "--server-args",
        "--error-file",
        "--auth-file",
        "--xauth-protocol",
        "--wait",
      ],
      longFlags: ["--auto-servernum", "--listen-tcp"],
    },
  ],
  [
    "faketime",
    {
      values: "p",
      flags: "mf",
      longValues: ["--date-prog"],
      longFlags: ["--exclude-monotonic", "--disable-shm"],
      operands: 1,
    },
  ],
]);

// EN: Options left at the front of a simple command by a reserved word the parser drops: `time -p`, `command -p`,
// EN: `exec -a <name>`, `exec -cl`.
// RU: Опции, оставленные в начале простой команды зарезервированным словом, которое удаляет разборщик: `time -p`,
// RU: `command -p`, `exec -a <имя>`, `exec -cl`.
const RESERVED_OPTIONS: LauncherSpec = { values: "a", flags: "pvVcl" };
// EN: Commands that append arguments at run time to the command they run.
// RU: Команды, добавляющие при запуске аргументы к запускаемой команде.
const FILLING_LAUNCHERS = new Set(["xargs", "find"]);
const FIND_EXEC = new Set(["-exec", "-execdir", "-ok", "-okdir"]);
const MAX_NESTING = 2;

/**
 * EN: Inputs of the worker guard and the raise guard. `root` is the work tree of the hook call, `null` when the working
 * EN: directory lies outside any work tree; `vars` is the environment of the hook process.
 * RU: Входные данные защиты рабочих и защиты от повышения уровня. `root` - рабочее дерево вызова хука, `null`, если рабочий
 * RU: каталог вне рабочих деревьев; `vars` - окружение процесса хука.
 */
export interface DecisionContext {
  readonly root: string | null;
  readonly cwd: string;
  readonly caller: Caller;
  readonly vars?: Readonly<Record<string, string | undefined>>;
}

// EN: One `aidlc-gate` or `aidlc-run` invocation found in a simple command, or a program whose name is known only at run
// EN: time (`run-time`), which may be either of them.
// RU: Один вызов `aidlc-gate` или `aidlc-run`, найденный в простой команде, или программа, имя которой известно только при
// RU: запуске (`run-time`) и которая может оказаться любой из них.
interface Invocation {
  readonly tool: "aidlc-gate" | "aidlc-run" | "run-time";
  // EN: The program word as written (after quote removal).
  // RU: Слово программы в записанном виде (после удаления кавычек).
  readonly program: string;
  readonly args: readonly string[];
  // EN: More arguments are appended at run time (`xargs`, `find -exec`).
  // RU: Дополнительные аргументы добавляются при запуске (`xargs`, `find -exec`).
  readonly filled: boolean;
  // EN: The arguments with the characters made literal by quoting replaced by marks (see `markLiteral`), position by
  // EN: position with `args`; absent when the quoting of the words is not known.
  // RU: Аргументы, в которых символы, ставшие литеральными из-за кавычек, заменены метками (см. `markLiteral`), позиция в
  // RU: позицию с `args`; отсутствует, если кавычки слов неизвестны.
  readonly marked?: readonly string[];
}

interface Scan {
  readonly invocations: Invocation[];
  // EN: Program words of the simple command and of the command strings read inside it, as written (after quote removal).
  // RU: Слова программ простой команды и прочитанных в ней строк команд в записанном виде (после удаления кавычек).
  readonly programs: string[];
  // EN: Arguments of every `eval` found, as written (after quote removal).
  // RU: Аргументы каждого найденного `eval` в записанном виде (после удаления кавычек).
  readonly evalArgs: string[];
  // EN: The caller is a worker: every command string given to a launcher or a shell is read, not only one naming the tools.
  // RU: Вызывающий - рабочий: читается каждая строка команды, переданная запускающей программе или оболочке, а не только
  // RU: называющая программы ворот.
  readonly worker: boolean;
  // EN: A command string given to a launcher names a gate or run command but cannot be parsed or read as an invocation.
  // RU: Строка команды, переданная запускающей программе, называет команду ворот или запуска, но не разбирается как вызов.
  hidden: boolean;
  // EN: Marked words (see `markLiteral`) of the simple commands whose quoting is known, keyed by their parsed words.
  // RU: Помеченные слова (см. `markLiteral`) простых команд с известными кавычками, по их разобранным словам.
  readonly marked: Map<readonly string[], readonly string[]>;
}

const unquoted = (text: string): string => text.replace(/["'\\]/g, "");

// EN: The text as one single-quoted shell word. RU: Текст как одно слово оболочки в одинарных кавычках.
const singleQuoted = (text: string): string =>
  `'${text.replace(/'/g, "'\\''")}'`;

// EN: Characters a mark may stand for: the `$` and backtick expansions and the glob and brace characters. Mark `n` is
// EN: the private use character U+E000 + `n`, which the parser treats as an ordinary character.
// RU: Символы, которые может замещать метка: подстановки `$` и обратной кавычки и символы шаблонов и фигурных скобок.
// RU: Метка `n` - символ частного использования U+E000 + `n`, который разборщик считает обычным символом.
const MARKABLE = "$`*?[]{}";
const GLOB_OR_BRACE = "*?[]{}";
const MARK_BASE = 0xe000;
const MARKS = /[\ue000-\ue007]/g;

const mark = (character: string): string =>
  String.fromCharCode(MARK_BASE + MARKABLE.indexOf(character));

// EN: The text with every mark replaced by the character it stands for.
// RU: Текст, в котором каждая метка заменена замещаемым ею символом.
const unmarked = (text: string): string =>
  text.replace(MARKS, (found) =>
    MARKABLE.charAt(found.charCodeAt(0) - MARK_BASE),
  );

/**
 * EN: Marks the characters of one shell level that quoting makes literal: inside single quotes `$`, backticks, glob and
 * EN: brace characters; inside double quotes glob and brace characters (`$` and backticks still expand there). Unquoted
 * EN: characters are kept. From a construct whose extent this reading does not track (a backtick, `$(`, `${`, `$[`,
 * EN: `$'`, `((`, a heredoc, a comment) the rest of the text is kept unmarked, so its words keep every expansion
 * EN: character; a backslash and the character after it are kept.
 * RU: Помечает символы одного уровня оболочки, которые кавычки делают литеральными: внутри одинарных кавычек `$`,
 * RU: обратные кавычки, символы шаблонов и фигурных скобок; внутри двойных кавычек символы шаблонов и фигурных скобок
 * RU: (`$` и обратные кавычки там по-прежнему раскрываются). Символы без кавычек сохраняются. Начиная с конструкции,
 * RU: границы которой это чтение не отслеживает (обратная кавычка, `$(`, `${`, `$[`, `$'`, `((`, heredoc, комментарий),
 * RU: остаток текста остается без меток, поэтому его слова сохраняют все символы раскрытия; обратная косая черта и
 * RU: следующий за ней символ сохраняются.
 */
function markLiteral(text: string): string {
  let marked = "";
  let quote: string | null = null;
  for (let at = 0; at < text.length; at += 1) {
    const character = text.charAt(at);
    const next = text.charAt(at + 1);
    if (quote === "'") {
      quote = character === "'" ? null : quote;
      marked += MARKABLE.includes(character) ? mark(character) : character;
      continue;
    }
    if (character === "\\") {
      marked += character + next;
      at += 1;
      continue;
    }
    const untracked =
      character === "`" ||
      (character === "$" && next !== "" && "({['".includes(next)) ||
      (quote === null &&
        (character === "#" ||
          (character === "<" && next === "<") ||
          (character === "(" && next === "(")));
    if (untracked) {
      return marked + text.slice(at);
    }
    if (quote === '"') {
      quote = character === '"' ? null : quote;
      marked += GLOB_OR_BRACE.includes(character) ? mark(character) : character;
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
    }
    marked += character;
  }
  return marked;
}

// EN: Records the marked words of `parsed`, the parse of a text, from the parse of the marked text one shell level down,
// EN: where a shell wrapper or `eval` is not unwrapped, so every word is read with the quoting of its own level. Nothing
// EN: is recorded unless both parses hold the same commands with the same words after unmarking.
// RU: Записывает помеченные слова `parsed` - разбора текста - по разбору помеченного текста на уровень оболочки ниже, где
// RU: обертка оболочки или `eval` не раскрывается, поэтому каждое слово читается по кавычкам своего уровня. Ничего не
// RU: записывается, если оба разбора не содержат одинаковые команды с одинаковыми словами после снятия меток.
function recordMarked(
  text: string,
  parsed: ParsedCommandLine,
  into: Map<readonly string[], readonly string[]>,
): void {
  const level = parseCommandLine(`sh -c ${singleQuoted(markLiteral(text))}`);
  if (level.unparsable || level.commands.length !== parsed.commands.length) {
    return;
  }
  const pairs: [readonly string[], readonly string[]][] = [];
  for (const [index, command] of parsed.commands.entries()) {
    const words = level.commands[index]?.words ?? [];
    if (
      words.length !== command.words.length ||
      words.some((word, at) => unmarked(word) !== command.words[at])
    ) {
      return;
    }
    pairs.push([command.words, words]);
  }
  for (const [words, marked] of pairs) {
    into.set(words, marked);
  }
}

// EN: The invocation with its marked arguments when the marked words of `words` are recorded.
// RU: Вызов с помеченными аргументами, если помеченные слова `words` записаны.
function withMarked(
  invocation: Invocation,
  words: readonly string[],
  position: number,
  scan: Scan,
): Invocation {
  const marked = scan.marked.get(words);
  return marked === undefined
    ? invocation
    : { ...invocation, marked: marked.slice(position + 1) };
}

/**
 * EN: True for a worker: a role run (`agentId` set) or a hook process whose `AIDLC_ROLE` is non-empty and not exactly
 * EN: `coordinator` (`isWorkerRole`, the predicate the gate refusal uses too); any other value fails closed.
 * RU: True для рабочего: запуск роли (задан `agentId`) или процесс хука, у которого `AIDLC_ROLE` непуст и не равен в
 * RU: точности `coordinator` (`isWorkerRole`, тот же предикат, что и в отказе ворот); любое другое значение трактуется
 * RU: как рабочий.
 */
export function isWorker(
  caller: Caller,
  vars: Readonly<Record<string, string | undefined>> | undefined,
): boolean {
  return caller.agentId !== undefined || isWorkerRole(vars);
}

// EN: True for a program word whose name is known only at run time (see `RUN_TIME_NAME`).
// RU: True для слова программы, имя которой известно только при запуске (см. `RUN_TIME_NAME`).
const isRunTimeProgram = (word: string): boolean =>
  !TEST_BUILTINS.has(word) && RUN_TIME_NAME.test(baseName(word));

function toolAt(
  words: readonly string[],
  position: number,
  filled: boolean,
): Invocation | null {
  const program = words[position] ?? "";
  const name = baseName(program);
  const args = words.slice(position + 1);
  if (GATE_WORD.test(name)) {
    return { tool: "aidlc-gate", program, args, filled };
  }
  if (RUN_WORD.test(name)) {
    return { tool: "aidlc-run", program, args, filled };
  }
  return null;
}

// EN: A program word known only at run time at `position`, else `null`.
// RU: Слово программы, известное только при запуске, в позиции `position`, иначе `null`.
function runTimeAt(
  words: readonly string[],
  position: number,
  filled: boolean,
): Invocation | null {
  const program = words[position] ?? "";
  return isRunTimeProgram(program)
    ? { tool: "run-time", program, args: words.slice(position + 1), filled }
    : null;
}

// EN: Position of the command run by `xargs` or `find -exec`, or -1.
// RU: Позиция команды, запускаемой `xargs` или `find -exec`, либо -1.
function filledCommandPosition(words: readonly string[]): number {
  if (baseName(words[0] ?? "") === "find") {
    const exec = words.findIndex((word) => FIND_EXEC.has(word));
    return exec === -1 ? -1 : exec + 1;
  }
  const position = xargsCommandIndex(words.slice(1));
  return position === -1 ? -1 : position + 1;
}

// EN: How a launcher reads one option word: an option without a value, an option whose value is `inline` (`-oL`,
// EN: `--signal=KILL`) or the next word (`inline` is `null`), or an option outside its table.
// RU: Как запускающая программа читает одно слово опции: опция без значения, опция со значением `inline` (`-oL`,
// RU: `--signal=KILL`) или в следующем слове (`inline` равен `null`), либо опция вне ее таблицы.
type OptionRead =
  | { readonly kind: "flag" }
  | { readonly kind: "unknown" }
  | {
      readonly kind: "value";
      readonly name: string;
      readonly inline: string | null;
    };

function readOption(spec: LauncherSpec, word: string): OptionRead {
  if (word.startsWith("--")) {
    const equals = word.indexOf("=");
    const name = equals === -1 ? word : word.slice(0, equals);
    if (spec.longValues?.includes(name) === true) {
      return {
        kind: "value",
        name,
        inline: equals === -1 ? null : word.slice(equals + 1),
      };
    }
    // EN: A long option with `=` carries its own value. RU: Длинная опция с `=` несет свое значение.
    return equals !== -1 || spec.longFlags?.includes(name) === true
      ? { kind: "flag" }
      : { kind: "unknown" };
  }
  if (spec.numeric === true && /^-[0-9]+$/.test(word)) {
    return { kind: "flag" };
  }
  for (let at = 1; at < word.length; at += 1) {
    const letter = word.charAt(at);
    if (spec.values?.includes(letter) === true) {
      const rest = word.slice(at + 1);
      return {
        kind: "value",
        name: `-${letter}`,
        inline: rest === "" ? null : rest,
      };
    }
    if (spec.flags?.includes(letter) !== true) {
      return { kind: "unknown" };
    }
  }
  return { kind: "flag" };
}

// EN: A leading `$CLAUDE_PROJECT_DIR/` is the project directory of the hook call, a known prefix of a program path.
// RU: Ведущий `$CLAUDE_PROJECT_DIR/` - каталог проекта вызова хука, известный префикс пути программы.
const PROJECT_DIR_PREFIX = /^\$(?:CLAUDE_PROJECT_DIR|\{CLAUDE_PROJECT_DIR\})\//;
// EN: Characters that make a program word text known only at run time: an expansion, a substitution, a glob, a brace.
// RU: Символы, из-за которых текст слова программы известен только при запуске: подстановка, шаблон, фигурные скобки.
const NOT_LITERAL = /[$`*?[\]{}]/;

// EN: True for a program word that is literal text: no expansion, substitution, glob or brace after the known prefix.
// RU: True для слова программы, являющегося литеральным текстом: без подстановок, шаблонов и скобок после известного префикса.
const isLiteralProgram = (word: string): boolean =>
  TEST_BUILTINS.has(word) ||
  !NOT_LITERAL.test(word.replace(PROJECT_DIR_PREFIX, ""));

// EN: Reads a command string given to a launcher or a shell as a command line. A string naming the tools is read when
// EN: `command` is set (the value of a command option, a shell `-c` string, a program word with blanks) or when it holds
// EN: a blank, and marks the scan hidden when it yields no invocation; for a worker every `command` string is read.
// RU: Читает строку команды, переданную запускающей программе или оболочке, как командную строку. Строка, называющая
// RU: программы ворот, читается, если задан `command` (значение опции команды, строка `-c` оболочки, слово программы с
// RU: пробелами) или если в ней есть пробел, и помечает просмотр скрытым, если вызова в ней нет; для рабочего читается
// RU: каждая строка `command`.
function commandString(
  text: string,
  depth: number,
  filled: boolean,
  scan: Scan,
  command: boolean,
): void {
  const names = GATE_OR_RUN.test(unquoted(text));
  const read = command ? names || scan.worker : names && /\s/.test(text);
  if (!read) {
    return;
  }
  const before = scan.invocations.length;
  const nested = parseCommandLine(text);
  // EN: No marks are recorded for a nested string: the enclosing double quotes of the outer line expand `$(...)` and
  // EN: backticks before the inner shell reads its single quotes, and the quoting of the outer level is not known
  // EN: here, so the arguments of a nested gate invocation are read fail closed (see `expandedArgument`).
  // RU: Для вложенной строки метки не записываются: внешние двойные кавычки раскрывают `$(...)` и обратные кавычки до
  // RU: того, как внутренняя оболочка прочтет свои одинарные, а кавычки внешнего уровня здесь неизвестны, поэтому
  // RU: аргументы вложенного вызова ворот читаются с запретом при сомнении (см. `expandedArgument`).
  if (depth < MAX_NESTING && !nested.unparsable) {
    for (const inner of nested.commands) {
      collectInvocations(inner.words, depth + 1, filled, scan);
    }
  }
  if (names && scan.invocations.length === before) {
    scan.hidden = true;
  }
}

// EN: Position of the `-c` command string of a shell whose program word is at `position`, or -1 (a script or input).
// RU: Позиция строки команды `-c` оболочки, слово программы которой в позиции `position`, либо -1 (скрипт или ввод).
function shellCommandIndex(words: readonly string[], position: number): number {
  let hasC = false;
  for (let at = position + 1; at < words.length; at += 1) {
    const word = words[at] ?? "";
    if (word === "--") {
      return hasC ? at + 1 : -1;
    }
    if (word === "--rcfile" || word === "--init-file") {
      at += 1;
    } else if (!word.startsWith("--")) {
      if (!/^[-+][A-Za-z]+$/.test(word)) {
        return hasC ? at : -1;
      }
      if (word.startsWith("-") && word.includes("c")) {
        hasC = true;
      }
      if (/[oO]$/.test(word)) {
        at += 1;
      }
    }
  }
  return -1;
}

// EN: Reads the words of a launcher from `start` by its option table: options and their values, assignments, the
// EN: launcher's own operands, then the program word. After an option outside the table the next word may be its value
// EN: or the program: a tool word or a word known only at run time is recorded as a program and the scan goes on.
// RU: Читает слова запускающей программы с `start` по ее таблице опций: опции и их значения, присваивания, собственные
// RU: операнды, затем слово программы. После опции вне таблицы следующее слово может быть ее значением или программой:
// RU: слово программы ворот или слово, известное только при запуске, записывается как программа, и просмотр продолжается.
function launch(
  words: readonly string[],
  start: number,
  spec: LauncherSpec,
  depth: number,
  filled: boolean,
  scan: Scan,
): void {
  if (spec.remote === true) {
    scan.marked.delete(words);
  }
  let operands = spec.operands ?? 0;
  let options = true;
  let unknown = false;
  for (let position = start; position < words.length; position += 1) {
    const word = words[position] ?? "";
    if (options && word === "--") {
      options = false;
      unknown = false;
      continue;
    }
    if (options && word.startsWith("-")) {
      const read: OptionRead =
        word === "-" ? { kind: "flag" } : readOption(spec, word);
      unknown = read.kind === "unknown";
      if (read.kind === "value") {
        const value = read.inline ?? words[position + 1];
        if (read.inline === null) {
          position += 1;
        }
        if (value !== undefined) {
          commandString(
            value,
            depth,
            filled,
            scan,
            spec.commands?.includes(read.name) === true,
          );
        }
      }
      continue;
    }
    if (unknown) {
      unknown = false;
      if (
        toolAt(words, position, filled) !== null ||
        isRunTimeProgram(word) ||
        !isLiteralProgram(word)
      ) {
        programAt(words, position, depth, filled, scan);
      }
      continue;
    }
    if (spec.assignments === true && ASSIGNMENT_WORD.test(word)) {
      continue;
    }
    if (operands > 0) {
      operands -= 1;
      commandString(word, depth, filled, scan, false);
      continue;
    }
    if (spec.program === false) {
      const found = toolAt(words, position, filled);
      if (found !== null) {
        scan.invocations.push(withMarked(found, words, position, scan));
        return;
      }
      const runTime = runTimeAt(words, position, filled);
      if (runTime !== null) {
        scan.invocations.push(withMarked(runTime, words, position, scan));
      } else {
        commandString(word, depth, filled, scan, false);
      }
      continue;
    }
    programAt(words, position, depth, filled, scan);
    return;
  }
}

// EN: Reads the program word at `position` and what it runs: a gate or run tool, a program known only at run time, the
// EN: command of `xargs` / `find -exec`, the program of a launcher, the `-c` string of a shell. The arguments of any
// EN: other program are its own and are not read as program words.
// RU: Читает слово программы в позиции `position` и то, что она запускает: программу ворот или запуска, программу,
// RU: известную только при запуске, команду `xargs` / `find -exec`, программу запускающей программы, строку `-c`
// RU: оболочки. Аргументы любой другой программы принадлежат ей и не читаются как слова программы.
function programAt(
  words: readonly string[],
  position: number,
  depth: number,
  filled: boolean,
  scan: Scan,
): void {
  const word = words[position] ?? "";
  if (position > 0 && /\s/.test(word)) {
    commandString(word, depth, filled, scan, true);
    return;
  }
  scan.programs.push(word);
  const found =
    toolAt(words, position, filled) ?? runTimeAt(words, position, filled);
  if (found !== null) {
    scan.invocations.push(withMarked(found, words, position, scan));
    return;
  }
  const name = baseName(word);
  if (name === "eval") {
    scan.evalArgs.push(...words.slice(position + 1));
    return;
  }
  if (name === "coproc") {
    // EN: `coproc [NAME] command`: the command runs in a coprocess; NAME is an optional first word, so both are read.
    // RU: `coproc [ИМЯ] команда`: команда выполняется в сопроцессе; ИМЯ - необязательное первое слово, поэтому читаются оба.
    for (const offset of [1, 2]) {
      if (position + offset < words.length) {
        programAt(words, position + offset, depth, filled, scan);
      }
    }
    return;
  }
  if (name === "trap") {
    // EN: `trap [-lp] [--] 'commands' SIGNAL...`: the first operand is a command string that the shell runs later.
    // RU: `trap [-lp] [--] 'команды' СИГНАЛ...`: первый операнд - строка команд, которую оболочка выполнит позже.
    const action = words
      .slice(position + 1)
      .find((word) => word !== "--" && !/^-[a-zA-Z]+$/.test(word));
    if (action !== undefined) {
      commandString(action, depth, filled, scan, true);
    }
    return;
  }
  if (FILLING_LAUNCHERS.has(name)) {
    const rest = words.slice(position);
    const at = filledCommandPosition(rest);
    if (at !== -1) {
      programAt(rest, at, depth, true, scan);
    }
    return;
  }
  const spec = LAUNCHER_OPTIONS.get(name);
  if (spec !== undefined) {
    launch(words, position + 1, spec, depth, filled, scan);
    return;
  }
  if (SHELL_NAMES.has(name)) {
    const at = shellCommandIndex(words, position);
    if (at !== -1) {
      commandString(words[at] ?? "", depth, filled, scan, true);
    }
  }
}

// EN: Collects the gate and run invocations and the program words of one simple command. Words that start with an
// EN: option are the options of a reserved word the parser dropped (`time -p`, `exec -a <name>`).
// RU: Собирает вызовы ворот и запуска и слова программ одной простой команды. Слова, начинающиеся с опции, - опции
// RU: зарезервированного слова, удаленного разборщиком (`time -p`, `exec -a <имя>`).
function collectInvocations(
  words: readonly string[],
  depth: number,
  filled: boolean,
  scan: Scan,
): void {
  const first = words[0];
  if (first === undefined) {
    return;
  }
  if (first.startsWith("-") && first !== "-") {
    launch(words, 0, RESERVED_OPTIONS, depth, filled, scan);
    return;
  }
  programAt(words, 0, depth, filled, scan);
}

// EN: A shell whose script is not on the command line: read from input, a heredoc or a here-string, or a wrapper left unread.
// RU: Оболочка, скрипт которой не в командной строке: читается из ввода, heredoc или here-string, либо непрочитанная обертка.
function hidesScript(command: SimpleCommand): boolean {
  return command.opaque || readsScriptFromInput(command);
}

// EN: A shell that reads its script from input, a heredoc or a here-string. A worker line with such a shell is denied
// EN: even when its text names no tool, because the script can be built at run time (`... | base64 -d | sh`).
// RU: Оболочка, читающая скрипт из ввода, heredoc или here-string. Строка рабочего с такой оболочкой запрещается, даже
// RU: если в тексте нет имени программы, так как скрипт можно собрать при запуске (`... | base64 -d | sh`).
function readsScriptFromInput(command: SimpleCommand): boolean {
  if (!SHELL_NAMES.has(baseName(command.words[0] ?? ""))) {
    return false;
  }
  if (command.redirects.some((redirect) => redirect.op.startsWith("<<"))) {
    return true;
  }
  return operands(command.words.slice(1)).length === 0;
}

// EN: A command that runs a script file the hook does not read: a shell with a script operand (`sh b.sh`), `source` or `.`.
// RU: Команда, выполняющая файл скрипта, который хук не читает: оболочка с операндом-скриптом (`sh b.sh`), `source` или `.`.
function runsScriptFile(command: SimpleCommand): boolean {
  const name = baseName(command.words[0] ?? "");
  if (SOURCE_WORDS.has(name)) {
    return true;
  }
  return SHELL_NAMES.has(name) && operands(command.words.slice(1)).length > 0;
}

// EN: Positions of the command words: words that are neither options nor the value of the option before them.
// RU: Позиции слов команды: слова, не являющиеся ни опциями, ни значением предшествующей опции.
function commandWordPositions(args: readonly string[]): number[] {
  const positions: number[] = [];
  args.forEach((word, position) => {
    const previous = position === 0 ? "" : (args[position - 1] ?? "");
    const isValue = previous.startsWith("-") && !previous.includes("=");
    if (!word.startsWith("-") && !isValue) {
      positions.push(position);
    }
  });
  return positions;
}

// EN: A marked argument part that expands at run time: an unquoted glob or brace, or a `$` or backtick outside single quotes.
// RU: Помеченная часть аргумента, раскрываемая при запуске: шаблон или фигурная скобка без кавычек либо `$` или обратная
// RU: кавычка вне одинарных кавычек.
const EXPANDED_PART = /[$`*?[{]/;

// EN: An argument of `aidlc-gate` or `aidlc-run` known only at run time, in any position including an option value. With
// EN: the marked arguments a word is judged part by part by its quoting (see `markLiteral`), so quoted text such as
// EN: `--question 'Return [] or null?'` is literal while `--question "$Q"` and an unquoted `[a]` expand. Without them
// EN: (quoting unknown) a word is read fail closed: `$`, a backtick, a brace or a bracket, or a `*` / `?` glob in a word
// EN: without blanks; a blank survives only in a quoted word and every name a glob holding a blank matches holds that
// EN: blank too, so such a word cannot become a subcommand or an option.
// RU: Аргумент `aidlc-gate` или `aidlc-run`, известный только при запуске, в любой позиции, включая значение опции. По
// RU: помеченным аргументам слово оценивается по частям согласно кавычкам (см. `markLiteral`), поэтому текст в кавычках,
// RU: такой как `--question 'Return [] or null?'`, литерален, а `--question "$Q"` и `[a]` без кавычек раскрываются. Без
// RU: них (кавычки неизвестны) слово читается с запретом при сомнении: `$`, обратная кавычка, фигурная или квадратная
// RU: скобка либо шаблон `*` / `?` в слове без пробелов; пробел сохраняется только в слове в кавычках, и каждое имя,
// RU: совпадающее с шаблоном с пробелом, содержит этот пробел, поэтому такое слово не может стать подкомандой или опцией.
function expandedArgument(invocation: Invocation): string | null {
  const { args, marked } = invocation;
  if (marked === undefined) {
    return (
      args.find(
        (word) =>
          /[$`{[]/.test(word) || (/[*?]/.test(word) && !/\s/.test(word)),
      ) ?? null
    );
  }
  const position = marked.findIndex((word) => EXPANDED_PART.test(word));
  return position === -1 ? null : (args[position] ?? null);
}

const recordedByCoordinator = (what: string): string =>
  `${what}; a worker or role run does not record it, it is recorded by the coordinator session (a worker asks with aidlc-run ask)`;

// EN: Deny reason for a worker running a gate command that records a human decision, else `null`.
// RU: Причина запрета для рабочего, выполняющего команду ворот с решением человека, иначе `null`.
function workerGateProblem(
  invocation: Invocation,
  roleRun: boolean,
): string | null {
  const { args } = invocation;
  const human = humanOnlyCommand(args);
  // EN: A recommendation record (CP-A, CP-B, gate resume, procedural conflict) is no human decision; the run-time checks
  // EN: below still apply to it. Only the worker session records it: a role run (`agentId` set) never does.
  // RU: Запись по рекомендации (CP-A, CP-B, возобновление ворот, процедурный конфликт) не является решением человека;
  // RU: проверки времени выполнения ниже к ней все равно применяются. Ее записывает только сессия рабочего: запуск роли
  // RU: (задан `agentId`) не записывает никогда.
  if (human !== null && (roleRun || !isRecommendationArgs(args))) {
    return recordedByCoordinator(
      `aidlc-gate ${human} records a human decision`,
    );
  }
  const approval = args.find((arg) => APPROVAL_OPTION.test(arg));
  if (approval !== undefined) {
    const name = args[commandWordPositions(args)[0] ?? -1] ?? "";
    return recordedByCoordinator(
      `aidlc-gate ${name} with ${approval.split("=")[0] ?? approval} records a human decision`,
    );
  }
  if (invocation.filled) {
    return recordedByCoordinator(
      "aidlc-gate with arguments supplied at run time (xargs, find -exec) may record a human decision",
    );
  }
  const dynamic = expandedArgument(invocation);
  if (dynamic !== null) {
    return recordedByCoordinator(
      `aidlc-gate with the word ${dynamic}, known only at run time, may record a human decision`,
    );
  }
  return null;
}

// EN: Deny reason for a worker running an `aidlc-run` command of the coordinator session, else `null`.
// RU: Причина запрета для рабочего, выполняющего команду `aidlc-run` сессии координатора, иначе `null`.
function workerRunProblem(invocation: Invocation): string | null {
  const { args } = invocation;
  if (invocation.filled) {
    return recordedByCoordinator(
      "aidlc-run with arguments supplied at run time (xargs, find -exec) may answer a question or set the autonomy level",
    );
  }
  const words = commandWordPositions(args).map(
    (position) => args[position] ?? "",
  );
  const routed = words.find((word) => COORDINATOR_RUN_COMMANDS.has(word));
  if (routed !== undefined) {
    return recordedByCoordinator(
      `aidlc-run ${routed} answers or routes a question for a human decision`,
    );
  }
  const autonomy = words.indexOf("autonomy");
  if (autonomy !== -1 && words[autonomy + 1] !== "get") {
    const sub = words[autonomy + 1];
    return recordedByCoordinator(
      `${sub === undefined ? "aidlc-run autonomy" : `aidlc-run autonomy ${sub}`} sets the autonomy level, a human decision`,
    );
  }
  const dynamic = expandedArgument(invocation);
  if (dynamic !== null) {
    return recordedByCoordinator(
      `aidlc-run with the word ${dynamic}, known only at run time, may answer a question or set the autonomy level`,
    );
  }
  return null;
}

const fromTerminal = (what: string): string =>
  `${what}; raising the autonomy level is a human decision: run the command from the terminal with the ! prefix`;

// EN: Arguments of `aidlc-run autonomy set` without the two command words when the invocation may set a level, `null`
// EN: for any other command, or a deny reason when the command words are known only at run time.
// RU: Аргументы `aidlc-run autonomy set` без двух слов команды, если вызов может задать уровень, `null` для любой другой
// RU: команды или причина запрета, если слова команды известны только при запуске.
function levelSetArguments(
  invocation: Invocation,
): readonly string[] | string | null {
  const { args } = invocation;
  const positions = commandWordPositions(args);
  const dynamic = positions.find((position) =>
    EXPANDING.test(args[position] ?? ""),
  );
  if (dynamic !== undefined) {
    return fromTerminal(
      `aidlc-run with the word ${args[dynamic] ?? ""}, known only at run time, may set the autonomy level`,
    );
  }
  const index = positions.findIndex(
    (position) => args[position] === "autonomy",
  );
  const autonomy = positions[index];
  const sub = positions[index + 1];
  if (
    invocation.filled &&
    (positions.length === 0 ||
      (autonomy !== undefined && (sub === undefined || args[sub] === "set")))
  ) {
    return fromTerminal(
      "aidlc-run with arguments supplied at run time (xargs, find -exec) may set the autonomy level",
    );
  }
  if (autonomy === undefined || sub === undefined || args[sub] !== "set") {
    return null;
  }
  return args.filter(
    (_, position) => position !== autonomy && position !== sub,
  );
}

// EN: Deny reason when `aidlc-run autonomy set` raises the level in effect at its scope in any of `roots`, or when a
// EN: raise cannot be ruled out: a word known only at run time, an unknown level or scope, a level that cannot be resolved.
// RU: Причина запрета, если `aidlc-run autonomy set` повышает действующий уровень своей области в любом из `roots`, или
// RU: если повышение нельзя исключить: слово, известное только при запуске, неизвестный уровень или область, неразрешимый уровень.
async function raiseProblem(
  args: readonly string[],
  roots: readonly string[],
): Promise<string | null> {
  for (const [position, word] of args.entries()) {
    const previous = position === 0 ? "" : (args[position - 1] ?? "");
    const freeText =
      previous === "--set-by" ||
      previous === "--reason" ||
      /^--(?:set-by|reason)=/.test(word);
    if (!freeText && EXPANDING.test(word)) {
      return fromTerminal(
        `aidlc-run autonomy set: the word ${word} is known only at run time, so a raise of the level cannot be ruled out`,
      );
    }
  }
  // EN: Loaded lazily and only for this command: the level modules read YAML and must not slow every Bash call.
  // RU: Загружаются лениво и только для этой команды: модули уровня читают YAML и не должны замедлять каждый вызов Bash.
  const [rules, levels] = await Promise.all([
    import("../autonomy/rules.js"),
    import("../autonomy/level.js"),
  ]);
  const level = rules.optionValue(args, "level");
  if (level === undefined || !rules.isAutonomyLevel(level)) {
    return fromTerminal(
      `aidlc-run autonomy set: the requested level ${level ?? "(missing)"} is not one of ${rules.AUTONOMY_LEVELS.join("|")}, so a raise cannot be ruled out`,
    );
  }
  const intent = rules.optionValue(args, "intent");
  if ((intent === undefined) === !rules.hasOption(args, "project")) {
    return fromTerminal(
      "aidlc-run autonomy set: the scope is not exactly one of --intent <id> and --project, so a raise cannot be ruled out",
    );
  }
  const scope =
    intent === undefined ? "the project default" : `intent ${intent}`;
  for (const root of roots) {
    let current: string;
    try {
      current =
        intent === undefined
          ? (await levels.resolveProjectLevel(root)).level
          : (await levels.resolveLevel(root, intent)).level;
    } catch (error) {
      return fromTerminal(
        `aidlc-run autonomy set: the level in effect for ${scope} cannot be resolved (${error instanceof Error ? error.message : String(error)})`,
      );
    }
    if (
      !rules.isAutonomyLevel(current) ||
      rules.levelRank(level) > rules.levelRank(current)
    ) {
      return fromTerminal(
        `aidlc-run autonomy set raises the level of ${scope} from ${current} to ${level}`,
      );
    }
  }
  return null;
}

// EN: Work trees whose level files `aidlc-run autonomy set` may read: the work tree of the hook call and the one of the
// EN: working directory reached through `cd`; `null` when that directory is unknown.
// RU: Рабочие деревья, файлы уровня которых может читать `aidlc-run autonomy set`: дерево вызова хука и дерево рабочего
// RU: каталога после `cd`; `null`, если этот каталог неизвестен.
function levelRoots(cwd: string | null, ctx: DecisionContext): string[] | null {
  if (cwd === null) {
    return null;
  }
  const roots = ctx.root === null ? [] : [ctx.root];
  if (cwd !== ctx.cwd) {
    const other = findWorktreeRoot(cwd, ctx.vars?.["CLAUDE_PROJECT_DIR"] ?? "");
    if (other !== null && !roots.includes(other)) {
      roots.push(other);
    }
  }
  return roots;
}

// EN: Deny reason for `aidlc-run mcp ...` (or a command word known only at run time) from any agent: a grant is a human
// EN: decision, so the developer runs it from the terminal with the `!` prefix.
// RU: Причина запрета для `aidlc-run mcp ...` (или слова команды, известного только при запуске) от любого агента:
// RU: разрешение - решение человека, поэтому разработчик запускает его в терминале с префиксом `!`.
function grantProblem(invocation: Invocation): string | null {
  const { args } = invocation;
  const words = commandWordPositions(args).map(
    (position) => args[position] ?? "",
  );
  if (words.includes("mcp")) {
    return fromTerminal("aidlc-run mcp grant allows one denied MCP call");
  }
  if (words.some((word) => EXPANDING.test(word))) {
    return fromTerminal(
      "aidlc-run with a command word known only at run time may grant an MCP call",
    );
  }
  return null;
}

// EN: Raise guard for one `aidlc-run` invocation, run for every caller.
// RU: Защита от повышения уровня для одного вызова `aidlc-run`, выполняется для любого вызывающего.
async function levelProblem(
  invocation: Invocation,
  cwd: string | null,
  ctx: DecisionContext,
): Promise<string | null> {
  const granted = grantProblem(invocation);
  if (granted !== null) {
    return granted;
  }
  const args = levelSetArguments(invocation);
  if (args === null || typeof args === "string") {
    return args;
  }
  const roots = levelRoots(cwd, ctx);
  if (roots === null) {
    return fromTerminal(
      "aidlc-run autonomy set runs after a cd with a non-static target, so the level in effect cannot be resolved",
    );
  }
  if (roots.length === 0) {
    return fromTerminal(
      "aidlc-run autonomy set runs outside a work tree, so the level in effect cannot be resolved",
    );
  }
  return raiseProblem(args, roots);
}

// EN: Deny reason for a program whose name is known only at run time, else `null`. It may be `aidlc-gate` or `aidlc-run`
// EN: with any arguments, so a worker is always denied; the reason names a human-only command or option found in the
// EN: literal arguments when there is one. For every caller, literal `autonomy` arguments are checked by the raise guard,
// EN: and a line naming `aidlc-run` and `autonomy` cannot rule out a raise.
// RU: Причина запрета для программы, имя которой известно только при запуске, иначе `null`. Это может быть `aidlc-gate`
// RU: или `aidlc-run` с любыми аргументами, поэтому рабочему запрещено всегда; причина называет команду или опцию только
// RU: для человека из литеральных аргументов, если она есть. Для любого вызывающего литеральные аргументы `autonomy`
// RU: проверяет защита от повышения, а строка, называющая `aidlc-run` и `autonomy`, не исключает повышения.
async function runTimeProblem(
  invocation: Invocation,
  line: { readonly named: boolean; readonly text: string },
  worker: boolean,
  cwd: string | null,
  ctx: DecisionContext,
): Promise<string | null> {
  const what = `the program word ${invocation.program} is known only at run time`;
  if (worker && line.named) {
    return recordedByCoordinator(
      `${what} on a line that names aidlc-gate or aidlc-run, so a human decision cannot be ruled out`,
    );
  }
  const { args } = invocation;
  const words = commandWordPositions(args).map(
    (position) => args[position] ?? "",
  );
  if (words.includes("autonomy")) {
    const level = await levelProblem(
      { ...invocation, tool: "aidlc-run" },
      cwd,
      ctx,
    );
    if (level !== null) {
      return level;
    }
  } else if (RUN_MENTION.test(line.text) && AUTONOMY_MENTION.test(line.text)) {
    return fromTerminal(
      `${what} on a line that names aidlc-run and autonomy, so a raise of the level cannot be ruled out`,
    );
  }
  if (!worker) {
    return null;
  }
  const problem =
    workerGateProblem(invocation, ctx.caller.agentId !== undefined) ??
    workerRunProblem(invocation);
  return problem === null
    ? recordedByCoordinator(
        `${what} and may be aidlc-gate or aidlc-run, so a human decision cannot be ruled out`,
      )
    : `${what} and may be aidlc-gate or aidlc-run: ${problem}`;
}

// EN: Deny reason for a worker whose simple commands run `eval` (at any depth, behind launchers and reserved words) or a
// EN: program word that is not literal text, else `null`. The parser unwraps a top-level `eval` and drops the word, so
// EN: the line is parsed once more as the string of a shell wrapper, where every `eval` keeps its words. A read-only
// EN: role (`readOnly`) is denied only an `eval` whose words hold an expansion: the commands of a literal `eval` are the
// EN: unwrapped commands, which the guard and the read-only allowlist read one by one.
// RU: Причина запрета для рабочего, простые команды которого выполняют `eval` (на любой глубине, за запускающими
// RU: программами и зарезервированными словами) или слово программы, не являющееся литеральным текстом, иначе `null`.
// RU: Разборщик раскрывает `eval` верхнего уровня и удаляет это слово, поэтому строка разбирается еще раз как строка
// RU: обертки оболочки, в которой каждый `eval` сохраняет свои слова. Роли только для чтения (`readOnly`) запрещен только
// RU: `eval`, слова которого содержат подстановку: команды литерального `eval` - это раскрытые команды, которые защита и
// RU: список разрешенных команд только для чтения читают по одной.
function workerProgramProblem(
  command: string,
  programs: readonly string[],
  readOnly: boolean,
): string | null {
  const kept = parseCommandLine(`sh -c ${singleQuoted(command)}`);
  const all = [...programs];
  const evalArgs: string[] = [];
  for (const simple of kept.commands) {
    const scan: Scan = {
      invocations: [],
      programs: all,
      evalArgs,
      worker: true,
      hidden: false,
      marked: new Map(),
    };
    collectInvocations(simple.words, 0, false, scan);
  }
  const evaluated = all.some((program) => baseName(program) === "eval");
  if (
    evaluated &&
    (!readOnly || evalArgs.some((word) => NOT_LITERAL.test(word)))
  ) {
    return recordedByCoordinator(
      "eval runs a command line built at run time, so a human decision cannot be ruled out",
    );
  }
  const built = all.find((program) => !isLiteralProgram(program));
  return built === undefined
    ? null
    : recordedByCoordinator(
        `the program word ${built} is not literal text and is known only at run time, so a human decision cannot be ruled out`,
      );
}

// EN: A word character, `.`, `/` or `-` directly followed by `(` that opens a non-empty group.
// RU: Символ слова, `.`, `/` или `-`, сразу за которым идет `(`, открывающая непустую группу.
const GLUED_GROUP = /[\w./-]\((?!\))/;

/**
 * EN: True when the unquoted part of a command line holds a parenthesized group glued to a word. Quoted text is left
 * EN: out, so `git commit -m "fix(scope): text"` is not a group.
 * RU: True, если в части командной строки вне кавычек есть группа в скобках, приклеенная к слову. Текст в кавычках не
 * RU: учитывается, поэтому `git commit -m "fix(scope): text"` группой не является.
 */
export function hasGluedGroup(command: string): boolean {
  return GLUED_GROUP.test(
    command.replace(/'[^']*'|"(?:[^"\\]|\\[\s\S])*"/g, "''"),
  );
}

async function decisionGuard(
  command: string,
  parsed: ParsedCommandLine,
  ctx: DecisionContext,
): Promise<Decision> {
  const worker = isWorker(ctx.caller, ctx.vars);
  const text = unquoted(command);
  // EN: A line naming the tools is read fail closed: the coordinator for `aidlc-run` (the raise guard), a worker for
  // EN: `aidlc-gate` and `aidlc-run`. A line that names neither is still scanned, since a program word known only at run
  // EN: time (`aidlc-g?te`, `$G`) may be one of them.
  // RU: Строка, называющая программы, читается с запретом при сомнении: координатор - для `aidlc-run` (защита от
  // RU: повышения), рабочий - для `aidlc-gate` и `aidlc-run`. Строка, не называющая ни одну, все равно просматривается,
  // RU: так как слово программы, известное только при запуске (`aidlc-g?te`, `$G`), может оказаться одной из них.
  const named = (worker ? GATE_OR_RUN : RUN_MENTION).test(text);
  const unreadable = (what: string): Decision =>
    deny(
      worker
        ? recordedByCoordinator(
            `${what} and names aidlc-gate or aidlc-run, so a human decision cannot be ruled out`,
          )
        : fromTerminal(
            `${what} and names aidlc-run, so a raise of the level cannot be ruled out`,
          ),
    );
  if (parsed.unparsable) {
    return named ? unreadable("the command cannot be parsed") : ALLOW;
  }
  // EN: The Bash tool runs zsh, where a parenthesized group glued to a word (`aidlc-g(a)te`, `aidlc-gat(e|x)`) is a
  // EN: glob pattern, while this parser reads it as a subshell. A worker line with such a group cannot be read, so it
  // EN: is denied (`$(`, `<(`, `=(`, `()` and a group after a blank are not glued groups).
  // RU: Инструмент Bash запускает zsh, где группа в скобках, приклеенная к слову (`aidlc-g(a)te`, `aidlc-gat(e|x)`),
  // RU: - шаблон glob, а этот разборщик читает ее как подоболочку. Строку рабочего с такой группой прочитать нельзя,
  // RU: поэтому она запрещается (`$(`, `<(`, `=(`, `()` и группа после пробела не являются приклеенными группами).
  if (worker && hasGluedGroup(command)) {
    return deny(
      recordedByCoordinator(
        "a parenthesized group glued to a word is a glob in zsh and cannot be read by this guard, so a human decision cannot be ruled out",
      ),
    );
  }
  let cwd: string | null = ctx.cwd;
  const programs: string[] = [];
  const marked = new Map<readonly string[], readonly string[]>();
  if (worker) {
    recordMarked(command, parsed, marked);
  }
  for (const simple of parsed.commands) {
    const words = simple.words;
    if (words[0] === "cd" || words[0] === "pushd" || words[0] === "popd") {
      cwd = nextDirectory(cwd, words);
      continue;
    }
    if (named && hidesScript(simple)) {
      return unreadable(
        "a shell that reads its script from input or a nested wrapper cannot be inspected",
      );
    }
    if (worker && readsScriptFromInput(simple)) {
      return deny(
        recordedByCoordinator(
          "a shell that reads its script from input cannot be inspected, so a human decision cannot be ruled out",
        ),
      );
    }
    if (named && worker && runsScriptFile(simple)) {
      return unreadable("a script file run by a shell cannot be inspected");
    }
    const scan: Scan = {
      invocations: [],
      programs,
      evalArgs: [],
      worker,
      hidden: false,
      marked,
    };
    collectInvocations(words, 0, false, scan);
    if (named && scan.hidden) {
      return unreadable(
        "a command string given to a launcher cannot be parsed",
      );
    }
    for (const invocation of scan.invocations) {
      if (invocation.tool === "run-time") {
        const problem = await runTimeProblem(
          invocation,
          { named, text },
          worker,
          cwd,
          ctx,
        );
        if (problem !== null) {
          return deny(problem);
        }
        continue;
      }
      if (invocation.tool === "aidlc-run") {
        const level = await levelProblem(invocation, cwd, ctx);
        if (level !== null) {
          return deny(level);
        }
      }
      const problem = !worker
        ? null
        : invocation.tool === "aidlc-gate"
          ? workerGateProblem(invocation, ctx.caller.agentId !== undefined)
          : workerRunProblem(invocation);
      if (problem !== null) {
        return deny(problem);
      }
    }
  }
  // EN: For a worker, after the reasons that name a command: any `eval` and any program word built at run time.
  // RU: Для рабочего, после причин, называющих команду: любой `eval` и любое слово программы, собираемое при запуске.
  const built = worker
    ? workerProgramProblem(command, programs, ctx.caller.role !== null)
    : null;
  return built === null ? ALLOW : deny(built);
}

/**
 * EN: Worker guard and raise guard for a Bash command line, independent of active bolts: a worker may not run the
 * EN: human-only `aidlc-gate` commands, approval options or the coordinator commands of `aidlc-run`, and no caller may
 * EN: raise the autonomy level with `aidlc-run autonomy set`.
 * RU: Защита рабочих и защита от повышения уровня для командной строки Bash, независимо от активных болтов: рабочий не
 * RU: может выполнять команды `aidlc-gate` только для человека, опции одобрения и команды координатора `aidlc-run`, и
 * RU: никакой вызывающий не может повысить уровень автономии через `aidlc-run autonomy set`.
 */
export async function checkDecisions(
  command: string,
  ctx: DecisionContext,
): Promise<Decision> {
  return decisionGuard(command, parseCommandLine(command), ctx);
}

// EN: One `aidlc-gate` invocation of a command line as the worker guard reads it.
// RU: Один вызов `aidlc-gate` в командной строке в том виде, в каком его читает защита рабочих.
export interface GateInvocation {
  // EN: The program word as written (after quote removal).
  // RU: Слово программы в записанном виде (после удаления кавычек).
  readonly program: string;
  readonly args: readonly string[];
  // EN: More arguments are appended at run time (`xargs`, `find -exec`).
  // RU: Дополнительные аргументы добавляются при запуске (`xargs`, `find -exec`).
  readonly filled: boolean;
  // EN: An argument known only at run time, else `null`.
  // RU: Аргумент, известный только при запуске, иначе `null`.
  readonly expanded: string | null;
}

// EN: The `aidlc-gate` invocations of a command line, or the reason the line cannot be read.
// RU: Вызовы `aidlc-gate` в командной строке либо причина, по которой строку нельзя прочитать.
export type GateInvocationScan =
  | { readonly status: "read"; readonly invocations: readonly GateInvocation[] }
  | { readonly status: "unreadable"; readonly reason: string };

/**
 * EN: Finds the `aidlc-gate` invocations of a command line with the reading of the worker guard: launchers (`env`,
 * EN: `sudo`, `nohup`, `xargs`, `find -exec`, ...), shell `-c` strings, path and `node` forms. A line the guard can
 * EN: only fail closed on (unparsable, a script from input or a file, a launcher string that cannot be parsed, a program
 * EN: word known only at run time, `eval` or a program word built at run time) is `unreadable` with the reason.
 * RU: Находит вызовы `aidlc-gate` в командной строке так же, как их читает защита рабочих: запускающие программы
 * RU: (`env`, `sudo`, `nohup`, `xargs`, `find -exec`, ...), строки `-c` оболочек, формы с путем и через `node`. Строка, по
 * RU: которой защита может только запретить (неразбираемая, скрипт из ввода или файла, неразбираемая строка
 * RU: запускающей программы, слово программы, известное только при запуске, `eval` или собранное при запуске слово
 * RU: программы), - `unreadable` с причиной.
 */
export function findGateInvocations(command: string): GateInvocationScan {
  const parsed = parseCommandLine(command);
  const named = GATE_OR_RUN.test(unquoted(command));
  const unreadable = (reason: string): GateInvocationScan => ({
    status: "unreadable",
    reason,
  });
  if (parsed.unparsable) {
    return unreadable("the command cannot be parsed");
  }
  const programs: string[] = [];
  const marked = new Map<readonly string[], readonly string[]>();
  recordMarked(command, parsed, marked);
  const invocations: GateInvocation[] = [];
  for (const simple of parsed.commands) {
    const words = simple.words;
    if (words[0] === "cd" || words[0] === "pushd" || words[0] === "popd") {
      continue;
    }
    if (named && hidesScript(simple)) {
      return unreadable(
        "a shell reads its script from input or a nested wrapper, which cannot be inspected",
      );
    }
    if (named && runsScriptFile(simple)) {
      return unreadable("a script file run by a shell cannot be inspected");
    }
    const scan: Scan = {
      invocations: [],
      programs,
      evalArgs: [],
      worker: true,
      hidden: false,
      marked,
    };
    collectInvocations(words, 0, false, scan);
    if (named && scan.hidden) {
      return unreadable(
        "a command string given to a launcher cannot be parsed",
      );
    }
    for (const invocation of scan.invocations) {
      if (invocation.tool === "run-time") {
        return unreadable(
          `the program word ${invocation.program} is known only at run time and may be aidlc-gate`,
        );
      }
      if (invocation.tool === "aidlc-gate") {
        invocations.push({
          program: invocation.program,
          args: invocation.args,
          filled: invocation.filled,
          expanded: expandedArgument(invocation),
        });
      }
    }
  }
  const built = workerProgramProblem(command, programs, false);
  if (built !== null) {
    return unreadable(
      "the line runs eval or a program word built at run time, which may be aidlc-gate",
    );
  }
  return { status: "read", invocations };
}

// ---------------------------------------------------------------------------
// EN: Write-like commands.  RU: Команды записи.
// ---------------------------------------------------------------------------

interface Target {
  readonly path: string;
  // EN: The operand may be a directory (removal, rename, copy into): its contents are checked too.
  // RU: Операнд может быть каталогом (удаление, переименование, копирование внутрь): его содержимое тоже проверяется.
  readonly directory: boolean;
}

interface Writes {
  readonly targets: Target[];
  // EN: A command that rewrites files it does not name (`git stash`, `git reset --hard`, ...).
  // RU: Команда, переписывающая файлы, которые она не называет (`git stash`, `git reset --hard`, ...).
  readonly treeWide: string | null;
}

const WRITE_OPS = /^(?:[0-9]*>>?|[0-9]*>\||&>>?|[0-9]*<>)$/;
const DUPLICATE_OPS = /^[0-9]*>&$/;
// EN: A descriptor to duplicate or close (`2>&1`, `>&-`, `3>&2-`) is not a file.
// RU: Дескриптор для дублирования или закрытия (`2>&1`, `>&-`, `3>&2-`) не является файлом.
const DESCRIPTOR_TARGET = /^(?:[0-9]+-?|-)$/;

// EN: A redirect that creates or truncates a file: `>`, `>>`, `>|`, `&>`, `<>` and `>&` / `N>&` with a file target.
// RU: Перенаправление, создающее или усекающее файл: `>`, `>>`, `>|`, `&>`, `<>` и `>&` / `N>&` с файлом в цели.
function writesFile(redirect: Redirect): boolean {
  if (SINK_FILES.has(redirect.target)) {
    return false;
  }
  return (
    WRITE_OPS.test(redirect.op) ||
    (DUPLICATE_OPS.test(redirect.op) &&
      !DESCRIPTOR_TARGET.test(redirect.target))
  );
}

function redirectTargets(command: SimpleCommand): Target[] {
  return command.redirects
    .filter(writesFile)
    .map((redirect) => ({ path: redirect.target, directory: false }));
}

const here = (paths: readonly string[], directory: boolean): Target[] =>
  paths.map((path) => ({ path, directory }));

// EN: Subcommand of a git invocation and its arguments, after the global options (`-C <dir>`, `-c <k=v>`, `--no-pager`, ...).
// RU: Подкоманда git и ее аргументы после глобальных опций (`-C <dir>`, `-c <k=v>`, `--no-pager`, ...).
function gitSubcommand(args: readonly string[]): {
  sub: string;
  rest: string[];
} {
  let position = 0;
  while (position < args.length) {
    const arg = args[position] ?? "";
    if (arg === "-C" || arg === "-c") {
      position += 2;
    } else if (arg.startsWith("-")) {
      position += 1;
    } else {
      break;
    }
  }
  return { sub: args[position] ?? "", rest: args.slice(position + 1) };
}

// EN: Commands that change files; used to recognize `xargs <command>` and `find -exec <command>`.
// RU: Команды, меняющие файлы; нужны, чтобы распознать `xargs <команда>` и `find -exec <команда>`.
const WRITER_COMMANDS = new Set([
  "rm",
  "mv",
  "cp",
  "sed",
  "perl",
  "tee",
  "truncate",
  "ln",
  "install",
  "rsync",
  "dd",
  "patch",
]);

// EN: Long options of `xargs` (GNU) whose value is the next word when it is not given with `=`.
// RU: Длинные опции `xargs` (GNU), значение которых - следующее слово, если оно не задано через `=`.
const XARGS_LONG_VALUES = [
  "arg-file",
  "delimiter",
  "max-lines",
  "max-args",
  "max-procs",
  "max-chars",
  "process-slot-var",
] as const;

// EN: A long option word of `xargs` without `=` that is the name, or an abbreviation (GNU accepts them), of an option
// EN: with a separate value: the word after it is the value, not the command.
// RU: Слово длинной опции `xargs` без `=`, являющееся именем опции с отдельным значением или ее сокращением (GNU их
// RU: принимает): следующее слово - значение, а не команда.
function xargsLongWithSeparateValue(arg: string): boolean {
  if (!arg.startsWith("--") || arg === "--" || arg.includes("=")) {
    return false;
  }
  const name = arg.slice(2);
  return XARGS_LONG_VALUES.some((option) => option.startsWith(name));
}

// EN: `xargs [options] <command>`: index of the command in `args` (the words after `xargs`), or -1.
// RU: `xargs [опции] <команда>`: индекс команды в `args` (слова после `xargs`) либо -1.
function xargsCommandIndex(args: readonly string[]): number {
  const withValue = new Set(["-I", "-n", "-P", "-L", "-s", "-d", "-E", "-a"]);
  for (let position = 0; position < args.length; position += 1) {
    const arg = args[position] ?? "";
    if (withValue.has(arg) || xargsLongWithSeparateValue(arg)) {
      position += 1;
    } else if (!arg.startsWith("-")) {
      return position;
    }
  }
  return -1;
}

// EN: `xargs [options] <command>`: the command name, or `null`.
// RU: `xargs [опции] <команда>`: имя команды либо `null`.
function xargsCommand(args: readonly string[]): string | null {
  const position = xargsCommandIndex(args);
  return position === -1 ? null : baseName(args[position] ?? "");
}

function gitWrites(args: readonly string[]): Writes {
  const { sub, rest } = gitSubcommand(args);
  const none: Writes = { targets: [], treeWide: null };
  switch (sub) {
    case "rm":
      return hasFlag(rest, /^--cached$/)
        ? none
        : { targets: here(operands(rest), true), treeWide: null };
    case "mv":
      return { targets: here(operands(rest), true), treeWide: null };
    case "checkout": {
      const marker = rest.indexOf("--");
      if (marker !== -1) {
        const paths = rest.slice(marker + 1);
        return paths.length === 0
          ? { targets: [], treeWide: "git checkout --" }
          : paths.includes(".")
            ? { targets: [], treeWide: "git checkout -- ." }
            : { targets: here(paths, true), treeWide: null };
      }
      return rest.includes(".")
        ? { targets: [], treeWide: "git checkout ." }
        : none;
    }
    case "restore": {
      const staged = hasFlag(rest, /^(?:--staged|-S)$/);
      const worktree = hasFlag(rest, /^(?:--worktree|-W)$/);
      if (staged && !worktree) {
        return none;
      }
      const paths = operands(rest.filter((arg) => !arg.startsWith("--source")));
      return paths.length === 0 || paths.includes(".")
        ? { targets: [], treeWide: "git restore" }
        : { targets: here(paths, true), treeWide: null };
    }
    case "stash": {
      const action = operands(rest)[0];
      return action === "list" || action === "show"
        ? none
        : { targets: [], treeWide: "git stash" };
    }
    case "reset":
      return rest.includes("--hard")
        ? { targets: [], treeWide: "git reset --hard" }
        : none;
    case "apply":
      return hasFlag(rest, /^--(?:check|stat|numstat|summary)$/)
        ? none
        : { targets: [], treeWide: "git apply" };
    case "clean":
      return hasFlag(rest, /^(?:-[a-zA-Z]*n[a-zA-Z]*|--dry-run)$/)
        ? none
        : { targets: [], treeWide: "git clean" };
    default:
      return none;
  }
}

function writesOf(command: SimpleCommand): Writes {
  const found: Target[] = redirectTargets(command);
  const name = baseName(command.words[0] ?? "");
  const args = command.words.slice(1);
  const merged = (extra: Writes): Writes => ({
    targets: [...found, ...extra.targets],
    treeWide: extra.treeWide,
  });
  switch (name) {
    case "tee":
      return merged({ targets: here(operands(args), false), treeWide: null });
    case "sed":
      return hasFlag(args, /^(?:-[a-zA-Z]*i.*|--in-place.*)$/)
        ? merged({ targets: here(operands(args), false), treeWide: null })
        : merged({ targets: [], treeWide: null });
    case "perl":
      return hasFlag(args, /^-[a-zA-Z]*i.*$/)
        ? merged({ targets: here(operands(args), false), treeWide: null })
        : merged({ targets: [], treeWide: null });
    case "rm":
    case "mv":
      return merged({ targets: here(operands(args), true), treeWide: null });
    case "truncate":
      return merged({ targets: here(operands(args), false), treeWide: null });
    case "ln":
    case "install":
    case "rsync": {
      const last = operands(args).at(-1);
      return merged({
        targets: here(last === undefined ? [] : [last], true),
        treeWide: null,
      });
    }
    case "dd":
      return merged({
        targets: here(
          args
            .filter((arg) => arg.startsWith("of="))
            .map((arg) => arg.slice(3)),
          false,
        ),
        treeWide: null,
      });
    case "find": {
      if (args.includes("-delete")) {
        return merged({ targets: [], treeWide: "find -delete" });
      }
      const exec = args.findIndex((arg) =>
        ["-exec", "-execdir", "-ok", "-okdir"].includes(arg),
      );
      const inner = exec === -1 ? undefined : baseName(args[exec + 1] ?? "");
      return inner !== undefined && WRITER_COMMANDS.has(inner)
        ? merged({ targets: [], treeWide: `find -exec ${inner}` })
        : merged({ targets: [], treeWide: null });
    }
    case "xargs": {
      const inner = xargsCommand(args);
      return inner !== null && WRITER_COMMANDS.has(inner)
        ? merged({ targets: [], treeWide: `xargs ${inner}` })
        : merged({ targets: [], treeWide: null });
    }
    case "cp": {
      const option = args.findIndex(
        (arg) => arg === "-t" || arg.startsWith("--target-directory"),
      );
      if (option !== -1) {
        const arg = args[option] ?? "";
        const value = arg.includes("=")
          ? arg.slice(arg.indexOf("=") + 1)
          : args[option + 1];
        return merged({
          targets: here(value === undefined ? [] : [value], true),
          treeWide: null,
        });
      }
      const last = operands(args).at(-1);
      return merged({
        targets: here(last === undefined ? [] : [last], true),
        treeWide: null,
      });
    }
    case "git":
      return merged(gitWrites(args));
    case "patch": {
      const withValue = new Set([
        "-p",
        "-d",
        "-i",
        "-o",
        "-r",
        "-F",
        "-B",
        "-V",
        "-Y",
        "-z",
        "-D",
      ]);
      const files: string[] = [];
      for (let position = 0; position < args.length; position += 1) {
        const arg = args[position] ?? "";
        if (withValue.has(arg)) {
          position += 1;
        } else if (!arg.startsWith("-")) {
          files.push(arg);
        }
      }
      return files.length === 0
        ? merged({ targets: [], treeWide: "patch" })
        : merged({ targets: here(files, false), treeWide: null });
    }
    default:
      return merged({ targets: [], treeWide: null });
  }
}

// EN: Candidate absolute paths of an operand: shell wildcards are expanded against the file system.
// RU: Абсолютные пути-кандидаты операнда: шаблоны оболочки раскрываются по файловой системе.
function candidates(cwd: string, operand: string): string[] {
  if (!/[*?[]/.test(operand)) {
    return [isAbsolute(operand) ? operand : `${cwd}/${operand}`];
  }
  let bases = [isAbsolute(operand) ? "/" : cwd];
  for (const segment of operand.split("/")) {
    if (segment === "") {
      continue;
    }
    if (!/[*?[]/.test(segment)) {
      bases = bases.map((base) => `${base}/${segment}`);
      continue;
    }
    const next: string[] = [];
    for (const base of bases) {
      let names: string[];
      try {
        names = readdirSync(base);
      } catch {
        continue;
      }
      for (const name of names) {
        if (
          (segment.startsWith(".") || !name.startsWith(".")) &&
          globMatch(segment, name)
        ) {
          next.push(`${base}/${name}`);
        }
      }
      if (next.length > MAX_EXPANSION) {
        break;
      }
    }
    bases = next;
  }
  return bases.length === 0
    ? [isAbsolute(operand) ? operand : `${cwd}/${operand}`]
    : bases;
}

const hasGlob = (text: string): boolean => /[*?[]/.test(text);

// EN: Directories of the work tree (relative, `""` is the root) that can be the unknown working directory. Cached per call.
// RU: Каталоги рабочего дерева (относительные, `""` - корень), которые могут быть неизвестным рабочим каталогом. Кэш на вызов.
interface Directories {
  // EN: `undefined` until first needed; `null` when the work tree has more than MAX_DIRECTORIES directories.
  // RU: `undefined`, пока не понадобилось; `null`, если в рабочем дереве больше MAX_DIRECTORIES каталогов.
  list: string[] | null | undefined;
}

function directoriesOf(ctx: BashContext, cache: Directories): string[] | null {
  if (cache.list === undefined) {
    cache.list = listDirectories(ctx.root, MAX_DIRECTORIES);
  }
  return cache.list;
}

function decide(
  rel: string,
  target: Target,
  ctx: BashContext,
): Decision | undefined {
  for (const view of ctx.views) {
    const decision = target.directory
      ? checkRemovalPath(view, rel, ctx.caller)
      : checkWritePath(view, rel, ctx.caller);
    if (decision.kind === "deny") {
      return decision;
    }
  }
  return undefined;
}

// EN: After a `cd` with a target that is not static the working directory is unknown: a relative target is checked as if
// EN: the command ran in every directory of the work tree, and refused when it is guarded in any of them.
// RU: После `cd` с нестатической целью рабочий каталог неизвестен: относительная цель проверяется так, будто команда
// RU: выполняется в каждом каталоге рабочего дерева, и отклоняется, если охраняется хотя бы в одном.
function checkUnknownDirectory(
  target: Target,
  ctx: BashContext,
  cache: Directories,
): Decision {
  const directories = directoriesOf(ctx, cache);
  if (directories === null) {
    return deny(
      `the working directory is unknown after a cd with a non-static target and the work tree is too large to check ${target.path}; use a literal path`,
    );
  }
  for (const directory of directories) {
    const paths = hasGlob(target.path)
      ? candidates(`${ctx.root}/${directory}`, target.path).map((absolute) =>
          relativeToRoot(ctx.root, ctx.root, absolute),
        )
      : [posix.normalize(posix.join(directory, target.path))];
    for (const rel of paths) {
      if (rel === null || rel === ".." || rel.startsWith("../")) {
        continue;
      }
      const decision = decide(rel === "." ? "" : rel, target, ctx);
      if (decision !== undefined && decision.kind === "deny") {
        return deny(
          `the working directory is unknown after a cd with a non-static target; ${target.path} could be ${rel}: ${decision.reason}`,
        );
      }
    }
  }
  return ALLOW;
}

function checkWrites(
  command: SimpleCommand,
  cwd: string | null,
  ctx: BashContext,
  cache: Directories,
): Decision {
  const writes = writesOf(command);
  if (writes.treeWide !== null && ctx.views.length > 0) {
    const bolts = ctx.views.map((view) => view.bolt).join(", ");
    return deny(
      `bolt ${bolts}: ${writes.treeWide} can rewrite locked test files and files managed by aidlc-gate; it is not allowed while a verified bolt is active`,
    );
  }
  for (const target of writes.targets) {
    if (cwd === null && !isAbsolute(target.path)) {
      const unknown = checkUnknownDirectory(target, ctx, cache);
      if (unknown.kind === "deny") {
        return unknown;
      }
      continue;
    }
    const base = cwd ?? "/";
    for (const absolute of candidates(base, target.path)) {
      const rel = relativeToRoot(ctx.root, base, absolute);
      if (rel === null) {
        continue;
      }
      const decision = decide(rel, target, ctx);
      if (decision !== undefined) {
        return decision;
      }
    }
  }
  return ALLOW;
}

// EN: Reuse parsed write targets and directory tracking before any active-bolt shortcut.
// RU: Повторно используем разобранные цели записи и отслеживание каталога до сокращенной проверки активных болтов.
function checkControlWrites(
  parsed: ParsedCommandLine,
  ctx: BashContext,
): Decision {
  let cwd: string | null = ctx.cwd;
  const cache: Directories = { list: undefined };
  for (const command of parsed.commands) {
    const writes = writesOf(command);
    if (writes.treeWide !== null) {
      return deny(
        `${writes.treeWide} can replace protected MCP controls; tree-wide writes are denied`,
      );
    }
    for (const target of writes.targets) {
      const bases =
        cwd === null && !isAbsolute(target.path)
          ? directoriesOf(ctx, cache)?.map(
              (directory) => `${ctx.root}/${directory}`,
            )
          : [cwd ?? "/"];
      if (bases === undefined)
        return deny(
          "the working directory is unknown and the work tree is too large to check protected controls",
        );
      for (const base of bases) {
        for (const path of candidates(base, target.path)) {
          const control = checkMcpControl(ctx.root, base, path);
          if (control.kind === "deny") return control;
        }
      }
    }
    const name = command.words[0];
    if (name === "cd" || name === "pushd" || name === "popd")
      cwd = nextDirectory(cwd, command.words);
  }
  return ALLOW;
}

const INLINE_INTERPRETER = /^(?:python[0-9.]*|node|nodejs|perl|ruby)$/;
const LEVEL_FILE_MENTION =
  /memory-bank\/(?:autonomy\.yaml|intents\/[^\s'"/]+\/requirements\.md)/;
const COPYING_COMMANDS = new Set(["cp", "mv", "install", "rsync", "ln"]);

// EN: Code given on the command line or on standard input, not as a script file.
// RU: Код, переданный в командной строке или на стандартный ввод, а не файлом скрипта.
function runsInlineCode(command: SimpleCommand): boolean {
  if (!INLINE_INTERPRETER.test(baseName(command.words[0] ?? ""))) {
    return false;
  }
  const args = command.words.slice(1);
  return (
    hasFlag(args, /^(?:-[a-zA-Z]*[ceEp]|--eval|--print|-)$/) ||
    command.redirects.some((redirect) => redirect.op.startsWith("<<")) ||
    operands(args).length === 0
  );
}

// EN: Paths a command writes: its write targets and, for a copy or move into a directory, the entries created there.
// RU: Пути, записываемые командой: ее цели записи и, для копирования или перемещения в каталог, создаваемые в нем записи.
function levelTargets(command: SimpleCommand): Target[] {
  const targets = [...writesOf(command).targets];
  if (!COPYING_COMMANDS.has(baseName(command.words[0] ?? ""))) {
    return targets;
  }
  const words = operands(command.words.slice(1));
  const destination = words.at(-1);
  if (destination !== undefined) {
    for (const source of words.slice(0, -1)) {
      targets.push({
        path: posix.join(destination, posix.basename(source)),
        directory: false,
      });
    }
  }
  return targets;
}

// EN: Removal and rename take a directory of level files with them.
// RU: Удаление и переименование забирают с собой каталог файлов уровня.
function removedOperands(command: SimpleCommand): readonly string[] {
  const name = baseName(command.words[0] ?? "");
  const words = operands(command.words.slice(1));
  if (name === "rm") return words;
  if (name === "mv") return words.slice(0, -1);
  return name === "git"
    ? gitWrites(command.words.slice(1)).targets.map((target) => target.path)
    : [];
}

/**
 * EN: Deny a line that writes an autonomy level file with a shell tool or with inline code naming it.
 * RU: Запрет строки, записывающей файл уровня автономности инструментом оболочки или встроенным кодом, называющим его.
 */
export function checkLevelShellWrites(
  command: string,
  parsed: ParsedCommandLine,
  start: string,
): Decision {
  let cwd: string | null = start;
  for (const simple of parsed.commands) {
    const mention = LEVEL_FILE_MENTION.exec(command);
    if (mention !== null && runsInlineCode(simple)) {
      return levelDenial(mention[0], "inline code names this file");
    }
    for (const target of levelTargets(simple)) {
      if (cwd === null && !isAbsolute(target.path)) {
        if (
          /(?:^|\/)(?:autonomy\.yaml|requirements\.md)$/.test(target.path)
        ) {
          return levelDenial(target.path, "the working directory is unknown");
        }
        continue;
      }
      const base = cwd ?? "/";
      for (const path of candidates(base, target.path)) {
        if (levelFileOf(base, path) !== null) {
          return levelDenial(target.path, "a shell write of this file");
        }
      }
    }
    for (const operand of removedOperands(simple)) {
      if (cwd !== null && holdsLevelFiles(cwd, operand)) {
        return levelDenial(operand, "removal or move of the level files");
      }
    }
    const name = simple.words[0];
    if (name === "cd" || name === "pushd" || name === "popd") {
      cwd = nextDirectory(cwd, simple.words);
    }
  }
  return ALLOW;
}

// ---------------------------------------------------------------------------
// EN: Read-only allowlist.  RU: Список разрешенных команд только для чтения.
// ---------------------------------------------------------------------------

const READ_ONLY_COMMANDS = new Set(["grep", "ls", "cat", "head", "tail", "wc"]);
const GIT_READ_ONLY = new Set([
  "diff",
  "log",
  "show",
  "blame",
  "grep",
  "rev-parse",
]);

const PLACEHOLDER = /\{(out|dir|regex|packages)\}/g;

function escapeRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}

// EN: A file the gate fills into `{out}` or `{dir}` must lie outside the work tree or be a path the caller may write.
// EN: A role may write only its own report, so a path inside the work tree is refused.
// RU: Файл, подставляемый в `{out}` или `{dir}`, должен лежать вне рабочего дерева или быть путем, разрешенным вызывающему.
// RU: Роль пишет только свой отчет, поэтому путь внутри рабочего дерева отклоняется.
function safePlaceholderPath(
  value: string,
  directory: boolean,
  cwd: string | null,
  ctx: BashContext,
): boolean {
  if (cwd === null && !isAbsolute(value)) {
    return false;
  }
  const rel = relativeToRoot(ctx.root, cwd ?? "/", value);
  if (rel === null) {
    return true;
  }
  return ctx.views.every(
    (view) =>
      (directory
        ? checkRemovalPath(view, rel, ctx.caller)
        : checkWritePath(view, rel, ctx.caller)
      ).kind === "allow",
  );
}

// EN: One template token against one word; `{out}`, `{dir}` and `{regex}` stand for a value, never for an option.
// RU: Один токен шаблона против одного слова; `{out}`, `{dir}` и `{regex}` заменяют значение, но не опцию.
function matchToken(
  token: string,
  word: string,
  cwd: string | null,
  ctx: BashContext,
): boolean {
  const names = [...token.matchAll(PLACEHOLDER)].map((match) => match[1] ?? "");
  if (names.length === 0) {
    return word === token;
  }
  const source = token
    .split(PLACEHOLDER)
    .map((part, position) =>
      position % 2 === 1 ? "(.*?)" : escapeRegExp(part),
    )
    .join("");
  const match = new RegExp(`^${source}$`, "s").exec(word);
  if (match === null) {
    return false;
  }
  const whole = /^\{[a-z]+\}$/.test(token);
  return names.every((name, position) => {
    const value = match[position + 1] ?? "";
    if (whole && (value === "" || value.startsWith("-"))) {
      return false;
    }
    if (name === "out" || name === "dir") {
      return safePlaceholderPath(value, name === "dir", cwd, ctx);
    }
    return true;
  });
}

// EN: The whole word list against the command template; `{packages}` stands for any number of non-option words.
// RU: Весь список слов против шаблона команды; `{packages}` заменяет любое число слов без опций.
function matchTemplate(
  template: readonly string[],
  words: readonly string[],
  cwd: string | null,
  ctx: BashContext,
): boolean {
  const [token, ...rest] = template;
  if (token === undefined) {
    return words.length === 0;
  }
  if (token === "{packages}") {
    for (let count = 0; count <= words.length; count += 1) {
      const taken = words.slice(0, count);
      if (taken.some((word) => word === "" || word.startsWith("-"))) {
        return false;
      }
      if (matchTemplate(rest, words.slice(count), cwd, ctx)) {
        return true;
      }
    }
    return false;
  }
  const [word, ...others] = words;
  return (
    word !== undefined &&
    matchToken(token, word, cwd, ctx) &&
    matchTemplate(rest, others, cwd, ctx)
  );
}

function matchesProfile(
  words: readonly string[],
  cwd: string | null,
  ctx: BashContext,
): boolean {
  for (const view of ctx.views) {
    const commands = view.state?.config.profile_config.commands;
    if (commands === undefined) {
      continue;
    }
    for (const command of [commands.test, commands.test_selected]) {
      if (command !== null && matchTemplate(command, words, cwd, ctx)) {
        return true;
      }
    }
  }
  return false;
}

function readOnlyProblem(
  command: SimpleCommand,
  cwd: string | null,
  ctx: BashContext,
): string | null {
  if (command.assignments.length > 0) {
    return "environment assignments before a command are not allowed";
  }
  for (const redirect of command.redirects) {
    if (writesFile(redirect)) {
      return `a redirect to ${redirect.target} writes a file`;
    }
  }
  if (command.words.length === 0) {
    return null;
  }
  if (command.opaque) {
    return "a nested shell wrapper cannot be inspected";
  }
  const [name = "", ...args] = command.words;
  if (name === "git") {
    const sub = args[0] ?? "";
    if (!GIT_READ_ONLY.has(sub)) {
      return `"git ${sub}" is not on the read-only allowlist`;
    }
    if (hasFlag(args, /^--output(?:=|$)/)) {
      return "git --output writes a file";
    }
    if (sub === "grep" && hasFlag(args, /^(?:-O.*|--open-files-in-pager.*)$/)) {
      return "git grep -O starts a program";
    }
    return null;
  }
  if (name === "rg") {
    return hasFlag(args, /^--(?:pre|hostname-bin)(?:=|$)/)
      ? "rg --pre starts a program"
      : null;
  }
  if (READ_ONLY_COMMANDS.has(name)) {
    return null;
  }
  const gateArgs = gateArguments(command.words);
  if (
    gateArgs !== null &&
    gateArgs.find((arg) => !arg.startsWith("-")) === "status"
  ) {
    return null;
  }
  if (matchesProfile(command.words, cwd, ctx)) {
    return null;
  }
  return `"${name}" is not on the read-only allowlist`;
}

// EN: A `cd` target whose value is known before the shell runs: no expansion, no `~`, no `-`, no glob.
// RU: Цель `cd`, значение которой известно до запуска оболочки: без подстановок, без `~`, без `-`, без шаблонов.
const isStaticTarget = (target: string): boolean =>
  !/^(?:-$|~|\+[0-9])/.test(target) && !/[$`*?[\]{}\\]/.test(target);

// EN: Working directory after `cd`, `pushd` or `popd`: option flags are skipped; a target that is not static, no target
// EN: and `popd` make it unknown (`null`). An absolute static target makes it known again.
// RU: Рабочий каталог после `cd`, `pushd` или `popd`: флаги опций пропускаются; нестатическая цель, отсутствие цели и
// RU: `popd` делают его неизвестным (`null`). Абсолютная статическая цель снова делает его известным.
export function nextDirectory(
  cwd: string | null,
  words: readonly string[],
): string | null {
  if (words[0] === "popd") {
    return null;
  }
  const args = words.slice(1);
  let position = 0;
  while (position < args.length) {
    const arg = args[position] ?? "";
    if (arg === "--") {
      position += 1;
      break;
    }
    if (arg.startsWith("-") && arg !== "-") {
      position += 1;
    } else {
      break;
    }
  }
  const target = args[position];
  if (target === undefined || !isStaticTarget(target)) {
    return null;
  }
  if (isAbsolute(target)) {
    return target;
  }
  return cwd === null ? null : `${cwd}/${target}`;
}

const gitContext = (ctx: BashContext): GitContext => ({
  root: ctx.root,
  cwd: ctx.cwd,
  caller: ctx.caller,
  ...(ctx.vars === undefined ? {} : { vars: ctx.vars }),
});

/**
 * EN: Decision for a Bash command line under the rules of design 6.3, over all active bolts.
 * RU: Решение для командной строки Bash по правилам дизайна 6.3 для всех активных болтов.
 */
export async function checkBash(
  command: string,
  ctx: BashContext,
): Promise<Decision> {
  const localSettings = checkLocalSettingsAdd(command, {
    root: ctx.root,
    cwd: ctx.cwd,
  });
  if (localSettings.kind === "deny") {
    return localSettings;
  }
  const parsed = parseCommandLine(command);
  const controls = checkControlWrites(parsed, ctx);
  if (controls.kind === "deny") return controls;
  const level = checkLevelShellWrites(command, parsed, ctx.cwd);
  if (level.kind === "deny") return level;
  // EN: The worker guard and the raise guard run before the "no active bolt" return: a worker work tree may hold no bolt.
  // RU: Защита рабочих и защита от повышения уровня выполняются до возврата "нет активного болта": в дереве рабочего может не быть болта.
  const decisions = await decisionGuard(command, parsed, ctx);
  if (decisions.kind === "deny") {
    return decisions;
  }
  // EN: Control checks also apply without active bolts; the remaining checks here are the git rules.
  // RU: Проверки файлов управления действуют и без активных болтов; далее остаются правила git.
  if (ctx.views.length === 0) {
    return checkGit(command, gitContext(ctx));
  }
  const { role } = ctx.caller;
  const readOnly = role !== null;
  if (parsed.unparsable) {
    if (readOnly) {
      return deny(
        "the command cannot be parsed; read-only roles may run only simple allowlisted commands",
      );
    }
    ctx.warn(
      "aidlc-hook: the command cannot be parsed; the write guard covers only its parsable part\n",
    );
  }
  // EN: A read-only role cannot run a line whose arithmetic text or open expansion may hide a command.
  // RU: Роль только для чтения не может выполнять строку, арифметический текст или открытая подстановка которой может скрывать команду.
  if (readOnly && parsed.isAmbiguous === true) {
    return deny(
      "arithmetic text or an open parameter expansion holding a git or gh word hides what runs; read-only roles may run only simple allowlisted commands",
    );
  }
  // EN: Pass 1 over the whole line: the completion gate, whose message takes precedence over the git and write rules.
  // RU: Проход 1 по всей строке: ворота завершения, их сообщение приоритетнее правил git и записи.
  for (const simple of parsed.commands) {
    const completion = await checkCompletion(simple.words, ctx.views);
    if (completion.kind === "deny") {
      return completion;
    }
  }
  // EN: Git rules (FR-16) after the messages of pass 1 and before the write guard.
  // RU: Правила git (FR-16) после сообщений прохода 1 и до защиты записи.
  const git = await checkGit(command, gitContext(ctx));
  if (git.kind === "deny") {
    return git;
  }
  // EN: Pass 2: write-like commands and the read-only allowlist, with the working directory tracked through `cd`.
  // RU: Проход 2: команды записи и список разрешенных команд, рабочий каталог отслеживается через `cd`.
  let cwd: string | null = ctx.cwd;
  const cache: Directories = { list: undefined };
  for (const simple of parsed.commands) {
    const words = simple.words;
    if (words[0] === "cd" || words[0] === "pushd" || words[0] === "popd") {
      cwd = nextDirectory(cwd, words);
      continue;
    }
    const written = checkWrites(simple, cwd, ctx, cache);
    if (written.kind === "deny") {
      return written;
    }
    if (role !== null) {
      const problem = readOnlyProblem(simple, cwd, ctx);
      if (problem !== null) {
        return deny(
          `the ${role} role may run only allowlisted read-only commands (git diff|log|show|blame|grep|rev-parse, rg, grep, ls, cat, head, tail, wc, test commands of the profile, aidlc-gate status): ${problem}`,
        );
      }
    }
  }
  return ALLOW;
}
