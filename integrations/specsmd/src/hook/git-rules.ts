// EN: Git rules of the Bash guard (FR-16): protected branches, branch names, force push, commit messages, human-only publish.
// EN: Best effort: only direct invocations (and the single `bash -c` / `eval` level of the parser) are inspected; indirect
// EN: calls (`xargs git`, scripts, aliases) are not, the repository hooks are the backstop.
// RU: Правила git защиты Bash (FR-16): защищенные ветки, имена веток, force push, сообщения коммитов, публикация только человеком.
// RU: По возможности: проверяются только прямые вызовы (и один уровень `bash -c` / `eval` разборщика); косвенные вызовы
// RU: (`xargs git`, скрипты, алиасы) не проверяются, страховка - хуки репозитория.
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { basename, isAbsolute, resolve } from "node:path";
import { exec } from "../shared/exec.js";
import {
  GitConfigError,
  loadGitConfig,
  type GitConfig,
} from "../git/config/config.js";
import { classifyBranchName } from "../git/rules/branch-names.js";
import { validateCommitMessage } from "../git/rules/commit-message.js";
import type { Caller } from "./path-rules.js";
import { parseCommandLine, type SimpleCommand } from "./shell.js";
import { ALLOW, deny, type Decision } from "./types.js";

export interface GitContext {
  readonly root: string;
  readonly cwd: string;
  readonly caller: Caller;
}

type RuleId =
  | "protected-branch"
  | "branch-name"
  | "force-push"
  | "commit-message"
  | "hooks-config"
  | "human-only";

const GIT_TIMEOUT_MS = 5000;
const MAX_MESSAGE_FILE_BYTES = 1024 * 1024;
const AIDLC_GIT_WORD = /^aidlc-git(?:\.js|\.ts)?$/;
const NODE_WORDS = new Set(["node", "nodejs"]);
const DYNAMIC_TEXT = /[$`]/;
const BRANCH_PREFIX = "refs/heads/";

/**
 * EN: Text that lists the branch names FR-4 allows; shared with the repository git hooks.
 * RU: Текст со списком имен веток, разрешенных FR-4; общий с хуками git репозитория.
 */
export const EXPECTED_NAMES =
  "expected feature/<name>, fix/<name>, hotfix/<name>, release/<major>.<minor>.<patch> or a work branch " +
  "<topic>--<stage>[--<bolt>]--<intent> with <name> in lowercase kebab-case";

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);

const denial = (rule: RuleId, text: string): Decision =>
  deny(`git guard [${rule}]: ${text}`);

// EN: The command as the developer would type it, for messages: words with shell-special characters are quoted.
// RU: Команда в том виде, как ее набрал бы разработчик, для сообщений: слова со спецсимволами оболочки берутся в кавычки.
function shown(words: readonly string[]): string {
  return words
    .map((word) =>
      word !== "" && /^[\w@%+=:,./-]+$/.test(word)
        ? word
        : `'${word.replaceAll("'", "'\\''")}'`,
    )
    .join(" ");
}

// ---------------------------------------------------------------------------
// EN: Lexer of the raw command line: dynamic words and heredoc bodies, which the parser does not report.
// RU: Лексер исходной командной строки: динамические слова и тела heredoc, которые разборщик не сообщает.
// ---------------------------------------------------------------------------

interface Word {
  readonly value: string;
  // EN: The value depends on an expansion or a command substitution and is not known before the shell runs.
  // RU: Значение зависит от подстановки или раскрытия и неизвестно до запуска оболочки.
  readonly dynamic: boolean;
}

interface Heredoc {
  readonly delimiter: string;
  readonly body: string;
  // EN: Quoted delimiter: the body is literal text.
  // RU: Delimiter в кавычках: тело - буквальный текст.
  readonly literal: boolean;
  // EN: Index of the lexer command that owns the heredoc.
  // RU: Индекс команды лексера, которой принадлежит heredoc.
  readonly command: number;
}

interface Lexed {
  readonly commands: readonly (readonly Word[])[];
  readonly heredocs: readonly Heredoc[];
}

const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const RESERVED = new Set([
  "{",
  "}",
  "!",
  "if",
  "then",
  "elif",
  "else",
  "do",
  "while",
  "until",
  "time",
  "command",
  "exec",
  "nohup",
]);
const DOLLAR_START = /[A-Za-z0-9_{(@*#?!$'"-]/;
const CAT_HEREDOC =
  /\$\(\s*cat\s+<<(-?)\s*(?:'([A-Za-z_][\w-]*)'|"([A-Za-z_][\w-]*)"|\\?([A-Za-z_][\w-]*))[ \t]*\n/y;

// EN: Index just after the parenthesis that closes a `$(` whose content starts at `start`, or -1.
// RU: Индекс сразу после скобки, закрывающей `$(`, содержимое которого начинается с `start`, либо -1.
function closeParen(text: string, start: number): number {
  let depth = 1;
  let index = start;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === "\\") {
      index += 2;
    } else if (char === "'") {
      const end = text.indexOf("'", index + 1);
      index = end === -1 ? text.length : end + 1;
    } else if (char === '"') {
      index += 1;
      while (index < text.length && text.charAt(index) !== '"') {
        index += text.charAt(index) === "\\" ? 2 : 1;
      }
      index += 1;
    } else {
      if (char === "(") {
        depth += 1;
      } else if (char === ")") {
        depth -= 1;
        if (depth === 0) {
          return index + 1;
        }
      }
      index += 1;
    }
  }
  return -1;
}

// EN: Body lines of a heredoc that starts at `from`, up to the line equal to the delimiter; `end` is the index after that line.
// RU: Строки тела heredoc, начинающегося с `from`, до строки, равной разделителю; `end` - индекс после этой строки.
function readHeredocBody(
  text: string,
  from: number,
  delimiter: string,
  stripTabs: boolean,
): { lines: string[]; end: number; closed: boolean } {
  const lines: string[] = [];
  let index = from;
  while (index < text.length) {
    let lineEnd = text.indexOf("\n", index);
    if (lineEnd === -1) {
      lineEnd = text.length;
    }
    const raw = text.slice(index, lineEnd);
    index = Math.min(lineEnd + 1, text.length);
    const line = stripTabs ? raw.replace(/^\t+/, "") : raw;
    if (line === delimiter) {
      return { lines, end: index, closed: true };
    }
    lines.push(stripTabs ? line : raw);
  }
  return { lines, end: index, closed: false };
}

interface PendingDoc {
  readonly command: number;
  readonly delimiter: string;
  readonly stripTabs: boolean;
  readonly literal: boolean;
}

function lex(text: string): Lexed {
  const commands: Word[][] = [];
  const heredocs: Heredoc[] = [];
  const pendingDocs: PendingDoc[] = [];
  let words: Word[] = [];
  let buffer = "";
  let inWord = false;
  let dynamic = false;
  let quoted = false;
  let digitsOnly = true;
  let pending: { heredoc: boolean; stripTabs: boolean } | null = null;
  let index = 0;

  const endWord = (): void => {
    if (!inWord) {
      return;
    }
    const value = buffer;
    const isDynamic = dynamic;
    const wasQuoted = quoted;
    buffer = "";
    inWord = false;
    dynamic = false;
    quoted = false;
    digitsOnly = true;
    if (pending !== null) {
      if (pending.heredoc) {
        pendingDocs.push({
          delimiter: value,
          stripTabs: pending.stripTabs,
          literal: wasQuoted,
          command: commands.length,
        });
      }
      pending = null;
      return;
    }
    if (words.length === 0 && ASSIGNMENT.test(value)) {
      return;
    }
    words.push({ value, dynamic: isDynamic });
  };

  const endCommand = (): void => {
    endWord();
    pending = null;
    while (words.length > 0 && RESERVED.has(words[0]?.value ?? "")) {
      words = words.slice(1);
    }
    if (words.length > 0) {
      commands.push(words);
    }
    words = [];
  };

  const append = (text2: string, plain: boolean): void => {
    inWord = true;
    if (!plain || !/^[0-9]*$/.test(text2)) {
      digitsOnly = false;
    }
    buffer += text2;
  };

  // EN: `$(` at `index`: the recognised `cat <<DELIM ... DELIM` form gives its body, any other substitution is dynamic.
  // RU: `$(` в позиции `index`: распознанная форма `cat <<DELIM ... DELIM` дает свое тело, любая другая подстановка динамическая.
  const dollarParen = (): void => {
    CAT_HEREDOC.lastIndex = index;
    const form = CAT_HEREDOC.exec(text);
    if (form !== null) {
      const delimiter = form[2] ?? form[3] ?? form[4] ?? "";
      const literal = form[2] !== undefined || form[3] !== undefined;
      const body = readHeredocBody(
        text,
        index + form[0].length,
        delimiter,
        form[1] === "-",
      );
      let after = body.end;
      while (/\s/.test(text.charAt(after)) && after < text.length) {
        after += 1;
      }
      if (body.closed && text.charAt(after) === ")") {
        const joined = body.lines.join("\n");
        append(joined, false);
        dynamic = dynamic || (!literal && DYNAMIC_TEXT.test(joined));
        index = after + 1;
        return;
      }
    }
    const close = closeParen(text, index + 2);
    dynamic = true;
    if (close === -1) {
      append(text.slice(index), false);
      index = text.length;
      return;
    }
    append(text.slice(index, close), false);
    index = close;
  };

  // EN: `$` or a backtick outside single quotes: marks the word dynamic and consumes a substitution.
  // RU: `$` или обратная кавычка вне одинарных: помечает слово динамическим и поглощает подстановку.
  const expansion = (): boolean => {
    const char = text.charAt(index);
    if (char === "`") {
      const close = text.indexOf("`", index + 1);
      dynamic = true;
      const end = close === -1 ? text.length : close + 1;
      append(text.slice(index, end), false);
      index = end;
      return true;
    }
    if (char === "$" && text.charAt(index + 1) === "(") {
      dollarParen();
      return true;
    }
    if (char === "$" && DOLLAR_START.test(text.charAt(index + 1))) {
      dynamic = true;
    }
    return false;
  };

  const skipHeredocs = (): void => {
    for (const doc of pendingDocs.splice(0)) {
      const body = readHeredocBody(text, index, doc.delimiter, doc.stripTabs);
      index = body.end;
      heredocs.push({
        delimiter: doc.delimiter,
        body: body.lines.length === 0 ? "" : `${body.lines.join("\n")}\n`,
        literal: doc.literal,
        command: doc.command,
      });
    }
  };

  while (index < text.length) {
    const char = text.charAt(index);
    const next = text.charAt(index + 1);
    if (char === "\\") {
      if (next === "\n") {
        index += 2;
        continue;
      }
      if (index + 1 < text.length) {
        append(next, false);
        quoted = true;
      }
      index += 2;
      continue;
    }
    if (char === "'") {
      const end = text.indexOf("'", index + 1);
      inWord = true;
      quoted = true;
      digitsOnly = false;
      buffer += text.slice(index + 1, end === -1 ? text.length : end);
      index = end === -1 ? text.length : end + 1;
      continue;
    }
    if (char === '"') {
      inWord = true;
      quoted = true;
      digitsOnly = false;
      index += 1;
      while (index < text.length && text.charAt(index) !== '"') {
        const inner = text.charAt(index);
        if (inner === "\\" && index + 1 < text.length) {
          const escaped = text.charAt(index + 1);
          buffer += escaped === "\n" ? "" : escaped;
          index += 2;
        } else if (!expansion()) {
          buffer += inner;
          index += 1;
        }
      }
      index += 1;
      continue;
    }
    if (char === "$" || char === "`") {
      if (expansion()) {
        continue;
      }
      append(char, false);
      index += 1;
      continue;
    }
    if (char === " " || char === "\t") {
      endWord();
      index += 1;
      continue;
    }
    if (char === "\n") {
      endCommand();
      index += 1;
      skipHeredocs();
      continue;
    }
    if (char === "#" && !inWord) {
      const end = text.indexOf("\n", index);
      index = end === -1 ? text.length : end;
      continue;
    }
    if (char === ";" || char === "(" || char === ")" || char === "|") {
      endCommand();
      index += 1;
      continue;
    }
    if (char === "&") {
      if (next === ">") {
        const length = text.charAt(index + 2) === ">" ? 3 : 2;
        endWord();
        pending = { heredoc: false, stripTabs: false };
        index += length;
      } else {
        endCommand();
        index += 1;
      }
      continue;
    }
    if (char === ">" || char === "<") {
      if (inWord && digitsOnly && pending === null) {
        buffer = "";
        inWord = false;
        digitsOnly = true;
      } else {
        endWord();
      }
      let length = 1;
      let heredoc = false;
      let stripTabs = false;
      if (char === "<" && next === "<") {
        const third = text.charAt(index + 2);
        if (third === "<") {
          length = 3;
        } else {
          heredoc = true;
          stripTabs = third === "-";
          length = stripTabs ? 3 : 2;
        }
      } else if (next === ">" || next === "&" || next === "|") {
        length = 2;
      }
      pending = { heredoc, stripTabs };
      index += length;
      continue;
    }
    append(char, true);
    index += 1;
  }
  endCommand();
  return { commands, heredocs };
}

// ---------------------------------------------------------------------------
// EN: Invocations of git, gh and aidlc-git found in the parsed line.
// RU: Вызовы git, gh и aidlc-git, найденные в разобранной строке.
// ---------------------------------------------------------------------------

type Tool = "git" | "gh" | "aidlc-git";

interface GitCall {
  readonly sub: string;
  readonly rest: readonly string[];
  readonly dirs: readonly string[];
  // EN: `--git-dir` / `--work-tree` option: the repository is not the one of the working directory.
  // RU: Опция `--git-dir` / `--work-tree`: репозиторий не тот, что у рабочего каталога.
  readonly redirected: boolean;
  // EN: A global option of an unknown form, possibly with a value: the subcommand cannot be told reliably.
  // RU: Глобальная опция неизвестной формы, возможно со значением: подкоманду нельзя определить надежно.
  readonly unresolved: boolean;
}

interface Invocation {
  readonly command: SimpleCommand;
  // EN: Position of the command among the parsed commands of the line.
  // RU: Позиция команды среди разобранных команд строки.
  readonly index: number;
  readonly tool: Tool;
  readonly args: readonly string[];
  readonly cwd: string | null;
  readonly git: GitCall | null;
  // EN: Directory of the repository the call acts on; `null` when it cannot be known statically.
  // RU: Каталог репозитория, с которым работает вызов; `null`, если статически он неизвестен.
  readonly dir: string | null;
}

const GLOBAL_WITH_VALUE = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--super-prefix",
  "--config-env",
  "--attr-source",
  "--shallow-file",
]);

// EN: Global options of git(1) without a value (or with the value only after `=`); every other option form is unknown.
// RU: Глобальные опции git(1) без значения (или со значением только после `=`); любая другая форма опции неизвестна.
const GLOBAL_FLAGS = new Set([
  "-v",
  "--version",
  "-h",
  "--help",
  "-p",
  "--paginate",
  "-P",
  "--no-pager",
  "--no-replace-objects",
  "--no-lazy-fetch",
  "--no-optional-locks",
  "--no-advice",
  "--bare",
  "--literal-pathspecs",
  "--glob-pathspecs",
  "--noglob-pathspecs",
  "--icase-pathspecs",
  "--html-path",
  "--man-path",
  "--info-path",
]);
const GLOBAL_EQUALS = [
  "--exec-path=",
  "--list-cmds=",
  "--config-env=",
  "--namespace=",
  "--super-prefix=",
  "--attr-source=",
  "--shallow-file=",
];

function parseGitCall(args: readonly string[]): GitCall {
  const dirs: string[] = [];
  let redirected = false;
  let unresolved = false;
  let position = 0;
  while (position < args.length) {
    const arg = args[position] ?? "";
    if (arg === "-C") {
      dirs.push(args[position + 1] ?? "");
      position += 2;
    } else if (GLOBAL_WITH_VALUE.has(arg)) {
      redirected = redirected || arg === "--git-dir" || arg === "--work-tree";
      position += 2;
    } else if (arg.startsWith("--git-dir=") || arg.startsWith("--work-tree=")) {
      redirected = true;
      position += 1;
    } else if (
      GLOBAL_FLAGS.has(arg) ||
      GLOBAL_EQUALS.some((prefix) => arg.startsWith(prefix))
    ) {
      position += 1;
    } else if (arg.startsWith("-")) {
      unresolved = true;
      position += 1;
    } else {
      break;
    }
  }
  return {
    sub: args[position] ?? "",
    rest: args.slice(position + 1),
    dirs,
    redirected,
    unresolved,
  };
}

function toolOf(
  words: readonly string[],
): { tool: Tool; args: readonly string[] } | null {
  const first = baseName(words[0] ?? "");
  if (first === "git" || first === "gh") {
    return { tool: first, args: words.slice(1) };
  }
  if (AIDLC_GIT_WORD.test(first)) {
    return { tool: "aidlc-git", args: words.slice(1) };
  }
  if (NODE_WORDS.has(first) && AIDLC_GIT_WORD.test(baseName(words[1] ?? ""))) {
    return { tool: "aidlc-git", args: words.slice(2) };
  }
  return null;
}

// EN: A `cd` target whose value is known before the shell runs: no expansion, no `~`, no `-`, no glob.
// RU: Цель `cd`, значение которой известно до запуска оболочки: без подстановок, без `~`, без `-`, без шаблонов.
const isStaticPath = (target: string): boolean =>
  !/^(?:-$|~|\+[0-9])/.test(target) && !/[$`*?[\]{}\\]/.test(target);

// EN: Working directory after `cd`, `pushd` or `popd`; `null` when it is unknown.
// RU: Рабочий каталог после `cd`, `pushd` или `popd`; `null`, если он неизвестен.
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
  if (target === undefined || !isStaticPath(target)) {
    return null;
  }
  if (isAbsolute(target)) {
    return target;
  }
  return cwd === null ? null : resolve(cwd, target);
}

function repositoryDir(
  cwd: string | null,
  call: GitCall,
  assignments: readonly string[],
): string | null {
  if (
    call.redirected ||
    assignments.some((item) => /^GIT_(?:DIR|WORK_TREE)=/.test(item))
  ) {
    return null;
  }
  let dir = cwd;
  for (const item of call.dirs) {
    if (item === "") {
      continue;
    }
    if (!isStaticPath(item)) {
      return null;
    }
    if (isAbsolute(item)) {
      dir = item;
    } else {
      dir = dir === null ? null : resolve(dir, item);
    }
  }
  return dir;
}

function collect(
  commands: readonly SimpleCommand[],
  start: string,
): Invocation[] {
  const found: Invocation[] = [];
  let cwd: string | null = start;
  for (const [index, command] of commands.entries()) {
    const first = command.words[0];
    if (first === "cd" || first === "pushd" || first === "popd") {
      cwd = nextDirectory(cwd, command.words);
      continue;
    }
    const tool = toolOf(command.words);
    if (tool === null) {
      continue;
    }
    if (tool.tool === "git") {
      const git = parseGitCall(tool.args);
      found.push({
        command,
        index,
        tool: "git",
        args: tool.args,
        cwd,
        git,
        dir: repositoryDir(cwd, git, command.assignments),
      });
    } else {
      found.push({
        command,
        index,
        tool: tool.tool,
        args: tool.args,
        cwd,
        git: null,
        dir: cwd,
      });
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// EN: State of one check: configuration, current branches, heredocs.
// RU: Состояние одной проверки: конфигурация, текущие ветки, heredoc.
// ---------------------------------------------------------------------------

type Branch =
  | { readonly kind: "branch"; readonly name: string }
  | { readonly kind: "detached" }
  | { readonly kind: "none" }
  | { readonly kind: "unknown"; readonly why: string };

/**
 * EN: Loaded configuration or the joined problems of an invalid `memory-bank/git.yaml`.
 * RU: Загруженная конфигурация либо объединенные проблемы некорректного `memory-bank/git.yaml`.
 */
export type ConfigResult =
  { readonly config: GitConfig } | { readonly problem: string };

interface Run {
  readonly ctx: GitContext;
  readonly raw: string;
  readonly caller: Caller;
  config: Promise<ConfigResult> | undefined;
  lexed: Lexed | undefined;
  readonly branches: Map<string, Promise<Branch>>;
  readonly usedDocs: Set<number>;
  readonly usedCommands: Set<number>;
  readonly commands: readonly SimpleCommand[];
  readonly matched: Map<Invocation, number | null>;
  // EN: Branch each git invocation sees once the branch switches of earlier commands of the line are applied.
  // RU: Ветка, которую видит каждый вызов git с учетом переключений веток более ранними командами строки.
  effective: Map<Invocation, Branch> | undefined;
}

/**
 * EN: Loads `memory-bank/git.yaml` of the repository at `root`; an invalid file gives `problem` instead of throwing.
 * RU: Загружает `memory-bank/git.yaml` репозитория в `root`; некорректный файл дает `problem` вместо исключения.
 */
export async function loadConfig(root: string): Promise<ConfigResult> {
  try {
    return { config: await loadGitConfig(root) };
  } catch (error) {
    if (error instanceof GitConfigError) {
      return { problem: error.problems.join("; ") };
    }
    return {
      problem: error instanceof Error ? error.message : String(error),
    };
  }
}

function configOf(run: Run): Promise<ConfigResult> {
  run.config ??= loadConfig(run.ctx.root);
  return run.config;
}

function lexedOf(run: Run): Lexed {
  run.lexed ??= lex(run.raw);
  return run.lexed;
}

async function resolveBranch(dir: string): Promise<Branch> {
  try {
    const info = await stat(dir);
    if (!info.isDirectory()) {
      return { kind: "unknown", why: `${dir} is not a directory` };
    }
    const result = await exec(["git", "symbolic-ref", "--quiet", "HEAD"], {
      cwd: dir,
      timeoutMs: GIT_TIMEOUT_MS,
      // EN: The message text is matched below, so it must not be translated.
      // RU: Ниже сравнивается текст сообщения, поэтому он не должен переводиться.
      env: {
        GIT_DIR: undefined,
        GIT_WORK_TREE: undefined,
        LC_ALL: "C",
        LANGUAGE: undefined,
      },
    });
    if (result.status === 0) {
      const ref = result.stdout.trim();
      return {
        kind: "branch",
        name: ref.startsWith(BRANCH_PREFIX)
          ? ref.slice(BRANCH_PREFIX.length)
          : ref,
      };
    }
    if (result.status === 1) {
      return { kind: "detached" };
    }
    if (/not a git repository/i.test(result.stderr)) {
      return { kind: "none" };
    }
    return { kind: "unknown", why: result.stderr.trim() };
  } catch (error) {
    return {
      kind: "unknown",
      why: error instanceof Error ? error.message : String(error),
    };
  }
}

function branchOf(run: Run, inv: Invocation): Promise<Branch> {
  const tracked = run.effective?.get(inv);
  if (tracked !== undefined) {
    return Promise.resolve(tracked);
  }
  return diskBranch(run, inv.dir);
}

function diskBranch(run: Run, dir: string | null): Promise<Branch> {
  if (dir === null) {
    return Promise.resolve({
      kind: "unknown",
      why: "the working directory is not known statically",
    });
  }
  let branch = run.branches.get(dir);
  if (branch === undefined) {
    branch = resolveBranch(dir);
    run.branches.set(dir, branch);
  }
  return branch;
}

// ---------------------------------------------------------------------------
// EN: Branch switches inside one line: later commands run on the branch an earlier `checkout` / `switch` selects.
// RU: Переключения веток внутри одной строки: поздние команды работают на ветке, выбранной ранним `checkout` / `switch`.
// ---------------------------------------------------------------------------

const SWITCHED: Branch = {
  kind: "unknown",
  why: "an earlier command of the line may switch the branch",
};

async function repositoryKey(dir: string): Promise<string> {
  try {
    const result = await exec(["git", "rev-parse", "--absolute-git-dir"], {
      cwd: dir,
      timeoutMs: GIT_TIMEOUT_MS,
      env: { GIT_DIR: undefined, GIT_WORK_TREE: undefined, LC_ALL: "C" },
    });
    return result.status === 0 ? result.stdout.trim() : dir;
  } catch {
    return dir;
  }
}

async function localBranchExists(dir: string, name: string): Promise<boolean> {
  try {
    const result = await exec(
      ["git", "show-ref", "--verify", "--quiet", `${BRANCH_PREFIX}${name}`],
      { cwd: dir, timeoutMs: GIT_TIMEOUT_MS },
    );
    return result.status === 0;
  } catch {
    return false;
  }
}

function changesBranch(git: GitCall): boolean {
  return (
    git.sub === "checkout" ||
    git.sub === "switch" ||
    (git.sub === "branch" && branchForm(git.rest).mode === "move")
  );
}

// EN: Branch after a switching command, or `null` when it does not change the branch.
// RU: Ветка после переключающей команды либо `null`, если команда ветку не меняет.
async function branchAfter(
  inv: Invocation,
  git: GitCall,
): Promise<Branch | null> {
  if (git.sub === "branch") {
    return SWITCHED;
  }
  const names = createdNames(git);
  const [created] = names;
  if (created !== undefined) {
    return { kind: "branch", name: created };
  }
  if (git.rest.some((arg) => arg === "--detach" || arg === "-d")) {
    return { kind: "detached" };
  }
  if (
    git.rest.includes("--") ||
    git.rest.some((arg) => arg === "-p" || arg === "--patch")
  ) {
    return null;
  }
  const [target] = operandsOf(git.rest);
  if (target === undefined) {
    return null;
  }
  if (inv.dir === null) {
    return SWITCHED;
  }
  if (await localBranchExists(inv.dir, target)) {
    return { kind: "branch", name: target };
  }
  if (git.sub === "checkout" && existsSync(resolve(inv.dir, target))) {
    return null;
  }
  return SWITCHED;
}

async function trackSwitches(
  run: Run,
  invocations: readonly Invocation[],
): Promise<void> {
  if (!invocations.some((inv) => inv.git !== null && changesBranch(inv.git))) {
    return;
  }
  const effective = new Map<Invocation, Branch>();
  const overrides = new Map<string, Branch>();
  let tainted = false;
  for (const inv of invocations) {
    const git = inv.git;
    if (git === null) {
      continue;
    }
    const key = inv.dir === null ? null : await repositoryKey(inv.dir);
    const known = key === null ? undefined : overrides.get(key);
    const before = tainted
      ? SWITCHED
      : (known ?? (await diskBranch(run, inv.dir)));
    effective.set(inv, before);
    if (changesBranch(git)) {
      const after = await branchAfter(inv, git);
      if (after !== null) {
        if (key === null) {
          tainted = true;
        } else {
          overrides.set(key, after);
        }
      }
    }
  }
  run.effective = effective;
}

// ---------------------------------------------------------------------------
// EN: Option scanners.  RU: Разбор опций.
// ---------------------------------------------------------------------------

// EN: `name` is a long option spelled in full or as an abbreviation of at least `min` characters (including the dashes).
// RU: `name` - длинная опция, записанная полностью либо сокращением не короче `min` символов (с дефисами).
const isLong = (name: string, full: string, min: number): boolean =>
  name.length >= min && full.startsWith(name);

// EN: Values of the options `short` (letters, also in clusters) and `long` of a checkout-like command.
// RU: Значения опций `short` (буквы, в том числе в кластерах) и `long` команды вида checkout.
function optionValues(
  args: readonly string[],
  short: readonly string[],
  long: readonly string[],
): string[] {
  const values: string[] = [];
  for (let position = 0; position < args.length; position += 1) {
    const arg = args[position] ?? "";
    if (arg === "--") {
      break;
    }
    if (arg.startsWith("--")) {
      const equals = arg.indexOf("=");
      const name = equals === -1 ? arg : arg.slice(0, equals);
      if (long.includes(name)) {
        const value =
          equals === -1 ? args[position + 1] : arg.slice(equals + 1);
        if (equals === -1) {
          position += 1;
        }
        if (value !== undefined) {
          values.push(value);
        }
      }
    } else if (arg.startsWith("-") && arg.length > 1) {
      for (let at = 1; at < arg.length; at += 1) {
        if (short.includes(arg.charAt(at))) {
          const attached = arg.slice(at + 1);
          const value = attached === "" ? args[position + 1] : attached;
          if (attached === "") {
            position += 1;
          }
          if (value !== undefined) {
            values.push(value);
          }
          break;
        }
      }
    }
  }
  return values;
}

const operandsOf = (args: readonly string[]): string[] => {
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
};

type BranchMode = "list" | "create" | "move" | "copy" | "delete";

interface BranchForm {
  readonly mode: BranchMode;
  readonly operands: readonly string[];
  readonly force: boolean;
}

const BRANCH_LISTING_LONG = [
  "--list",
  "--show-current",
  "--contains",
  "--no-contains",
  "--merged",
  "--no-merged",
  "--points-at",
  "--set-upstream-to",
  "--unset-upstream",
  "--edit-description",
  "--all",
  "--remotes",
  "--verbose",
  "--sort",
  "--format",
  "--column",
];

// EN: Mode of `git branch` from its options: listing and upstream commands, delete, move, copy or create.
// RU: Режим `git branch` по его опциям: просмотр и команды upstream, удаление, переименование, копирование или создание.
function branchForm(rest: readonly string[]): BranchForm {
  let mode: BranchMode = "create";
  let force = false;
  let listing = false;
  for (const arg of rest) {
    if (arg === "--") {
      break;
    }
    if (arg.startsWith("--")) {
      const name = arg.split("=")[0] ?? arg;
      if (name === "--delete") {
        mode = "delete";
      } else if (name === "--move") {
        mode = "move";
      } else if (name === "--copy") {
        mode = "copy";
      } else if (name === "--force") {
        force = true;
      } else if (BRANCH_LISTING_LONG.some((item) => isLong(name, item, 4))) {
        listing = true;
      }
    } else if (arg.startsWith("-") && arg.length > 1) {
      for (const letter of arg.slice(1)) {
        if (letter === "d" || letter === "D") {
          mode = "delete";
        } else if (letter === "m" || letter === "M") {
          mode = "move";
        } else if (letter === "c" || letter === "C") {
          mode = "copy";
        } else if ("larvu".includes(letter)) {
          listing = true;
        }
        force = force || letter === "f" || letter === "M" || letter === "D";
      }
    }
  }
  const operands = operandsOf(rest);
  if (listing && mode === "create") {
    return { mode: "list", operands, force };
  }
  if (mode === "create" && operands.length === 0) {
    return { mode: "list", operands, force };
  }
  return { mode, operands, force };
}

// EN: Names of the branches that a command creates or renames to; only the creation and rename forms of the plan.
// RU: Имена веток, которые создает команда или в которые переименовывает; только формы создания и переименования из плана.
function createdNames(git: GitCall): string[] {
  const { sub, rest } = git;
  if (sub === "checkout") {
    return optionValues(rest, ["b", "B"], ["--orphan"]);
  }
  if (sub === "switch") {
    return optionValues(
      rest,
      ["c", "C"],
      ["--create", "--force-create", "--orphan"],
    );
  }
  if (sub === "branch") {
    const form = branchForm(rest);
    if (form.mode === "create") {
      return form.operands.slice(0, 1);
    }
    if (form.mode === "move" || form.mode === "copy") {
      return form.operands.slice(-1);
    }
    return [];
  }
  if (sub === "worktree" && rest[0] === "add") {
    const tokens = rest.slice(1);
    const named = optionValues(tokens, ["b", "B"], []);
    if (named.length > 0) {
      return named;
    }
    const detached = tokens.some((token) => isLong(token, "--detach", 5));
    const paths = operandsOf(
      tokens.filter(
        (token, at) => token !== "--reason" && tokens[at - 1] !== "--reason",
      ),
    );
    const only = paths[0];
    return detached || paths.length !== 1 || only === undefined
      ? []
      : [basename(only)];
  }
  return [];
}

interface PushForm {
  readonly force: boolean;
  readonly deleteRefs: boolean;
  readonly everything: boolean;
  readonly tags: boolean;
  readonly refspecs: readonly string[];
}

const PUSH_WITH_VALUE = new Set([
  "--repo",
  "-o",
  "--push-option",
  "--receive-pack",
  "--exec",
]);

function pushForm(rest: readonly string[]): PushForm {
  let force = false;
  let deleteRefs = false;
  let everything = false;
  let tags = false;
  let repo = false;
  const operands: string[] = [];
  for (let position = 0; position < rest.length; position += 1) {
    const arg = rest[position] ?? "";
    if (arg === "--") {
      operands.push(...rest.slice(position + 1));
      break;
    }
    if (PUSH_WITH_VALUE.has(arg)) {
      repo = repo || arg === "--repo";
      position += 1;
    } else if (arg.startsWith("--")) {
      const name = arg.split("=")[0] ?? arg;
      repo = repo || name === "--repo";
      force =
        force ||
        name === "--force" ||
        name === "--force-with-lease" ||
        name === "--force-if-includes";
      deleteRefs = deleteRefs || name === "--delete";
      everything = everything || name === "--all" || name === "--mirror";
      tags = tags || name === "--tags";
    } else if (arg.startsWith("-") && arg.length > 1) {
      for (let at = 1; at < arg.length; at += 1) {
        const letter = arg.charAt(at);
        if (letter === "o") {
          position += at === arg.length - 1 ? 1 : 0;
          break;
        }
        force = force || letter === "f";
        deleteRefs = deleteRefs || letter === "d";
      }
    } else {
      operands.push(arg);
    }
  }
  const refspecs = repo ? operands : operands.slice(1);
  return {
    force: force || refspecs.some((spec) => spec.startsWith("+")),
    deleteRefs,
    everything,
    tags,
    refspecs,
  };
}

// EN: `null` marks the current branch (a bare push, `HEAD`); `"*"` marks a destination with a wildcard.
// RU: `null` обозначает текущую ветку (голый push, `HEAD`); `"*"` обозначает назначение с шаблоном.
function pushDestinations(form: PushForm): (string | null)[] {
  if (form.refspecs.length === 0) {
    return form.tags ? [] : [null];
  }
  return form.refspecs.map((raw) => {
    const spec = raw.startsWith("+") ? raw.slice(1) : raw;
    const colon = spec.lastIndexOf(":");
    let destination = colon === -1 ? spec : spec.slice(colon + 1);
    if (destination === "") {
      destination = spec.slice(0, colon);
    }
    if (destination.startsWith(BRANCH_PREFIX)) {
      destination = destination.slice(BRANCH_PREFIX.length);
    }
    if (destination.includes("*")) {
      return "*";
    }
    return destination === "" || destination === "HEAD" || destination === "@"
      ? null
      : destination;
  });
}

// ---------------------------------------------------------------------------
// EN: Rule protected-branch.  RU: Правило protected-branch.
// ---------------------------------------------------------------------------

const GUARDED_SUBS = new Set([
  "commit",
  "merge",
  "rebase",
  "reset",
  "cherry-pick",
  "revert",
  "am",
  "pull",
]);
const FF_SAFE_FLAGS = new Set([
  "--ff-only",
  "-q",
  "--quiet",
  "-v",
  "--verbose",
  "--stat",
  "--no-stat",
  "--no-edit",
  "--progress",
]);

// EN: Why `sub` is not allowed on a protected branch `current` (`null` when it is not known), or `null` when it is allowed.
// RU: Почему `sub` не разрешена на защищенной ветке `current` (`null`, если она неизвестна), либо `null`, если разрешена.
function protectedProblem(
  sub: string,
  rest: readonly string[],
  config: GitConfig,
  current: string | null,
): string | null {
  if (sub !== "merge" && sub !== "pull") {
    return `git ${sub} changes the protected branch`;
  }
  const flags = rest.filter((arg) => arg.startsWith("-"));
  const operands = rest.filter((arg) => !arg.startsWith("-"));
  const plain =
    flags.includes("--ff-only") &&
    flags.every((flag) => FF_SAFE_FLAGS.has(flag));
  if (!plain) {
    return `git ${sub} is allowed on a protected branch only as a fast-forward (--ff-only)`;
  }
  if (sub === "merge") {
    const expected = current === null ? null : `${config.remote}/${current}`;
    return expected !== null &&
      operands.length === 1 &&
      operands[0] === expected
      ? null
      : `git merge is allowed on a protected branch only as --ff-only ${config.remote}/<current branch>`;
  }
  const [remote, branch] = operands;
  if (
    operands.length > 2 ||
    (remote !== undefined && remote !== config.remote)
  ) {
    return `git pull --ff-only is allowed on a protected branch only from ${config.remote}`;
  }
  if (branch !== undefined && branch !== current) {
    return "git pull --ff-only is allowed on a protected branch only for the branch itself";
  }
  return null;
}

async function checkBranchRefs(
  run: Run,
  inv: Invocation,
  git: GitCall,
  config: GitConfig,
): Promise<string | null> {
  const form = branchForm(git.rest);
  const protectedNames = config.protected_branches;
  const named = (names: readonly string[]): string | undefined =>
    names.find((name) => protectedNames.includes(name));
  let target: string | undefined;
  if (form.mode === "delete" || form.mode === "move") {
    target = named(form.operands);
  } else if (form.mode === "copy") {
    target = named(form.operands.slice(-1));
  } else if (form.mode === "create" && form.force) {
    target = named(form.operands.slice(0, 1));
  }
  if (target !== undefined) {
    return `git branch would change the protected branch "${target}"`;
  }
  if (form.mode === "move" && form.operands.length === 1) {
    const current = await branchOf(run, inv);
    if (current.kind === "unknown") {
      return `git branch renames the current branch and it cannot be determined (${current.why})`;
    }
    if (current.kind === "branch" && protectedNames.includes(current.name)) {
      return `git branch would rename the protected branch "${current.name}"`;
    }
  }
  return null;
}

async function checkPush(
  run: Run,
  inv: Invocation,
  git: GitCall,
  config: GitConfig,
): Promise<string | null> {
  const form = pushForm(git.rest);
  if (form.everything) {
    return "git push --all / --mirror updates protected branches";
  }
  for (const destination of pushDestinations(form)) {
    if (destination === "*") {
      return "git push with a wildcard destination can update a protected branch";
    }
    if (destination !== null) {
      if (config.protected_branches.includes(destination)) {
        return `git push targets the protected branch "${destination}"`;
      }
      continue;
    }
    const current = await branchOf(run, inv);
    if (current.kind === "unknown") {
      return `git push without an explicit branch pushes the current branch and it cannot be determined (${current.why})`;
    }
    if (
      current.kind === "branch" &&
      config.protected_branches.includes(current.name)
    ) {
      return `git push without an explicit branch pushes the protected branch "${current.name}"`;
    }
  }
  return null;
}

const REBASE_WITH_VALUE = new Set([
  "--onto",
  "-s",
  "--strategy",
  "-X",
  "--strategy-option",
  "-x",
  "--exec",
]);

// EN: `git rebase <upstream> <branch>` switches to <branch> and rewrites it: the branch operand when it is protected.
// RU: `git rebase <upstream> <branch>` переключается на <branch> и переписывает ее: операнд-ветка, если она защищена.
function rebasedProtected(
  rest: readonly string[],
  config: GitConfig,
): string | undefined {
  const operands: string[] = [];
  for (let position = 0; position < rest.length; position += 1) {
    const arg = rest[position] ?? "";
    if (REBASE_WITH_VALUE.has(arg)) {
      position += 1;
    } else if (!arg.startsWith("-")) {
      operands.push(arg);
    }
  }
  const branch = operands[1];
  return branch !== undefined && config.protected_branches.includes(branch)
    ? branch
    : undefined;
}

async function checkProtected(
  run: Run,
  inv: Invocation,
): Promise<Decision | null> {
  const git = inv.git;
  if (git === null) {
    return null;
  }
  if (git.unresolved) {
    // EN: No rule id: the rule that applies is unknown while the subcommand is unknown.
    // RU: Без идентификатора правила: пока подкоманда неизвестна, неизвестно и применимое правило.
    return deny(
      `git guard: the git subcommand cannot be determined because of a global option of an unknown form: ${shown(inv.command.words)}; put the subcommand right after known global options`,
    );
  }
  const { sub, rest } = git;
  const guarded = GUARDED_SUBS.has(sub);
  if (!guarded && sub !== "branch" && sub !== "push") {
    return null;
  }
  const loaded = await configOf(run);
  if ("problem" in loaded) {
    return denial(
      "protected-branch",
      `git ${sub} cannot be checked because memory-bank/git.yaml is invalid: ${loaded.problem}`,
    );
  }
  const { config } = loaded;
  let reason: string | null = null;
  if (sub === "branch") {
    reason = await checkBranchRefs(run, inv, git, config);
  } else if (sub === "push") {
    reason = await checkPush(run, inv, git, config);
  } else if (sub === "rebase" && rebasedProtected(rest, config) !== undefined) {
    reason = `git rebase would rewrite the protected branch "${rebasedProtected(rest, config) ?? ""}"`;
  } else {
    const current = await branchOf(run, inv);
    if (current.kind === "unknown") {
      const problem = protectedProblem(sub, rest, config, null);
      reason =
        problem === null
          ? null
          : `${problem}; the current branch cannot be determined (${current.why})`;
    } else if (
      current.kind === "branch" &&
      config.protected_branches.includes(current.name)
    ) {
      const problem = protectedProblem(sub, rest, config, current.name);
      reason = problem === null ? null : `${problem} "${current.name}"`;
    }
  }
  return reason === null
    ? null
    : denial(
        "protected-branch",
        `${reason}: ${shown(inv.command.words)}; protected branches (${config.protected_branches.join(", ")}) change only through a merge request, a fast-forward to ${config.remote}/<branch> is allowed`,
      );
}

// ---------------------------------------------------------------------------
// EN: Rule branch-name.  RU: Правило branch-name.
// ---------------------------------------------------------------------------

async function checkBranchName(
  run: Run,
  inv: Invocation,
): Promise<Decision | null> {
  const git = inv.git;
  if (git === null) {
    return null;
  }
  const names = createdNames(git);
  if (names.length === 0) {
    return null;
  }
  const loaded = await configOf(run);
  if ("problem" in loaded) {
    return denial(
      "branch-name",
      `branch names cannot be checked because memory-bank/git.yaml is invalid: ${loaded.problem}`,
    );
  }
  for (const name of names) {
    const found = classifyBranchName(name, loaded.config);
    if (found.kind === "protected") {
      return denial(
        "branch-name",
        `"${name}" is a protected branch name and cannot be created: ${shown(inv.command.words)}; ${EXPECTED_NAMES}`,
      );
    }
    if (found.kind === "invalid") {
      return denial(
        "branch-name",
        `${(found.problems ?? [`"${name}": invalid branch name`]).join("; ")}: ${shown(inv.command.words)}; ${EXPECTED_NAMES}`,
      );
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// EN: Rule force-push.  RU: Правило force-push.
// ---------------------------------------------------------------------------

function checkForcePush(inv: Invocation): Decision | null {
  const git = inv.git;
  if (git === null || git.sub !== "push" || !pushForm(git.rest).force) {
    return null;
  }
  return denial(
    "force-push",
    `a forced push rewrites the history of the remote branch: ${shown(inv.command.words)}; push without --force, --force-with-lease, --force-if-includes and a "+" refspec`,
  );
}

// ---------------------------------------------------------------------------
// EN: Rule commit-message.  RU: Правило commit-message.
// ---------------------------------------------------------------------------

// EN: Words of a commit command with the dynamic flag: from the lexer when a word has `$` or a backtick, else from the parser.
// RU: Слова команды commit с признаком динамичности: из лексера, если в слове есть `$` или обратная кавычка, иначе из разборщика.
// EN: The lexer command that corresponds to a parsed command: same words wherever the parser word has no expansion.
// RU: Команда лексера, соответствующая разобранной команде: те же слова везде, где в слове разборщика нет подстановок.
function matchLex(run: Run, inv: Invocation): number | null {
  const cached = run.matched.get(inv);
  if (cached !== undefined) {
    return cached;
  }
  const parsed = inv.command.words;
  const firstDynamic = parsed.findIndex((word) => DYNAMIC_TEXT.test(word));
  let found: number | null = null;
  for (const [number, candidate] of lexedOf(run).commands.entries()) {
    if (run.usedCommands.has(number) || candidate.length <= firstDynamic) {
      continue;
    }
    const same = parsed.every(
      (value, at) =>
        DYNAMIC_TEXT.test(value) ||
        at >= candidate.length ||
        candidate[at]?.value === value,
    );
    if (same) {
      run.usedCommands.add(number);
      found = number;
      break;
    }
  }
  run.matched.set(inv, found);
  return found;
}

// EN: Words of a commit command with the dynamic flag: from the lexer when a word has `$` or a backtick, else from the parser.
// RU: Слова команды commit с признаком динамичности: из лексера, если в слове есть `$` или обратная кавычка, иначе из разборщика.
function wordsOf(run: Run, inv: Invocation): Word[] {
  const parsed = inv.command.words;
  const fallback = parsed.map((value) => ({
    value,
    dynamic: DYNAMIC_TEXT.test(value),
  }));
  if (!parsed.some((word) => DYNAMIC_TEXT.test(word))) {
    return fallback;
  }
  const number = matchLex(run, inv);
  const candidate = number === null ? undefined : lexedOf(run).commands[number];
  return candidate === undefined ? fallback : [...candidate];
}

interface Source {
  readonly kind: "text" | "file" | "trailer";
  readonly word: Word;
}

const COMMIT_VALUE_LETTERS = new Set(["m", "F", "C", "c", "t", "S", "u"]);

// EN: Message sources of `git commit`: `-m`, `-F` (also in short clusters and abbreviations) and `--trailer`.
// RU: Источники сообщения `git commit`: `-m`, `-F` (в том числе в кластерах и сокращениях) и `--trailer`.
function commitSources(args: readonly Word[]): Source[] {
  const sources: Source[] = [];
  for (let position = 0; position < args.length; position += 1) {
    const word = args[position];
    const arg = word?.value ?? "";
    if (word === undefined || arg === "--") {
      break;
    }
    if (arg.startsWith("--")) {
      const equals = arg.indexOf("=");
      const name = equals === -1 ? arg : arg.slice(0, equals);
      const kind = isLong(name, "--message", 4)
        ? "text"
        : isLong(name, "--file", 5)
          ? "file"
          : isLong(name, "--trailer", 4)
            ? "trailer"
            : null;
      if (kind !== null) {
        let value: Word | undefined;
        if (equals === -1) {
          position += 1;
          value = args[position];
        } else {
          value = { value: arg.slice(equals + 1), dynamic: word.dynamic };
        }
        if (value !== undefined) {
          sources.push({ kind, word: value });
        }
      }
    } else if (arg.startsWith("-") && arg.length > 1) {
      for (let at = 1; at < arg.length; at += 1) {
        const letter = arg.charAt(at);
        if (!COMMIT_VALUE_LETTERS.has(letter)) {
          continue;
        }
        const attached = arg.slice(at + 1);
        if (letter === "m" || letter === "F") {
          let value: Word | undefined;
          if (attached === "") {
            position += 1;
            value = args[position];
          } else {
            value = { value: attached, dynamic: word.dynamic };
          }
          if (value !== undefined) {
            sources.push({
              kind: letter === "m" ? "text" : "file",
              word: value,
            });
          }
        } else if (attached === "" && letter !== "S" && letter !== "u") {
          position += 1;
        }
        break;
      }
    }
  }
  return sources;
}

// EN: Standard input given to the commit by a heredoc or a here-string, or why it is not available.
// RU: Стандартный ввод коммита из heredoc или here-string либо причина, по которой он недоступен.
function standardInput(
  run: Run,
  inv: Invocation,
): { text: string } | { problem: string } {
  const redirect = [...inv.command.redirects]
    .reverse()
    .find((item) => /^0?<{2,3}-?$/.test(item.op));
  if (redirect === undefined) {
    return {
      problem:
        "the message is read from standard input, which is not a heredoc and cannot be inspected",
    };
  }
  if (redirect.op.endsWith("<<<")) {
    return DYNAMIC_TEXT.test(redirect.target)
      ? { problem: "the here-string message is not statically known" }
      : { text: `${redirect.target}\n` };
  }
  const owner = matchLex(run, inv);
  const number = lexedOf(run).heredocs.findIndex(
    (doc, at) =>
      doc.command === owner &&
      doc.delimiter === redirect.target &&
      !run.usedDocs.has(at),
  );
  const { heredocs } = lexedOf(run);
  const doc = heredocs[number];
  if (doc === undefined) {
    return { problem: "the heredoc body of the message was not found" };
  }
  run.usedDocs.add(number);
  return !doc.literal && DYNAMIC_TEXT.test(doc.body)
    ? { problem: "the heredoc message contains expansions and is not static" }
    : { text: doc.body };
}

// EN: `git commit --trailer` accepts `key=value` as well as `key: value`; both give the line `key: value`.
// RU: `git commit --trailer` принимает `key=value` так же, как `key: value`; оба дают строку `key: value`.
function normalizeTrailer(trailer: string): string {
  const separator = trailer.search(/[:=]/);
  return separator === -1
    ? trailer
    : `${trailer.slice(0, separator).trim()}: ${trailer.slice(separator + 1).trim()}`;
}

const HARMLESS_COMMANDS = new Set([
  "cd",
  "pushd",
  "popd",
  "ls",
  "pwd",
  "echo",
  "printf",
  "cat",
  "head",
  "tail",
  "wc",
  "grep",
  "rg",
  "test",
  "[",
  "true",
  "false",
  "date",
  "stat",
  "diff",
  "which",
  "sleep",
  "aidlc-gate",
  "gh",
]);
const HARMLESS_GIT = new Set([
  "status",
  "log",
  "diff",
  "show",
  "add",
  "rev-parse",
  "fetch",
  "branch",
  "ls-files",
  "blame",
  "grep",
  "remote",
]);

// EN: A command that may create or change a file: a write redirect or a command outside the harmless list.
// RU: Команда, которая может создать или изменить файл: перенаправление на запись либо команда вне списка безвредных.
function mayWriteFiles(command: SimpleCommand): boolean {
  if (
    command.redirects.some(
      (item) =>
        item.op.includes(">") &&
        item.target !== "/dev/null" &&
        !(item.op.endsWith("&") && /^(?:[0-9]+-?|-)$/.test(item.target)),
    )
  ) {
    return true;
  }
  const first = command.words[0];
  if (first === undefined) {
    return false;
  }
  const name = baseName(first);
  if (name === "git") {
    return !HARMLESS_GIT.has(parseGitCall(command.words.slice(1)).sub);
  }
  return !HARMLESS_COMMANDS.has(name) && !AIDLC_GIT_WORD.test(name);
}

async function readMessageFile(
  path: string,
  dir: string | null,
): Promise<{ text: string } | { problem: string }> {
  if (!isAbsolute(path) && dir === null) {
    return { problem: `${path}: the working directory is not known` };
  }
  const file = isAbsolute(path) ? path : resolve(dir ?? "/", path);
  try {
    const info = await stat(file);
    if (!info.isFile()) {
      return { problem: `${file} is not a regular file` };
    }
    if (info.size > MAX_MESSAGE_FILE_BYTES) {
      return {
        problem: `${file} is larger than ${String(MAX_MESSAGE_FILE_BYTES)} bytes`,
      };
    }
    return { text: await readFile(file, "utf8") };
  } catch (error) {
    return {
      problem: `${file} cannot be read: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

async function checkCommitMessage(
  run: Run,
  inv: Invocation,
): Promise<Decision | null> {
  const git = inv.git;
  if (git === null || git.sub !== "commit") {
    return null;
  }
  const words = wordsOf(run, inv);
  // EN: The subcommand stands before any expansion, so its index is the same in the parser and in the lexer words.
  // RU: Подкоманда стоит до любых подстановок, поэтому ее индекс одинаков в словах разборщика и лексера.
  const subAt = inv.command.words.length - git.rest.length;
  const sources = commitSources(words.slice(subAt));
  if (sources.length === 0) {
    return null;
  }
  const shownCommand = shown(inv.command.words);
  const fail = (text: string): Decision =>
    denial("commit-message", `${text}: ${shownCommand}`);
  const parts: string[] = [];
  const trailers: string[] = [];
  for (const { kind, word } of sources) {
    if (word.dynamic) {
      return fail(
        `the ${kind === "file" ? "message file" : "message"} is not statically known (expansion or command substitution in ${JSON.stringify(word.value)})`,
      );
    }
    if (kind === "trailer") {
      trailers.push(normalizeTrailer(word.value));
    } else if (kind === "text") {
      parts.push(word.value);
    } else {
      if (
        word.value !== "-" &&
        run.commands.slice(0, inv.index).some(mayWriteFiles)
      ) {
        return fail(
          `the message file ${word.value} may be written by an earlier command of the line and is not statically known`,
        );
      }
      const content =
        word.value === "-"
          ? standardInput(run, inv)
          : await readMessageFile(word.value, inv.dir);
      if ("problem" in content) {
        return fail(`the message cannot be validated: ${content.problem}`);
      }
      parts.push(content.text);
    }
  }
  const loaded = await configOf(run);
  if ("problem" in loaded) {
    return fail(
      `the message cannot be validated because memory-bank/git.yaml is invalid: ${loaded.problem}`,
    );
  }
  try {
    if (parts.length === 0) {
      // EN: Only trailers: the subject comes from the editor, so only the forbidden patterns apply to the trailers.
      // RU: Только trailers: тема приходит из редактора, поэтому к trailers применяются лишь запрещенные шаблоны.
      const text = trailers.join("\n");
      const hit = loaded.config.commit.forbidden_patterns.find((pattern) =>
        new RegExp(pattern, "m").test(text),
      );
      return hit === undefined
        ? null
        : fail(`message matches forbidden pattern ${hit}`);
    }
    const result = validateCommitMessage(
      [...parts, ...trailers].join("\n\n"),
      loaded.config,
      { cleanup: "message" },
    );
    return result.ok ? null : fail(result.problems.join("; "));
  } catch (error) {
    return fail(
      error instanceof GitConfigError
        ? error.problems.join("; ")
        : error instanceof Error
          ? error.message
          : String(error),
    );
  }
}

// ---------------------------------------------------------------------------
// EN: Rule hooks-config.  RU: Правило hooks-config.
// ---------------------------------------------------------------------------

const PROTECTED_CONFIG_KEYS = new Set([
  "core.hookspath",
  "aidlc.hooksinstalled",
]);
const PROTECTED_SECTIONS = new Set(["core", "aidlc"]);
const CONFIG_READ_OPTIONS = new Set([
  "--get",
  "--get-all",
  "--get-regexp",
  "--get-urlmatch",
  "--get-color",
  "--get-colorbool",
  "--list",
  "-l",
]);
const CONFIG_WITH_VALUE = new Set([
  "-f",
  "--file",
  "--blob",
  "--default",
  "--type",
  "-t",
  "--comment",
  "--value",
]);
const CONFIG_WRITE_OPTIONS = new Set([
  "--add",
  "--replace-all",
  "--unset",
  "--unset-all",
]);
const BYPASS_SUBS = new Set([
  "commit",
  "merge",
  "cherry-pick",
  "revert",
  "am",
  "push",
]);
const VALUE_LETTERS: Readonly<Record<string, string>> = {
  commit: "mFCct",
  merge: "mFsX",
  "cherry-pick": "mX",
  revert: "mX",
  am: "pC",
  push: "o",
};
const LONG_WITH_VALUE = new Set([
  "--message",
  "--file",
  "--author",
  "--date",
  "--template",
  "--reuse-message",
  "--reedit-message",
  "--fixup",
  "--squash",
  "--cleanup",
  "--trailer",
  "--strategy",
  "--strategy-option",
  "--push-option",
  "--repo",
  "--receive-pack",
  "--exec",
]);

// EN: Keys that decide which hooks run or pull in other configuration files: `core.hooksPath`, the marker, `include.path`, `includeIf.<condition>.path`.
// RU: Ключи, определяющие, какие хуки выполняются или подключают другие файлы конфигурации: `core.hooksPath`, маркер, `include.path`, `includeIf.<условие>.path`.
const isProtectedKey = (key: string): boolean => {
  const lower = key.toLowerCase();
  return (
    PROTECTED_CONFIG_KEYS.has(lower) ||
    lower === "include.path" ||
    /^includeif\..+\.path$/.test(lower)
  );
};

const hooksConfigDenial = (inv: Invocation, reason: string): Decision =>
  denial(
    "hooks-config",
    `${reason}: ${shown(inv.command.words)}; the repository hooks are managed only by aidlc-git hooks install | uninstall`,
  );

// EN: `git config` form that changes `core.hooksPath` or the marker, or `null` when the form only reads or touches other keys.
// RU: Форма `git config`, меняющая `core.hooksPath` или маркер, либо `null`, если форма только читает или трогает другие ключи.
function configProblem(rest: readonly string[]): string | null {
  const operands: string[] = [];
  let read = false;
  let write = false;
  let edit = false;
  let section: "remove" | "rename" | null = null;
  for (let position = 0; position < rest.length; position += 1) {
    const arg = rest[position] ?? "";
    if (arg === "--") {
      operands.push(...rest.slice(position + 1));
      break;
    }
    if (arg.startsWith("--")) {
      const equals = arg.indexOf("=");
      const name = equals === -1 ? arg : arg.slice(0, equals);
      read = read || CONFIG_READ_OPTIONS.has(name);
      write = write || CONFIG_WRITE_OPTIONS.has(name);
      edit = edit || isLong(name, "--edit", 4);
      if (name === "--remove-section") {
        section = "remove";
      } else if (name === "--rename-section") {
        section = "rename";
      }
      if (equals === -1 && CONFIG_WITH_VALUE.has(name)) {
        position += 1;
      }
    } else if (arg.startsWith("-") && arg.length > 1) {
      for (let at = 1; at < arg.length; at += 1) {
        const letter = arg.charAt(at);
        if (letter === "e") {
          edit = true;
        } else if (letter === "l") {
          read = true;
        } else if (CONFIG_WITH_VALUE.has(`-${letter}`)) {
          position += at === arg.length - 1 ? 1 : 0;
          break;
        }
      }
    } else {
      operands.push(arg);
    }
  }
  const verb = operands[0];
  if (verb === "edit" || edit) {
    return "git config opens the configuration for editing";
  }
  const verbSection =
    verb === "remove-section"
      ? "remove"
      : verb === "rename-section"
        ? "rename"
        : null;
  if (section !== null || verbSection !== null) {
    // EN: The section names are the operands after the verb; a rename names both the old and the new section.
    // RU: Имена секций это операнды после глагола; переименование называет и старую, и новую секцию.
    const kind = section ?? verbSection ?? "remove";
    const names = (verbSection === null ? operands : operands.slice(1))
      .slice(0, kind === "rename" ? 2 : 1)
      .map((item) => item.toLowerCase());
    const hit = names.find(
      (name) =>
        PROTECTED_SECTIONS.has(name.split(".")[0] ?? name) ||
        DYNAMIC_TEXT.test(name),
    );
    return hit === undefined
      ? null
      : `git config ${kind}-section changes the section "${hit}"`;
  }
  const subcommand = verb === "set" || verb === "unset";
  const keyed = subcommand ? operands.slice(1) : operands;
  const key = keyed[0];
  if (key === undefined) {
    return null;
  }
  const writes = subcommand || write || (!read && keyed.length >= 2);
  if (!writes) {
    return null;
  }
  return isProtectedKey(key) || DYNAMIC_TEXT.test(key)
    ? `git config changes ${key}`
    : null;
}

// EN: Key named by a `-c <name>=<value>` or `--config-env <name>=<variable>` global option before the subcommand.
// RU: Ключ, названный глобальной опцией `-c <name>=<value>` или `--config-env <name>=<variable>` перед подкомандой.
function globalConfigProblem(inv: Invocation, git: GitCall): string | null {
  const global = inv.args.slice(
    0,
    Math.max(0, inv.args.length - git.rest.length - 1),
  );
  for (let position = 0; position < global.length; position += 1) {
    const arg = global[position] ?? "";
    let setting: string | undefined;
    if (arg === "-c" || arg === "--config-env") {
      setting = global[position + 1];
      position += 1;
    } else if (arg.startsWith("--config-env=")) {
      setting = arg.slice("--config-env=".length);
    }
    if (setting !== undefined) {
      const key = setting.split("=")[0] ?? setting;
      if (isProtectedKey(key)) {
        return `git sets ${key} for one command`;
      }
    }
  }
  return null;
}

// EN: Environment assignments of the command that name `core.hooksPath` through the variables git reads configuration from.
// RU: Присваивания окружения команды, называющие `core.hooksPath` через переменные, из которых git читает конфигурацию.
function environmentProblem(inv: Invocation): string | null {
  const hit = inv.command.assignments.find(
    (item) =>
      /^GIT_CONFIG_(?:PARAMETERS|KEY_[0-9]+)=/.test(item) &&
      /core\.hookspath/i.test(item),
  );
  return hit === undefined
    ? null
    : `${hit.split("=")[0] ?? hit} sets core.hooksPath`;
}

// EN: `--no-verify` (also abbreviated to `--no-v`) and, for `commit`, `-n` outside the values of other options.
// RU: `--no-verify` (в том числе сокращение до `--no-v`) и для `commit` опция `-n` вне значений других опций.
function bypassProblem(git: GitCall): string | null {
  if (!BYPASS_SUBS.has(git.sub)) {
    return null;
  }
  const letters = VALUE_LETTERS[git.sub] ?? "";
  for (let position = 0; position < git.rest.length; position += 1) {
    const arg = git.rest[position] ?? "";
    if (arg === "--") {
      break;
    }
    if (arg.startsWith("--")) {
      const equals = arg.indexOf("=");
      const name = equals === -1 ? arg : arg.slice(0, equals);
      if (isLong(name, "--no-verify", 6)) {
        return `git ${git.sub} --no-verify skips the repository hooks`;
      }
      if (equals === -1 && LONG_WITH_VALUE.has(name)) {
        position += 1;
      }
    } else if (arg.startsWith("-") && arg.length > 1) {
      for (let at = 1; at < arg.length; at += 1) {
        const letter = arg.charAt(at);
        if (git.sub === "commit" && letter === "n") {
          return "git commit -n skips the repository hooks";
        }
        if (letters.includes(letter)) {
          position += at === arg.length - 1 ? 1 : 0;
          break;
        }
      }
    }
  }
  return null;
}

function checkHooksConfig(inv: Invocation): Decision | null {
  const git = inv.git;
  if (git === null) {
    return null;
  }
  const reason =
    environmentProblem(inv) ??
    globalConfigProblem(inv, git) ??
    (git.sub === "config" ? configProblem(git.rest) : null) ??
    bypassProblem(git);
  return reason === null ? null : hooksConfigDenial(inv, reason);
}

// ---------------------------------------------------------------------------
// EN: Rule human-only.  RU: Правило human-only.
// ---------------------------------------------------------------------------

// EN: `gh pr create`, global options skipped (`-R <repo>` takes a value).
// RU: `gh pr create`, глобальные опции пропускаются (`-R <repo>` принимает значение).
function isGhPrCreate(args: readonly string[]): boolean {
  const positional: string[] = [];
  for (let position = 0; position < args.length; position += 1) {
    const arg = args[position] ?? "";
    if (arg === "-R" || arg === "--repo") {
      position += 1;
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }
  }
  // EN: Any position: the value of an unknown global option may precede `pr`.
  // RU: Любая позиция: значение неизвестной глобальной опции может стоять перед `pr`.
  return positional.some(
    (word, at) =>
      word === "pr" &&
      (positional[at + 1] === "create" || positional[at + 1] === "new"),
  );
}

function publishes(inv: Invocation): boolean {
  if (inv.tool === "git") {
    return inv.git?.sub === "push";
  }
  if (inv.tool === "gh") {
    return isGhPrCreate(inv.args);
  }
  return (
    operandsOf(inv.args)[0] === "publish" &&
    inv.args.some((arg) => arg === "--confirm" || arg.startsWith("--confirm="))
  );
}

function checkHumanOnly(run: Run, inv: Invocation): Decision | null {
  if (!publishes(inv)) {
    return null;
  }
  const command = shown(inv.command.words);
  return run.caller.agentId !== undefined
    ? denial(
        "human-only",
        `${command} publishes to the remote; a role run does not run it, the developer runs it from the main session`,
      )
    : denial(
        "human-only",
        `${command} publishes to the remote and only the developer runs it; ask the developer to run it: ! ${command}`,
      );
}

/**
 * EN: Decision of the git rules for a Bash command line.
 * RU: Решение правил git для командной строки Bash.
 */
export async function checkGit(
  command: string,
  ctx: GitContext,
): Promise<Decision> {
  const parsed = parseCommandLine(command);
  const invocations = collect(parsed.commands, ctx.cwd);
  if (invocations.length === 0) {
    return ALLOW;
  }
  const run: Run = {
    ctx,
    raw: command,
    caller: ctx.caller,
    config: undefined,
    lexed: undefined,
    branches: new Map(),
    usedDocs: new Set(),
    usedCommands: new Set(),
    commands: parsed.commands,
    matched: new Map(),
    effective: undefined,
  };
  await trackSwitches(run, invocations);
  const rules: ((
    inv: Invocation,
  ) => Decision | null | Promise<Decision | null>)[] = [
    (inv) => checkProtected(run, inv),
    (inv) => checkBranchName(run, inv),
    (inv) => checkForcePush(inv),
    (inv) => checkCommitMessage(run, inv),
    (inv) => checkHooksConfig(inv),
    (inv) => checkHumanOnly(run, inv),
  ];
  for (const rule of rules) {
    for (const inv of invocations) {
      const decision = await rule(inv);
      if (decision !== null) {
        return decision;
      }
    }
  }
  return ALLOW;
}
