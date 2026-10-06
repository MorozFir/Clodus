// EN: Bash rules of design 6.3: completion gate, human-only commands inside role runs, write-like commands against guarded
// EN: paths and the read-only allowlist. Best effort: interpreter one-liners and indirect writes are not detected, the
// EN: test lock hash of `aidlc-gate green` and `complete-check` is the backstop.
// RU: Правила Bash из дизайна 6.3: ворота завершения, команды только для человека внутри запусков ролей, команды записи против
// RU: охраняемых путей и список разрешенных команд для ролей только для чтения. По возможности: однострочники
// RU: интерпретаторов и косвенная запись не обнаруживаются, страховка - хеш блокировки тестов в `aidlc-gate green`
// RU: и `complete-check`.
import { readdirSync } from "node:fs";
import { isAbsolute } from "node:path";
import { globMatch } from "../shared/glob.js";
import type { GuardView } from "./active.js";
import { checkRemovalPath, checkWritePath, type Caller } from "./path-rules.js";
import { parseCommandLine, type SimpleCommand } from "./shell.js";
import { ALLOW, deny, type Decision } from "./types.js";
import { relativeToRoot } from "./worktree.js";

export interface BashContext {
  readonly root: string;
  readonly cwd: string;
  readonly views: readonly GuardView[];
  readonly caller: Caller;
  readonly warn: (message: string) => void;
}

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);
const GATE_WORD = /^aidlc-gate(?:\.js|\.ts)?$/;
const NODE_WORDS = new Set(["node", "nodejs"]);
const SINK_FILES = new Set(["/dev/null", "/dev/stdout", "/dev/stderr"]);
const MAX_EXPANSION = 2000;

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
  for (const name of ["checkpoint", "resume", "abort"]) {
    if (args.includes(name)) {
      return name;
    }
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

const WRITE_OPS = /^(?:[0-9]*>>?|[0-9]*>\||&>>?)$/;

function redirectTargets(command: SimpleCommand): Target[] {
  return command.redirects
    .filter(
      (redirect) =>
        WRITE_OPS.test(redirect.op) && !SINK_FILES.has(redirect.target),
    )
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

function checkWrites(
  command: SimpleCommand,
  cwd: string,
  ctx: BashContext,
): Decision {
  const writes = writesOf(command);
  if (writes.treeWide !== null && ctx.views.length > 0) {
    const bolts = ctx.views.map((view) => view.bolt).join(", ");
    return deny(
      `bolt ${bolts}: ${writes.treeWide} can rewrite locked test files and files managed by aidlc-gate; it is not allowed while a verified bolt is active`,
    );
  }
  for (const target of writes.targets) {
    for (const absolute of candidates(cwd, target.path)) {
      const rel = relativeToRoot(ctx.root, cwd, absolute);
      if (rel === null) {
        continue;
      }
      for (const view of ctx.views) {
        const decision = target.directory
          ? checkRemovalPath(view, rel, ctx.caller)
          : checkWritePath(view, rel, ctx.caller);
        if (decision.kind === "deny") {
          return decision;
        }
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

function matchesProfile(
  words: readonly string[],
  views: readonly GuardView[],
): boolean {
  for (const view of views) {
    const commands = view.state?.config.profile_config.commands;
    if (commands === undefined) {
      continue;
    }
    for (const command of [commands.test, commands.test_selected]) {
      if (command === null) {
        continue;
      }
      const placeholder = command.findIndex((token) => token.includes("{"));
      const prefix =
        placeholder === -1 ? command : command.slice(0, placeholder);
      if (
        prefix.length > 0 &&
        prefix.every((token, position) => words[position] === token)
      ) {
        return true;
      }
    }
  }
  return false;
}

function readOnlyProblem(
  command: SimpleCommand,
  views: readonly GuardView[],
): string | null {
  if (command.assignments.length > 0) {
    return "environment assignments before a command are not allowed";
  }
  for (const redirect of command.redirects) {
    if (WRITE_OPS.test(redirect.op) && !SINK_FILES.has(redirect.target)) {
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
  if (matchesProfile(command.words, views)) {
    return null;
  }
  return `"${name}" is not on the read-only allowlist`;
}

/**
 * EN: Decision for a Bash command line under the rules of design 6.3, over all active bolts.
 * RU: Решение для командной строки Bash по правилам дизайна 6.3 для всех активных болтов.
 */
export async function checkBash(
  command: string,
  ctx: BashContext,
): Promise<Decision> {
  if (ctx.views.length === 0) {
    return ALLOW;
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
  // EN: Pass 2: write-like commands and the read-only allowlist, with the working directory tracked through `cd`.
  // RU: Проход 2: команды записи и список разрешенных команд, рабочий каталог отслеживается через `cd`.
  let cwd = ctx.cwd;
  for (const simple of parsed.commands) {
    const words = simple.words;
    if (words[0] === "cd" || words[0] === "pushd") {
      const target = words[1];
      if (target !== undefined && !/^(?:-|~|\$)/.test(target)) {
        cwd = isAbsolute(target) ? target : `${cwd}/${target}`;
      }
      continue;
    }
    const written = checkWrites(simple, cwd, ctx);
    if (written.kind === "deny") {
      return written;
    }
    if (role !== null) {
      const problem = readOnlyProblem(simple, ctx.views);
      if (problem !== null) {
        return deny(
          `the ${role} role may run only allowlisted read-only commands (git diff|log|show|blame|grep|rev-parse, rg, grep, ls, cat, head, tail, wc, test commands of the profile, aidlc-gate status): ${problem}`,
        );
      }
    }
  }
  return ALLOW;
}
