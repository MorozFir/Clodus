// EN: Bash rules of design 6.3: completion gate, human-only commands inside role runs, write-like commands against guarded
// EN: paths and the read-only allowlist. Best effort: interpreter one-liners and indirect writes are not detected, the
// EN: test lock hash of `aidlc-gate green` and `complete-check` is the backstop.
// RU: Правила Bash из дизайна 6.3: ворота завершения, команды только для человека внутри запусков ролей, команды записи против
// RU: охраняемых путей и список разрешенных команд для ролей только для чтения. По возможности: однострочники
// RU: интерпретаторов и косвенная запись не обнаруживаются, страховка - хеш блокировки тестов в `aidlc-gate green`
// RU: и `complete-check`.
import { readdirSync } from "node:fs";
import { isAbsolute, posix } from "node:path";
import { globMatch } from "../shared/glob.js";
import type { GuardView } from "./active.js";
import { checkGit, type GitContext } from "./git-rules.js";
import { checkLocalSettingsAdd } from "./local-settings-rule.js";
import { checkRemovalPath, checkWritePath, type Caller } from "./path-rules.js";
import {
  parseCommandLine,
  type Redirect,
  type SimpleCommand,
} from "./shell.js";
import { ALLOW, deny, type Decision } from "./types.js";
import { listDirectories, relativeToRoot } from "./worktree.js";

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
function gateArguments(words: readonly string[]): string[] | null {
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

function humanOnlyCommand(args: readonly string[]): string | null {
  for (const name of ["checkpoint", "resume", "abort", "budget"]) {
    if (args.includes(name)) {
      return name;
    }
  }
  // EN: The upstream form of `lock` records a human approval; plain `lock` does not.
  // RU: Форма `lock` с `--upstream` фиксирует решение человека; обычный `lock` - нет.
  // EN: An argument with `upstream`, `$` or a backtick may build the flag at run time, so it is treated the same way.
  // RU: Аргумент с `upstream`, `$` или обратной кавычкой может собрать флаг при запуске, поэтому он трактуется так же.
  if (
    args.includes("lock") &&
    args.some(
      (word) =>
        word.includes("upstream") || word.includes("$") || word.includes("`"),
    )
  ) {
    return "lock --upstream";
  }
  for (const [first, second] of [
    ["finding", "accept"],
    ["conflict", "resolve"],
  ] as const) {
    const position = args.indexOf(first);
    if (position !== -1 && args[position + 1] === second) {
      return `${first} ${second}`;
    }
  }
  return null;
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

// EN: `xargs [options] <command>`: the command name, or `null`.
// RU: `xargs [опции] <команда>`: имя команды либо `null`.
function xargsCommand(args: readonly string[]): string | null {
  const withValue = new Set(["-I", "-n", "-P", "-L", "-s", "-d", "-E", "-a"]);
  for (let position = 0; position < args.length; position += 1) {
    const arg = args[position] ?? "";
    if (withValue.has(arg)) {
      position += 1;
    } else if (!arg.startsWith("-")) {
      return baseName(arg);
    }
  }
  return null;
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
function nextDirectory(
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
  // EN: With no active bolt only the git rules apply.
  // RU: Без активного болта действуют только правила git.
  if (ctx.views.length === 0) {
    return checkGit(command, gitContext(ctx));
  }
  const parsed = parseCommandLine(command);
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
  // EN: Pass 1 over the whole line: completion gate and human-only commands, whose messages take precedence.
  // RU: Проход 1 по всей строке: ворота завершения и команды только для человека, их сообщения приоритетны.
  for (const simple of parsed.commands) {
    const completion = await checkCompletion(simple.words, ctx.views);
    if (completion.kind === "deny") {
      return completion;
    }
    if (ctx.caller.agentId !== undefined) {
      const human = humanOnlyCommand(gateArguments(simple.words) ?? []);
      if (human !== null) {
        return deny(
          `aidlc-gate ${human} records a human decision; a role run does not record it, the main session does after the human approves`,
        );
      }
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
