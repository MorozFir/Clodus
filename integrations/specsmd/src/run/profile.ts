// EN: Permission profile of a bolt worker: `memory-bank/bolts/<bolt-id>/run/permissions.json` in the settings file form
// EN: of the client (permission rules `allow`, `deny` and the mode `dontAsk`).
// RU: Профиль разрешений рабочего болта: `memory-bank/bolts/<bolt-id>/run/permissions.json` в форме файла настроек
// RU: клиента (правила разрешений `allow`, `deny` и режим `dontAsk`).
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { stagePaths, toPathspec } from "../git/commands/commit-paths.js";
import { loadEffectiveConfig } from "../gate/tests/config.js";
import { HUMAN_ONLY_GATE_COMMANDS } from "../hook/types.js";
import { subagentCommandPrefix } from "../hook/worker-profile.js";
import { RunRefusedError } from "./types.js";

export interface PermissionProfile {
  readonly permissions: {
    readonly defaultMode: "dontAsk";
    readonly allow: readonly string[];
    readonly deny: readonly string[];
  };
}

export interface ProfileInput {
  readonly root: string;
  readonly bolt: string;
  readonly intent: string;
  readonly unit: string;
  readonly type: string;
  readonly worktree: string;
  readonly ownedPaths: readonly string[];
  // EN: Orca program names the worker may call `orchestration` with (the resolver results of the coordinator and of
  // EN: the worker terminal); the name `orca` Orca prints is added to them; none when absent or empty.
  // RU: Имена программы Orca, с которыми рабочий может вызывать `orchestration` (результаты разрешения для координатора
  // RU: и для терминала рабочего); к ним добавляется имя `orca`, которое печатает Orca; если не заданы или пусты,
  // RU: таких правил нет.
  readonly orcaBinaries?: readonly string[];
}

// EN: Repository-relative directory of the toolkit launchers.
// RU: Каталог запускающих скриптов инструментария относительно корня репозитория.
const LAUNCHER_DIR = "integrations/specsmd/bin";

// EN: Toolkit programs a worker runs with any arguments.
// RU: Программы инструментария, которые рабочий запускает с любыми аргументами.
const TOOLKIT_PROGRAMS = ["aidlc-git", "aidlc-gate", "aidlc-models"] as const;

// EN: `aidlc-run` commands a worker runs with any arguments: questions to the coordinator. `finish` is not among them:
// EN: the coordinator records the end of a bolt, so the command falls under `defaultMode: dontAsk` for a worker.
// RU: Команды `aidlc-run`, которые рабочий выполняет с любыми аргументами: вопросы координатору. `finish` среди них нет:
// RU: конец болта записывает координатор, поэтому для рабочего команда подпадает под `defaultMode: dontAsk`.
const WORKER_RUN_COMMANDS = ["ask"] as const;

// EN: Git commands of the allow list that write their output to a file with `--output=<file>` (or an abbreviation of
// EN: it, accepted by git); such a call is denied, since the file may lie outside the paths of the profile.
// RU: Команды git из списка разрешений, которые пишут вывод в файл через `--output=<file>` (или его сокращение,
// RU: принимаемое git); такой вызов запрещен, поскольку файл может лежать вне путей профиля.
const OUTPUT_FILE_GIT_COMMANDS = ["git diff", "git log", "git show"] as const;

// EN: `aidlc-run` commands that record a human decision or start bolts; denied for a worker.
// RU: Команды `aidlc-run`, которые записывают решение человека или запускают болты; запрещены рабочему.
const DENIED_RUN_COMMANDS = ["start", "answer", "autonomy set"] as const;

// EN: Local git commands of a worker.
// RU: Локальные команды git рабочего.
const GIT_COMMANDS = [
  "git add",
  "git commit",
  "git status",
  "git diff",
  "git log",
  "git show",
  "git rev-parse",
] as const;

// EN: Read-only shell commands of a worker.
// RU: Команды оболочки рабочего только для чтения.
const READ_COMMANDS = [
  "ls",
  "pwd",
  "cat",
  "head",
  "tail",
  "wc",
  "grep",
  "rg",
  "sed -n",
  "find",
  "git grep",
] as const;

// EN: Forms of the read-only commands that write files or run other programs; denied (deny wins over the allow rules
// EN: above): `sed -i`/`--in-place`, `find -exec`/`-execdir`/`-ok`/`-okdir`/`-delete`/`-fprint*`/`-fls`, `rg --pre`,
// EN: `git grep -O`/`--open-files-in-pager`.
// RU: Формы команд только для чтения, которые пишут файлы или запускают другие программы; запрещены (deny сильнее
// RU: правил allow выше): `sed -i`/`--in-place`, `find -exec`/`-execdir`/`-ok`/`-okdir`/`-delete`/`-fprint*`/`-fls`,
// RU: `rg --pre`, `git grep -O`/`--open-files-in-pager`.
const WRITING_READ_FORMS = [
  "sed -i*",
  "sed * -i*",
  "sed --in-place*",
  "sed * --in-place*",
  "find *-exec*",
  "find *-ok*",
  "find *-delete*",
  "find *-fprint*",
  "find *-fls*",
  "rg *--pre*",
  "git grep *-O*",
  "git grep *--open-files-in-pager*",
] as const;

// EN: Plain shell commands of every bolt type, with any arguments: they print text and read no worktree file.
// RU: Простые команды оболочки любого типа болта с любыми аргументами: печатают текст и не читают файлов worktree.
const PLAIN_COMMANDS = ["date", "echo", "which"] as const;

// EN: Program name Orca prints in the `orchestration` commands it gives a worker; allowed next to the resolved binaries.
// RU: Имя программы, которое Orca печатает в командах `orchestration` для рабочего; разрешено наряду с разрешенными
// RU: именами программы.
const ORCA_PRINTED_BINARY = "orca";

// EN: Repository-relative completion script of a bolt.
// RU: Скрипт завершения болта относительно корня репозитория.
const COMPLETE_SCRIPT = ".specsmd/aidlc/scripts/bolt-complete.cjs";

/**
 * EN: The completion command of a bolt worker: `node <root>/.specsmd/aidlc/scripts/bolt-complete.cjs <bolt>`. The script
 * EN: is named by its absolute path in the coordinator root, so a file the worker writes at the relative path or in its
 * EN: worktree is never the one that runs; node resolves the modules of the script (`fs-extra`, `js-yaml`) from the
 * EN: directory of the script, that is from the root. The profile allows this command and the brief names it.
 * RU: Команда завершения рабочего болта: `node <root>/.specsmd/aidlc/scripts/bolt-complete.cjs <bolt>`. Скрипт назван
 * RU: абсолютным путем в корне координатора, поэтому файл, записанный рабочим по относительному пути или в своем
 * RU: worktree, никогда не запускается; node находит модули скрипта (`fs-extra`, `js-yaml`) от каталога скрипта, то
 * RU: есть в корне. Профиль разрешает эту команду, задание называет ее.
 */
export function completionCommand(root: string, bolt: string): string {
  const quote = (value: string): string =>
    /^[a-zA-Z0-9_./:-]+$/.test(value)
      ? value
      : `'${value.replaceAll("'", "'\\''")}'`;
  return `node ${quote(resolve(root, COMPLETE_SCRIPT))} ${quote(bolt)}`;
}

// EN: Tools without a path argument a worker uses.
// RU: Инструменты без аргумента пути, которые использует рабочий.
const PLAIN_TOOLS = ["Read", "Glob", "Grep", "Agent", "TodoWrite"] as const;

// EN: Tools whose path rules allow or deny writes: only `Edit`, because the client reports `Write(...)` path rules as
// EN: never matching; the hook matches every write tool against the `Edit(...)` rules.
// RU: Инструменты, чьи правила путей разрешают или запрещают запись: только `Edit`, потому что клиент сообщает о
// RU: правилах пути `Write(...)` как никогда не совпадающих; хук сопоставляет все инструменты записи с правилами `Edit(...)`.
const WRITE_TOOLS = ["Edit"] as const;

// EN: Gate-owned files of the bolt `verification/` directory; the round reports of the roles stay writable.
// RU: Принадлежащие воротам файлы каталога `verification/` болта; отчеты ролей по раундам остаются доступными для записи.
const GATE_FILES = [
  "state.json",
  "findings.json",
  "test-lock.json",
  "conflicts.json",
  "gates/**",
] as const;

const GLOB_CHARS = /[*?[{]/;

const bashRule = (prefix: string): string => `Bash(${prefix}:*)`;

// EN: Path rule of the client for an absolute path: a leading `//` anchors it at the file system root.
// RU: Правило пути клиента для абсолютного пути: ведущий `//` привязывает его к корню файловой системы.
const absolute = (path: string): string => `/${path}`;

const unique = (items: readonly string[]): string[] => [...new Set(items)];

/**
 * EN: Checks every `owned_paths` entry by the pathspec rule of `aidlc-git` (no absolute path, no `..` segment); a
 * EN: refused entry is a `RunRefusedError` (exit 3) naming `owned_paths` and the entry.
 * RU: Проверяет каждую запись `owned_paths` по правилу pathspec `aidlc-git` (без абсолютного пути и сегмента `..`);
 * RU: отклоненная запись - `RunRefusedError` (код 3) с упоминанием `owned_paths` и записи.
 */
export function checkOwnedPaths(
  bolt: string,
  ownedPaths: readonly string[],
): void {
  for (const entry of ownedPaths) {
    try {
      toPathspec(entry);
    } catch (error) {
      throw new RunRefusedError(
        `bolt ${bolt}: owned_paths entry ${JSON.stringify(entry)} is refused: ${(error as Error).message}`,
        { cause: error },
      );
    }
  }
}

// EN: Path patterns of one repository-relative entry inside the worktree: a glob as is, a plain path also as a directory.
// RU: Шаблоны путей одной записи внутри worktree: glob как есть, обычный путь также как каталог.
function entryPatterns(worktree: string, entry: string): string[] {
  const trimmed = entry.replace(/\/+$/, "");
  const base = `${worktree}/${trimmed}`;
  return GLOB_CHARS.test(trimmed) ? [base] : [base, `${base}/**`];
}

const writeRules = (patterns: readonly string[]): string[] =>
  patterns.flatMap((pattern) =>
    WRITE_TOOLS.map((tool) => `${tool}(${absolute(pattern)})`),
  );

// EN: Command prefixes of a verification argv: the words before the first option or placeholder (the program and its
// EN: subcommand words, so the worker may pass its own arguments) and the words before the first placeholder (the
// EN: configured form).
// RU: Префиксы команды из argv проверки: слова до первой опции или подстановки (программа и слова подкоманды, чтобы
// RU: рабочий мог передавать свои аргументы) и слова до первой подстановки (настроенная форма).
function commandPrefixes(argv: readonly string[]): string[] {
  const before = (stop: (word: string) => boolean): string => {
    const at = argv.findIndex(stop);
    return (at === -1 ? argv : argv.slice(0, at)).join(" ");
  };
  return [
    before((word) => word.startsWith("-") || word.includes("{")),
    before((word) => word.includes("{")),
  ];
}

// EN: Build, typecheck, lint, test and list commands of the verification profile of the bolt; none without the config.
// RU: Команды сборки, проверки типов, линтера, тестов и списка из профиля проверки болта; без конфигурации их нет.
async function verificationCommands(
  root: string,
  bolt: string,
): Promise<string[]> {
  if (!existsSync(join(root, "memory-bank", "verification.yaml"))) {
    return [];
  }
  // EN: Only the profile commands are used; bolts that never run `gate init` need no verifier selection.
  // RU: Нужны только команды профиля; болтам без `gate init` выбор верификаторов не требуется.
  const config = await loadEffectiveConfig({
    cwd: root,
    bolt,
    requireSelection: false,
  });
  return unique(
    Object.values(config.profile_config.commands)
      .filter((argv): argv is readonly string[] => Array.isArray(argv))
      .flatMap(commandPrefixes)
      .filter((prefix) => prefix !== ""),
  );
}

// EN: The program forms of a toolkit launcher: bare name, repository-relative and absolute launcher paths.
// RU: Формы программы запускающего скрипта: голое имя, путь относительно репозитория и абсолютные пути.
function launcherForms(input: ProfileInput, program: string): string[] {
  return unique([
    program,
    `${LAUNCHER_DIR}/${program}`,
    `./${LAUNCHER_DIR}/${program}`,
    `${input.worktree}/${LAUNCHER_DIR}/${program}`,
    `${input.root}/${LAUNCHER_DIR}/${program}`,
  ]);
}

// EN: Orca program names of the `orchestration` rules: the name Orca prints and the resolved binaries; none when the
// EN: launch names no Orca binary.
// RU: Имена программы Orca для правил `orchestration`: имя, которое печатает Orca, и разрешенные имена; пусто, если
// RU: запуск не называет программу Orca.
function orcaPrograms(input: ProfileInput): string[] {
  const binaries = input.orcaBinaries ?? [];
  return binaries.length === 0
    ? []
    : unique([ORCA_PRINTED_BINARY, ...binaries]);
}

function allowRules(
  input: ProfileInput,
  verification: readonly string[],
): string[] {
  const paths = stagePaths({
    kind: "bolt",
    intent: input.intent,
    unit: input.unit,
    bolt: input.bolt,
    stage: "construction",
    ownedPaths: input.ownedPaths,
  });
  return unique([
    ...PLAIN_TOOLS,
    ...writeRules(
      paths.flatMap((entry) => entryPatterns(input.worktree, entry)),
    ),
    ...verification.map(bashRule),
    ...TOOLKIT_PROGRAMS.flatMap((program) =>
      launcherForms(input, program).map(bashRule),
    ),
    ...WORKER_RUN_COMMANDS.flatMap((command) =>
      launcherForms(input, "aidlc-run").map((form) =>
        bashRule(`${form} ${command}`),
      ),
    ),
    ...GIT_COMMANDS.map(bashRule),
    ...READ_COMMANDS.map(bashRule),
    ...PLAIN_COMMANDS.map(bashRule),
    bashRule(completionCommand(input.root, input.bolt)),
    ...orcaPrograms(input).map((binary) => bashRule(`${binary} orchestration`)),
    `Bash(${(subagentCommandPrefix(input.worktree).split(";")[0] ?? "").trim()})`,
    `Bash(cd ${input.worktree})`,
  ]);
}

function denyRules(input: ProfileInput): string[] {
  const guarded = [input.worktree, input.root].flatMap((base) => [
    ...GATE_FILES.map(
      (file) => `${base}/memory-bank/bolts/${input.bolt}/verification/${file}`,
    ),
    `${base}/.claude/**`,
    `${base}/memory-bank/intents/${input.intent}/run-state.json`,
  ]);
  const gateForms = [
    ...launcherForms(input, "aidlc-gate"),
    "node integrations/specsmd/dist/bin/aidlc-gate.js",
  ];
  return unique([
    bashRule("git push"),
    ...OUTPUT_FILE_GIT_COMMANDS.map((command) => `Bash(${command} *--out*)`),
    ...WRITING_READ_FORMS.map((form) => `Bash(${form})`),
    bashRule("gh"),
    ...HUMAN_ONLY_GATE_COMMANDS.flatMap((command) =>
      gateForms.map((form) => bashRule(`${form} ${command}`)),
    ),
    ...DENIED_RUN_COMMANDS.flatMap((command) =>
      launcherForms(input, "aidlc-run").map((form) =>
        bashRule(`${form} ${command}`),
      ),
    ),
    ...writeRules(unique(guarded)),
  ]);
}

/**
 * EN: Profile of a bolt: writes inside the worktree for the stage paths of the bolt (bolt directory, `owned_paths`, unit
 * EN: directory), the commands of the verification profile, the toolkit launchers, `aidlc-run ask`, local git, `date`,
 * EN: `echo`, `which`, `node <root>/.specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` (absolute path in the coordinator
 * EN: root, no relative or worktree form) and, for an Orca launch, `orchestration`
 * EN: of `orca` and of the resolved binaries; `git push`, `gh`, the human-only gate commands (bare and launcher forms)
 * EN: and writes of gate-owned files, `.claude/**` and `run-state.json` are denied. Any other call, `aidlc-run finish`,
 * EN: any other `orca` or `node` command included, is denied without a prompt by `defaultMode: dontAsk`. An
 * EN: `owned_paths` entry with `..` or an absolute path is a `RunRefusedError`.
 * RU: Профиль болта: запись внутри worktree для путей стадии болта (каталог болта, `owned_paths`, каталог модуля),
 * RU: команды профиля проверки, запускающие скрипты инструментария, `aidlc-run ask`, локальный git, `date`, `echo`,
 * RU: `which`, `node <root>/.specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` (абсолютный путь в корне координатора, без
 * RU: относительной формы и формы worktree) и для запуска Orca `orchestration` для `orca` и
 * RU: разрешенных имен программы; `git push`, `gh`, команды ворот только для человека (голые и через путь скрипта) и
 * RU: запись файлов ворот, `.claude/**` и `run-state.json` запрещены. Любой другой вызов, включая `aidlc-run finish` и
 * RU: любую другую команду `orca` или `node`, запрещается без запроса через `defaultMode: dontAsk`. Запись
 * RU: `owned_paths` с `..` или абсолютным путем - `RunRefusedError`.
 */
export async function buildPermissionProfile(
  input: ProfileInput,
): Promise<PermissionProfile> {
  checkOwnedPaths(input.bolt, input.ownedPaths);
  const verification = await verificationCommands(input.root, input.bolt);
  return {
    permissions: {
      defaultMode: "dontAsk",
      allow: allowRules(input, verification),
      deny: denyRules(input),
    },
  };
}
