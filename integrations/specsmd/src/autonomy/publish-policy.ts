// EN: Single predicate of decision kind `push-mr` shared by the hook rule `human-only` and `aidlc-run decide-allowed`:
// EN: `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm` are delegated to the
// EN: main session of an intent at level `autonomous` whose target branch is allowed; every other push-mr command stays
// EN: with the human.
// RU: Единый предикат вида решения `push-mr`, общий для правила хука `human-only` и `aidlc-run decide-allowed`:
// RU: `aidlc-git publish --intent <id> --confirm` и `aidlc-git pr merge --intent <id> --confirm` делегируются основной
// RU: сессии намерения уровня `autonomous` с допустимой целевой веткой; любая другая команда push-mr остается за человеком.
import { isAbsolute, resolve } from "node:path";
import { GitConfigError, loadGitConfig } from "../git/config/config.js";
import { parseCommandLineOrdered, type SimpleCommand } from "../hook/shell.js";
import { readRequirements } from "./level.js";
import { resolveTrustedLevel } from "./trusted-root.js";

/**
 * EN: Who runs the command: the main session, a process under a worker `AIDLC_ROLE`, or a role run (`agentId`).
 * RU: Кто выполняет команду: основная сессия, процесс под ролью рабочего `AIDLC_ROLE` или запуск роли (`agentId`).
 */
export type PublishCaller = "main" | "worker" | "role";

/**
 * EN: One invocation of a push-mr tool: the tool and its arguments after the launcher words.
 * RU: Один вызов инструмента push-mr: инструмент и его аргументы после слов запуска.
 */
export interface PublishInvocation {
  readonly tool: "aidlc-git" | "git" | "gh" | "glab";
  readonly args: readonly string[];
}

/**
 * EN: Names of the seven push-mr commands.
 * RU: Имена семи команд push-mr.
 */
export type PushMrCommand =
  | "aidlc-git publish --confirm"
  | "aidlc-git pr merge --confirm"
  | "git push"
  | "gh pr create"
  | "gh pr merge"
  | "glab mr create"
  | "glab mr merge"
  | typeof UNREADABLE_PUSH_MR;

// EN: Name of a command that may publish but whose words are known only at run time.
// RU: Имя команды, которая может публиковать, но слова которой известны только при запуске.
export const UNREADABLE_PUSH_MR = "unreadable push-mr command";

/**
 * EN: Input of `decidePublish`: repository root, caller and the invocation; `intent`, when given, is the intent the
 * EN: decision is asked for, and a command naming another intent stays with the human.
 * RU: Вход `decidePublish`: корень репозитория, вызывающий и вызов; `intent`, если задан, - намерение, для которого
 * RU: запрашивается решение, и команда, называющая другое намерение, остается за человеком.
 */
export interface PublishRequest {
  readonly root: string;
  readonly caller: PublishCaller;
  readonly invocation: PublishInvocation;
  readonly intent?: string;
}

/**
 * EN: Outcome: `allowed` for a delegated command, `rule` of the decision table, `reason` naming why.
 * RU: Результат: `allowed` для делегированной команды, `rule` таблицы решений, `reason` с причиной.
 */
export interface PublishDecision {
  readonly allowed: boolean;
  readonly rule: string;
  readonly reason: string;
}

// EN: Rule of a delegated push-mr command and of one that stays with the human.
// RU: Правило делегированной команды push-mr и команды, остающейся за человеком.
export const DELEGATED_PUSH_MR_RULE = "autonomous.push-mr";
export const HUMAN_PUSH_MR_RULE = "always-human.push-mr";

/**
 * EN: Program word of `aidlc-git`: the bare name, a path to it, or its `.js` / `.ts` script.
 * RU: Слово программы `aidlc-git`: голое имя, путь к нему или его скрипт `.js` / `.ts`.
 */
export const AIDLC_GIT_WORD = /^aidlc-git(?:\.js|\.ts)?$/;

const NODE_WORDS = new Set(["node", "nodejs"]);
const DYNAMIC_TEXT = /[$`]/;
const INTENT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// EN: Global options of git(1) that take the next word as their value.
// RU: Глобальные опции git(1), принимающие следующее слово как значение.
const GIT_VALUE_OPTIONS = new Set([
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

// EN: Actions of `gh pr` and `glab mr` that create or merge, with their aliases.
// RU: Действия `gh pr` и `glab mr`, создающие или сливающие, вместе с псевдонимами.
const CREATE_ACTIONS = new Set(["create", "new"]);
const MERGE_ACTION = "merge";

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);

/**
 * EN: The push-mr tool a simple command runs and its arguments: `git`, `gh` and `glab` by name or path, `aidlc-git` by
 * EN: name, path or script, also as the script of `node` / `nodejs`; `null` for any other program.
 * RU: Инструмент push-mr, который запускает простая команда, и его аргументы: `git`, `gh` и `glab` по имени или пути,
 * RU: `aidlc-git` по имени, пути или скрипту, а также как скрипт `node` / `nodejs`; `null` для любой другой программы.
 */
export function invocationOfWords(
  words: readonly string[],
): PublishInvocation | null {
  const first = baseName(words[0] ?? "");
  if (first === "git" || first === "gh" || first === "glab") {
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

// EN: Subcommand of git after its global options.
// RU: Подкоманда git после ее глобальных опций.
function gitSubcommand(args: readonly string[]): string {
  let position = 0;
  while (position < args.length) {
    const arg = args[position] ?? "";
    if (GIT_VALUE_OPTIONS.has(arg)) {
      position += 2;
    } else if (arg.startsWith("-")) {
      position += 1;
    } else {
      return arg;
    }
  }
  return "";
}

// EN: Positional words of `gh` / `glab`; the value of `-R` / `--repo` is skipped.
// RU: Позиционные слова `gh` / `glab`; значение `-R` / `--repo` пропускается.
function hostPositional(args: readonly string[]): string[] {
  const positional: string[] = [];
  for (let position = 0; position < args.length; position += 1) {
    const arg = args[position] ?? "";
    if (arg === "-R" || arg === "--repo") {
      position += 1;
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }
  }
  return positional;
}

// EN: `create` or `merge` action of `<group> <action>` at any position: the value of an unknown option may come first.
// RU: Действие `create` или `merge` пары `<group> <action>` в любой позиции: впереди может стоять значение неизвестной
// RU: опции.
function hostAction(
  args: readonly string[],
  group: string,
): "create" | "merge" | null {
  const positional = hostPositional(args);
  for (const [at, word] of positional.entries()) {
    const next = positional[at + 1] ?? "";
    if (word !== group) {
      continue;
    }
    if (CREATE_ACTIONS.has(next)) {
      return "create";
    }
    if (next === MERGE_ACTION) {
      return "merge";
    }
  }
  return null;
}

// EN: Positional words of `aidlc-git` arguments (words that do not start with `-`).
// RU: Позиционные слова аргументов `aidlc-git` (слова, не начинающиеся с `-`).
const operands = (args: readonly string[]): string[] =>
  args.filter((arg) => !arg.startsWith("-"));

const hasConfirm = (args: readonly string[]): boolean =>
  args.some((arg) => arg === "--confirm" || arg.startsWith("--confirm="));

// EN: A word whose value the shell produces at run time: a variable or command substitution, a glob or a brace expansion.
// RU: Слово, значение которого оболочка создает при запуске: переменная или подстановка команды, шаблон или фигурные
// RU: скобки.
const RUN_TIME_WORD = /[$`*?[]|\{[^}]*(?:,|\.\.)[^}]*\}/;

const isRunTime = (word: string | undefined): boolean =>
  word !== undefined && RUN_TIME_WORD.test(word);

/**
 * EN: True when the command path, the action or a word that may become `--confirm` is known only at run time. For `gh`
 * EN: and `glab` these are the group and the action after `pr` / `mr`; for `aidlc-git` the command path and every word
 * EN: of `publish` and `pr merge`.
 * RU: True, если путь команды, действие или слово, способное стать `--confirm`, известны только при запуске. Для `gh` и
 * RU: `glab` это группа и действие после `pr` / `mr`; для `aidlc-git` - путь команды и каждое слово `publish` и
 * RU: `pr merge`.
 */
function hasRunTimeCommandWord({ tool, args }: PublishInvocation): boolean {
  if (tool === "git") {
    return false;
  }
  if (tool === "gh" || tool === "glab") {
    const group = tool === "gh" ? "pr" : "mr";
    const positional = hostPositional(args);
    return (
      isRunTime(positional[0]) ||
      positional.some(
        (word, at) => word === group && isRunTime(positional[at + 1]),
      )
    );
  }
  const [first, second] = operands(args);
  if (isRunTime(first) || (first === "pr" && isRunTime(second))) {
    return true;
  }
  const publishes =
    first === "publish" || (first === "pr" && second === MERGE_ACTION);
  return publishes && args.some(isRunTime);
}

/**
 * EN: Name of the push-mr command of an invocation, or `null` when the invocation is not a push-mr command. An
 * EN: `aidlc-git publish` or `pr merge` without `--confirm` is a dry run and not a push-mr command. A `gh`, `glab` or
 * EN: `aidlc-git` command whose action is known only at run time is an unreadable push-mr command.
 * RU: Имя команды push-mr вызова либо `null`, если вызов не является командой push-mr. `aidlc-git publish` или
 * RU: `pr merge` без `--confirm` - пробный запуск, а не команда push-mr. Команда `gh`, `glab` или `aidlc-git`,
 * RU: действие которой известно только при запуске, - нечитаемая команда push-mr.
 */
export function classifyPublishInvocation(
  invocation: PublishInvocation,
): PushMrCommand | null {
  return (
    literalPushMr(invocation) ??
    (hasRunTimeCommandWord(invocation) ? UNREADABLE_PUSH_MR : null)
  );
}

// EN: The push-mr command read from the literal words.
// RU: Команда push-mr, прочитанная по буквальным словам.
function literalPushMr(invocation: PublishInvocation): PushMrCommand | null {
  const { tool, args } = invocation;
  if (tool === "git") {
    return gitSubcommand(args) === "push" ? "git push" : null;
  }
  if (tool === "gh" || tool === "glab") {
    const action = hostAction(args, tool === "gh" ? "pr" : "mr");
    if (action === null) {
      return null;
    }
    return tool === "gh" ? `gh pr ${action}` : `glab mr ${action}`;
  }
  if (!hasConfirm(args)) {
    return null;
  }
  const [first, second] = operands(args);
  if (first === "publish") {
    return "aidlc-git publish --confirm";
  }
  if (first === "pr" && second === MERGE_ACTION) {
    return "aidlc-git pr merge --confirm";
  }
  return null;
}

// EN: The intent of a delegable form, or the reason the invocation is not one.
// RU: Намерение делегируемой формы либо причина, по которой вызов ею не является.
type IntentForm =
  | { readonly ok: true; readonly intent: string }
  | { readonly ok: false; readonly reason: string };

const DELEGABLE_FORMS =
  "aidlc-git publish --intent <id> --confirm and aidlc-git pr merge --intent <id> --confirm";

/**
 * EN: Reads the delegable forms exactly: `publish` or `pr merge` as the command path, then one `--intent <id>` (or
 * EN: `--intent=<id>`) with a static intent id and one `--confirm`, and no other word.
 * RU: Читает делегируемые формы строго: путь команды `publish` или `pr merge`, затем один `--intent <id>` (или
 * RU: `--intent=<id>`) со статическим идентификатором намерения и один `--confirm`, и никаких других слов.
 */
function intentForm(name: PushMrCommand, args: readonly string[]): IntentForm {
  const isPublish = name === "aidlc-git publish --confirm";
  const path = isPublish ? ["publish"] : ["pr", MERGE_ACTION];
  const pathLength = path.length;
  const shown = name.replace(" --confirm", "");
  if (path.some((word, at) => args[at] !== word)) {
    return {
      ok: false,
      reason: `${shown} is not given as the command path; only ${DELEGABLE_FORMS} are delegated`,
    };
  }
  if (
    args.some(
      (arg) =>
        arg === "--release" ||
        arg === "--hotfix" ||
        arg.startsWith("--release=") ||
        arg.startsWith("--hotfix="),
    )
  ) {
    return {
      ok: false,
      reason:
        "aidlc-git publish --release and --hotfix stay with the developer at every autonomy level",
    };
  }
  const intents: string[] = [];
  let confirms = 0;
  const rest = args.slice(pathLength);
  for (let position = 0; position < rest.length; position += 1) {
    const arg = rest[position] ?? "";
    if (arg === "--confirm") {
      confirms += 1;
    } else if (arg === "--intent") {
      intents.push(rest[position + 1] ?? "");
      position += 1;
    } else if (arg.startsWith("--intent=")) {
      intents.push(arg.slice("--intent=".length));
    } else {
      return {
        ok: false,
        reason: `the word ${JSON.stringify(arg)} is not part of ${DELEGABLE_FORMS}, which alone are delegated`,
      };
    }
  }
  const [intent] = intents;
  if (intent === undefined) {
    return {
      ok: false,
      reason: `${shown} without --intent <id> is not delegated; only ${DELEGABLE_FORMS} are`,
    };
  }
  if (intents.length > 1) {
    return {
      ok: false,
      reason: `--intent is given ${String(intents.length)} times; one static intent id is required`,
    };
  }
  if (confirms !== 1) {
    return {
      ok: false,
      reason: "--confirm is given more than once",
    };
  }
  if (DYNAMIC_TEXT.test(intent)) {
    return {
      ok: false,
      reason: `the --intent value ${JSON.stringify(intent)} is not a static literal and is known only when the shell runs`,
    };
  }
  if (!INTENT_ID.test(intent)) {
    return {
      ok: false,
      reason: `the --intent value ${JSON.stringify(intent)} is not an intent id`,
    };
  }
  return { ok: true, intent };
}

/**
 * EN: A `cd` target whose value is known before the shell runs: no expansion, no `~`, no `-`, no glob.
 * RU: Цель `cd`, значение которой известно до запуска оболочки: без подстановок, без `~`, без `-`, без шаблонов.
 */
export const isStaticPath = (target: string): boolean =>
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

/**
 * EN: Working directory each simple command of a line runs in, in the order of `parseCommandLineOrdered`, starting at
 * EN: `start`; `null` where it is unknown. A `cd`, `pushd` or `popd` changes the directory of the commands after it,
 * EN: except inside a subshell, a pipeline element or a background list, whose scope restores the directory on exit.
 * RU: Рабочий каталог, в котором выполняется каждая простая команда строки, в порядке `parseCommandLineOrdered`,
 * RU: начиная с `start`; `null`, если он неизвестен. `cd`, `pushd` или `popd` меняет каталог последующих команд, кроме
 * RU: случаев внутри подоболочки, элемента конвейера или фонового списка, область которых восстанавливает каталог при
 * RU: выходе.
 */
export function workingDirectories(
  commands: readonly SimpleCommand[],
  start: string,
): (string | null)[] {
  const dirs: (string | null)[] = [];
  let cwd: string | null = start;
  const scopes: { id: number; saved: string | null }[] = [];
  for (const command of commands) {
    const wanted = command.frames ?? [];
    for (;;) {
      const top = scopes[scopes.length - 1];
      if (top === undefined || wanted.includes(top.id)) {
        break;
      }
      cwd = top.saved;
      scopes.pop();
    }
    for (const id of wanted) {
      if (!scopes.some((scope) => scope.id === id)) {
        scopes.push({ id, saved: cwd });
      }
    }
    dirs.push(cwd);
    const first = command.words[0];
    if (first === "cd" || first === "pushd" || first === "popd") {
      cwd = nextDirectory(cwd, command.words);
    }
  }
  return dirs;
}

/**
 * EN: How a push-mr command stands on its command line: the number of push-mr commands of the line, the directory the
 * EN: command runs in (`null` when unknown), the directory the line starts in, and the assignments in front of it.
 * RU: Как команда push-mr стоит в своей командной строке: число команд push-mr в строке, каталог, в котором выполняется
 * RU: команда (`null`, если неизвестен), каталог, с которого начинается строка, и присваивания перед ней.
 */
export interface PublishLine {
  readonly count: number;
  readonly cwd: string | null;
  readonly start: string;
  readonly assignments: readonly string[];
}

/**
 * EN: Reason a delegated command cannot be allowed on its line, or `null`: one push-mr command per line, run in the
 * EN: directory the line starts in, without variable assignments in front of it. The hook rule `human-only` and
 * EN: `aidlc-run decide-allowed` both apply it after `decidePublish` allows the command.
 * RU: Причина, по которой делегированную команду нельзя разрешить в ее строке, либо `null`: одна команда push-mr на
 * RU: строку, запуск в каталоге, с которого начинается строка, без присваиваний переменных перед ней. Правило хука
 * RU: `human-only` и `aidlc-run decide-allowed` применяют ее после того, как `decidePublish` разрешил команду.
 */
export function publishLineProblem(line: PublishLine): string | null {
  if (line.count > 1) {
    return `the line holds ${String(line.count)} push and merge commands; a delegated command runs alone on its line`;
  }
  if (line.cwd !== line.start) {
    return "the command runs after a change of the working directory, so the autonomy level read for this work tree does not apply to it";
  }
  if (line.assignments.length > 0) {
    return "variable assignments in front of the command change its environment, so it is not the delegated form";
  }
  return null;
}

/**
 * EN: `publishLineProblem` of the push-mr command of a command line given as text and run from `start`; the line is
 * EN: parsed in execution order and push-mr commands are named by `classifyPublishInvocation`. A line without a
 * EN: push-mr command has no problem.
 * RU: `publishLineProblem` команды push-mr командной строки, заданной текстом и запускаемой из `start`; строка
 * RU: разбирается в порядке выполнения, команды push-mr называются функцией `classifyPublishInvocation`. Строка без
 * RU: команды push-mr проблемы не имеет.
 */
export function publishLineProblemOf(
  text: string,
  start: string,
): string | null {
  const { commands } = parseCommandLineOrdered(text);
  const dirs = workingDirectories(commands, start);
  const found: { command: SimpleCommand; cwd: string | null }[] = [];
  for (const [index, command] of commands.entries()) {
    const invocation = invocationOfWords(command.words);
    if (invocation !== null && classifyPublishInvocation(invocation) !== null) {
      found.push({ command, cwd: dirs[index] ?? null });
    }
  }
  const [first] = found;
  if (first === undefined) {
    return null;
  }
  return publishLineProblem({
    count: found.length,
    cwd: first.cwd,
    start,
    assignments: first.command.assignments,
  });
}

const human = (reason: string): PublishDecision => ({
  allowed: false,
  rule: HUMAN_PUSH_MR_RULE,
  reason,
});

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

// EN: Target branch of the intent from `git.target_branch` of its `requirements.md` under `root`, or the reason it
// EN: cannot be read.
// RU: Целевая ветка намерения из `git.target_branch` его `requirements.md` внутри `root` либо причина, по которой ее
// RU: нельзя прочитать.
async function intentTarget(
  root: string,
  intent: string,
): Promise<{ target: string } | { problem: string }> {
  let requirements: Awaited<ReturnType<typeof readRequirements>>;
  try {
    requirements = await readRequirements(root, intent);
  } catch (error) {
    return { problem: messageOf(error) };
  }
  const git = requirements.document?.get("git");
  if (git === undefined || git === null) {
    return { problem: `${requirements.file} has no git: block` };
  }
  if (typeof git !== "object" || Array.isArray(git)) {
    return { problem: `${requirements.file}: key git: must be a mapping` };
  }
  const target = (git as Record<string, unknown>)["target_branch"];
  if (typeof target !== "string" || target.trim() === "") {
    return {
      problem: `${requirements.file}: key git.target_branch: must be a branch name`,
    };
  }
  return { target };
}

/**
 * EN: Decision on a push-mr invocation; fails closed on an unreadable level, target or `memory-bank/git.yaml`. Only the
 * EN: two delegable forms from the main session of an intent at level `autonomous` are allowed, and only when the
 * EN: target branch of the intent is not a protected branch other than `target_branch` of `memory-bank/git.yaml`. The
 * EN: level is the trusted level of the work tree (`resolveTrustedLevel`); the target and the configuration are read in
 * EN: the coordinator work tree it names.
 * RU: Решение по вызову push-mr; при нечитаемом уровне, цели или `memory-bank/git.yaml` - отказ. Разрешены только две
 * RU: делегируемые формы из основной сессии намерения уровня `autonomous` и только если целевая ветка намерения не
 * RU: является защищенной веткой, отличной от `target_branch` из `memory-bank/git.yaml`. Уровень - доверенный уровень
 * RU: рабочего дерева (`resolveTrustedLevel`); цель и конфигурация читаются в названном им рабочем дереве координатора.
 */
export async function decidePublish(
  request: PublishRequest,
): Promise<PublishDecision> {
  const { root, caller, invocation } = request;
  const name = classifyPublishInvocation(invocation);
  if (name === null) {
    return human(
      `${invocation.tool} ${invocation.args.join(" ")} is not a push-mr command`,
    );
  }
  if (name === UNREADABLE_PUSH_MR) {
    return human(
      "a word of the command is known only when the shell runs, so it cannot be read as other than a push or merge",
    );
  }
  if (
    name !== "aidlc-git publish --confirm" &&
    name !== "aidlc-git pr merge --confirm"
  ) {
    return human(`${name} stays with the developer at every autonomy level`);
  }
  if (caller !== "main") {
    return human(
      `${name} is not run by ${caller === "worker" ? "a process under a worker role" : "a role run"}; only the main session of the intent may be delegated it`,
    );
  }
  const form = intentForm(name, invocation.args);
  if (!form.ok) {
    return human(form.reason);
  }
  const { intent } = form;
  if (request.intent !== undefined && request.intent !== intent) {
    return human(
      `the command names intent ${intent}, while the decision is asked for intent ${request.intent}`,
    );
  }
  let trusted: Awaited<ReturnType<typeof resolveTrustedLevel>>;
  try {
    trusted = await resolveTrustedLevel(root, intent);
  } catch (error) {
    return human(
      `the autonomy level of intent ${intent} cannot be read: ${messageOf(error)}`,
    );
  }
  if (trusted.status === "fail-closed") {
    return human(
      `the autonomy level of intent ${intent} cannot be read: ${trusted.reason}`,
    );
  }
  if (trusted.level !== "autonomous") {
    return human(
      `intent ${intent} is at level ${trusted.level}; level autonomous of the intent lets its main session run ${DELEGABLE_FORMS}`,
    );
  }
  const base = trusted.coordinatorRoot;
  if (base === null) {
    return human(
      `the topic worktree of intent ${intent} is not known, so its target branch cannot be read from a trusted work tree`,
    );
  }
  const target = await intentTarget(base, intent);
  if ("problem" in target) {
    return human(
      `the target branch of intent ${intent} cannot be read: ${target.problem}`,
    );
  }
  let protectedBranches: readonly string[];
  let configured: string;
  try {
    const config = await loadGitConfig(base);
    protectedBranches = config.protected_branches;
    configured = config.target_branch;
  } catch (error) {
    const problem =
      error instanceof GitConfigError
        ? error.problems.join("; ")
        : messageOf(error);
    return human(`memory-bank/git.yaml cannot be read: ${problem}`);
  }
  if (
    protectedBranches.includes(target.target) &&
    target.target !== configured
  ) {
    return human(
      `the target branch ${target.target} of intent ${intent} is protected and differs from target_branch ${configured} of memory-bank/git.yaml; delivery to ${target.target} stays with the developer`,
    );
  }
  return {
    allowed: true,
    rule: DELEGATED_PUSH_MR_RULE,
    reason: `intent ${intent} is at level autonomous and its target branch ${target.target} is allowed`,
  };
}
