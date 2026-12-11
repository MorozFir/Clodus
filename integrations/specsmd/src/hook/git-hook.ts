import { readFile, stat } from "node:fs/promises";
import { exec } from "../shared/exec.js";
import type { GitConfig } from "../git/config/config.js";
import { classifyBranchName } from "../git/rules/branch-names.js";
import {
  validateCommitMessage,
  type CommitCleanup,
} from "../git/rules/commit-message.js";
import { EXPECTED_NAMES, loadConfig } from "./git-rules.js";
import { LOCAL_SETTINGS_PATH } from "./local-settings-rule.js";
import { scanStaged } from "./scans/staged-secrets.js";

// EN: Repository git hooks (FR-17): `commit-msg`, `pre-commit` and `pre-push` rules behind `aidlc-hook git-hook <name>`.
// EN: The rules are the ones of the Bash guard (`validateCommitMessage`, `classifyBranchName`, `protected_branches`).
// RU: Хуки git репозитория (FR-17): правила `commit-msg`, `pre-commit` и `pre-push` за `aidlc-hook git-hook <name>`.
// RU: Правила те же, что у защиты Bash (`validateCommitMessage`, `classifyBranchName`, `protected_branches`).
// EN: `pre-commit` also refuses a commit whose index holds the personal model settings file (rule `local-settings`).
// RU: `pre-commit` также отклоняет коммит, индекс которого содержит файл личных настроек моделей (правило `local-settings`).
// EN: `pre-commit` also refuses a commit whose added staged lines hold a secret (rule `secret`, `scans/`).
// RU: `pre-commit` также отклоняет коммит, добавленные в индекс строки которого содержат секрет (правило `secret`, `scans/`).
// EN: The same scan refuses invisible characters in instruction files (`unicode`) and personal paths in public files
// EN: (`personal-path`).
// RU: Тот же проход отклоняет невидимые символы в файлах инструкций (`unicode`) и личные пути в публичных файлах
// RU: (`personal-path`).

/**
 * EN: Environment of one hook run: working directory, environment, standard input and standard error.
 * RU: Окружение одного запуска хука: рабочий каталог, переменные окружения, стандартный ввод и стандартная ошибка.
 */
export interface GitHookIo {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stdin: () => Promise<string>;
  readonly stderr: (text: string) => void;
}

type RuleId =
  | "protected-branch"
  | "branch-name"
  | "force-push"
  | "commit-message"
  | "local-settings"
  | "secret"
  | "unicode"
  | "personal-path";

const EXIT_ACCEPTED = 0;
const EXIT_REFUSED = 1;
const EXIT_USAGE = 2;
const HOOK_NAMES = ["commit-msg", "pre-commit", "pre-push"] as const;
const USAGE = `usage: aidlc-hook git-hook <${HOOK_NAMES.join("|")}> [hook arguments]`;
const GIT_TIMEOUT_MS = 10_000;
const MAX_MESSAGE_FILE_BYTES = 1024 * 1024;
const HEADS = "refs/heads/";
const OBJECT_ID = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const ZERO_ID = /^(?:0{40}|0{64})$/;
const TEMPLATE_LINE =
  /^(\S+) Please enter the commit message for your changes\./m;
// EN: First line of the editor template git writes for a merge commit.
// RU: Первая строка шаблона редактора, который git пишет для коммита слияния.
const MERGE_TEMPLATE_LINE =
  /^(\S+) Please enter a commit message to explain why this merge is necessary/m;
const DEFAULT_COMMENT = "#";

const line = (rule: RuleId, text: string): string =>
  `git hook [${rule}]: ${text}\n`;

interface Git {
  readonly status: number | null;
  readonly stdout: string;
}

function gitRunner(io: GitHookIo): (args: readonly string[]) => Promise<Git> {
  return async (args) => {
    const result = await exec(["git", ...args], {
      cwd: io.cwd,
      timeoutMs: GIT_TIMEOUT_MS,
      env: { ...io.env, LC_ALL: "C" },
    });
    return { status: result.status, stdout: result.stdout };
  };
}

// EN: Value of a git configuration key, or `undefined` when it is not set.
// RU: Значение ключа конфигурации git либо `undefined`, если он не задан.
async function configValue(
  git: (args: readonly string[]) => Promise<Git>,
  key: string,
): Promise<string | undefined> {
  const result = await git(["config", "--get", key]);
  return result.status === 0 ? result.stdout.replace(/\r?\n$/, "") : undefined;
}

interface Resolved {
  readonly mode: CommitCleanup;
  readonly comment: string;
  readonly scissors: boolean;
}

// EN: Cleanup mode git applies to the message file: `commit.cleanup`, or the editor template line when it is unset.
// RU: Режим очистки, который git применяет к файлу сообщения: `commit.cleanup` либо строка шаблона редактора, если он не задан.
async function resolveCleanup(
  git: (args: readonly string[]) => Promise<Git>,
  text: string,
): Promise<Resolved> {
  const [cleanup, commentString, commentChar] = await Promise.all([
    configValue(git, "commit.cleanup"),
    configValue(git, "core.commentString"),
    configValue(git, "core.commentChar"),
  ]);
  const template = TEMPLATE_LINE.exec(text) ?? MERGE_TEMPLATE_LINE.exec(text);
  const configured = commentString ?? commentChar;
  const comment =
    configured === undefined || configured === ""
      ? DEFAULT_COMMENT
      : configured === "auto"
        ? (template?.[1] ?? DEFAULT_COMMENT)
        : configured;
  switch (cleanup?.toLowerCase()) {
    case "strip":
      return { mode: "strip", comment, scissors: true };
    case "scissors":
      return { mode: "message", comment, scissors: true };
    case "whitespace":
    case "verbatim":
      return { mode: "message", comment, scissors: false };
    default:
      return {
        mode: template === null ? "message" : "strip",
        comment,
        scissors: template !== null,
      };
  }
}

// EN: Text without the scissors line and everything after it.
// RU: Текст без линии ножниц и всего, что после нее.
function withoutScissors(text: string, comment: string): string {
  const lines = text.split(/\r?\n/);
  const cut = lines.indexOf(
    `${comment} ------------------------ >8 ------------------------`,
  );
  return cut === -1 ? text : lines.slice(0, cut).join("\n");
}

async function readMessage(
  path: string,
): Promise<{ text: string } | { problem: string }> {
  try {
    const info = await stat(path);
    if (!info.isFile()) {
      return { problem: `${path} is not a regular file` };
    }
    if (info.size > MAX_MESSAGE_FILE_BYTES) {
      return {
        problem: `${path} is larger than ${String(MAX_MESSAGE_FILE_BYTES)} bytes`,
      };
    }
    return { text: await readFile(path, "utf8") };
  } catch (error) {
    return {
      problem: `${path} cannot be read: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

async function commitMsg(
  args: readonly string[],
  config: GitConfig,
  io: GitHookIo,
  git: (args: readonly string[]) => Promise<Git>,
): Promise<number> {
  const [file] = args;
  if (file === undefined || file === "") {
    io.stderr(`${USAGE}\ncommit-msg needs the message file as its argument\n`);
    return EXIT_USAGE;
  }
  const message = await readMessage(file);
  if ("problem" in message) {
    io.stderr(line("commit-message", message.problem));
    return EXIT_REFUSED;
  }
  const resolved = await resolveCleanup(git, message.text);
  const text =
    resolved.scissors && resolved.mode === "message"
      ? withoutScissors(message.text, resolved.comment)
      : message.text;
  const result = validateCommitMessage(text, config, {
    cleanup: resolved.mode,
    commentChar: resolved.comment,
  });
  for (const problem of result.problems) {
    io.stderr(line("commit-message", problem));
  }
  return result.ok ? EXIT_ACCEPTED : EXIT_REFUSED;
}

// EN: Problem of a branch name for a commit or a push, or `null` when the name is a topic or a work branch name.
// RU: Проблема имени ветки для коммита или push либо `null`, если имя - тема или рабочая ветка.
function branchProblem(
  name: string,
  config: GitConfig,
  action: string,
): { rule: RuleId; text: string } | null {
  const found = classifyBranchName(name, config);
  if (found.kind === "protected" || config.protected_branches.includes(name)) {
    return {
      rule: "protected-branch",
      text: `${action} the protected branch "${name}" is refused; protected branches (${config.protected_branches.join(", ")}) change only through a merge request`,
    };
  }
  if (found.kind === "invalid") {
    return {
      rule: "branch-name",
      text: `${(found.problems ?? [`"${name}": invalid branch name`]).join("; ")}; ${EXPECTED_NAMES}`,
    };
  }
  return null;
}

/**
 * EN: First staged path that names the personal settings file (exact match, or case-folded when `ignoreCase`), or `null`.
 * RU: Первый индексированный путь, который называет файл личных настроек (точное совпадение либо без учета регистра при `ignoreCase`), или `null`.
 */
export function stagedLocalSettings(
  paths: readonly string[],
  ignoreCase: boolean,
): string | null {
  const folded = LOCAL_SETTINGS_PATH.toLowerCase();
  return (
    paths.find((path) =>
      ignoreCase ? path.toLowerCase() === folded : path === LOCAL_SETTINGS_PATH,
    ) ?? null
  );
}

const CONTROL_CHARACTERS = /\p{Cc}/u;

// EN: A staged path for a message line: plain paths as they are, paths with control characters escaped on one line.
// RU: Индексированный путь для строки сообщения: обычные пути как есть, пути с управляющими символами экранируются в одну строку.
function printable(path: string): string {
  return CONTROL_CHARACTERS.test(path) ? JSON.stringify(path) : path;
}

// EN: Staged paths (added, copied, modified, renamed), or `null` when git cannot read the index.
// RU: Индексированные пути (добавлены, скопированы, изменены, переименованы) либо `null`, если git не может прочитать индекс.
async function stagedPaths(
  git: (args: readonly string[]) => Promise<Git>,
): Promise<string[] | null> {
  const result = await git([
    "diff",
    "--cached",
    "--name-only",
    "-z",
    "--diff-filter=d",
  ]);
  return result.status === 0
    ? result.stdout.split("\0").filter((path) => path !== "")
    : null;
}

// EN: Index and branch rules of `pre-commit`.
// RU: Правила индекса и ветки для `pre-commit`.
async function branchRules(
  config: GitConfig,
  io: GitHookIo,
  git: (args: readonly string[]) => Promise<Git>,
): Promise<number> {
  const staged = await stagedPaths(git);
  if (staged === null) {
    // EN: Fail closed: an unreadable index cannot be shown free of the personal file.
    // RU: Fail-closed: нечитаемый индекс нельзя признать свободным от файла личных настроек.
    io.stderr(
      line(
        "local-settings",
        "the staged paths cannot be read (git diff --cached failed), the commit is refused",
      ),
    );
    return EXIT_REFUSED;
  }
  const ignoreCase =
    (
      await git(["config", "--type=bool", "--get", "core.ignorecase"])
    ).stdout.trim() === "true";
  const personal = stagedLocalSettings(staged, ignoreCase);
  if (personal !== null) {
    const shown = printable(personal);
    io.stderr(
      line(
        "local-settings",
        `${shown} is the personal model settings file and stays out of git; unstage it with: git restore --staged ${shown}`,
      ),
    );
    return EXIT_REFUSED;
  }
  const head = await git(["symbolic-ref", "--quiet", "HEAD"]);
  if (head.status === 1) {
    // EN: Detached HEAD (rebase, bisect): `symbolic-ref --quiet` exits 1, there is no branch to check.
    // RU: Отсоединенный HEAD (rebase, bisect): `symbolic-ref --quiet` завершается кодом 1, проверять нечего.
    return EXIT_ACCEPTED;
  }
  if (head.status !== 0) {
    // EN: Any other failure leaves the branch unknown, so the commit is refused.
    // RU: Любой другой сбой оставляет ветку неизвестной, поэтому коммит отклоняется.
    io.stderr(
      line(
        "protected-branch",
        "the current branch cannot be determined (git symbolic-ref failed), the commit is refused",
      ),
    );
    return EXIT_REFUSED;
  }
  const ref = head.stdout.trim();
  const name = ref.startsWith(HEADS) ? ref.slice(HEADS.length) : ref;
  const problem = branchProblem(name, config, "a commit on");
  if (problem === null) {
    return EXIT_ACCEPTED;
  }
  io.stderr(line(problem.rule, problem.text));
  return EXIT_REFUSED;
}

async function preCommit(
  config: GitConfig,
  top: string,
  io: GitHookIo,
  git: (args: readonly string[]) => Promise<Git>,
): Promise<number> {
  const checked = await branchRules(config, io, git);
  if (checked !== EXIT_ACCEPTED) {
    return checked;
  }
  try {
    const refused = await scanStaged(
      { top, env: io.env, git },
      (rule, text) => {
        io.stderr(line(rule, text));
      },
    );
    return refused ? EXIT_REFUSED : EXIT_ACCEPTED;
  } catch (error) {
    // EN: Fail closed: changes that were not scanned cannot be shown free of findings.
    // RU: Fail-closed: непроверенные изменения нельзя признать свободными от находок.
    io.stderr(
      line(
        "secret",
        `the staged changes cannot be scanned, the commit is refused: ${error instanceof Error ? error.message : String(error)}`,
      ),
    );
    return EXIT_REFUSED;
  }
}

// EN: Problem of one ref update line of `pre-push`, or `null`.
// RU: Проблема одной строки обновления ссылки в `pre-push` либо `null`.
async function pushProblem(
  entry: string,
  config: GitConfig,
  git: (args: readonly string[]) => Promise<Git>,
): Promise<{ rule: RuleId; text: string } | null> {
  const fields = entry.trim().split(/\s+/);
  const [, localId = "", remoteRef = "", remoteId = ""] = fields;
  if (fields.length !== 4 || !remoteRef.startsWith("refs/")) {
    return {
      rule: "force-push",
      text: `malformed ref update line "${entry.trim()}"`,
    };
  }
  if (!remoteRef.startsWith(HEADS)) {
    // EN: Tags and other refs are not branches.
    // RU: Теги и прочие ссылки не являются ветками.
    return null;
  }
  const name = remoteRef.slice(HEADS.length);
  const deleting = ZERO_ID.test(localId);
  if (deleting) {
    return config.protected_branches.includes(name)
      ? branchProblem(name, config, "the deletion of")
      : null;
  }
  const named = branchProblem(name, config, "a push to");
  if (named !== null) {
    return named;
  }
  if (!OBJECT_ID.test(localId) || !OBJECT_ID.test(remoteId)) {
    return {
      rule: "force-push",
      text: `the update of "${name}" has a malformed object id`,
    };
  }
  if (ZERO_ID.test(remoteId)) {
    return null;
  }
  const present = await git(["cat-file", "-e", `${remoteId}^{commit}`]);
  if (present.status !== 0) {
    return {
      rule: "force-push",
      text: `the remote "${name}" is at ${remoteId}, which is not present locally; fetch first, then push without rewriting history`,
    };
  }
  const ancestor = await git([
    "merge-base",
    "--is-ancestor",
    remoteId,
    localId,
  ]);
  return ancestor.status === 0
    ? null
    : {
        rule: "force-push",
        text: `the update of "${name}" is not a fast-forward (${remoteId} is not an ancestor of ${localId}); a forced push rewrites the history of the remote branch`,
      };
}

async function prePush(
  config: GitConfig,
  io: GitHookIo,
  git: (args: readonly string[]) => Promise<Git>,
): Promise<number> {
  const entries = (await io.stdin())
    .split(/\r?\n/)
    .filter((item) => item.trim() !== "");
  let refused = false;
  for (const entry of entries) {
    const problem = await pushProblem(entry, config, git);
    if (problem !== null) {
      refused = true;
      io.stderr(line(problem.rule, problem.text));
    }
  }
  return refused ? EXIT_REFUSED : EXIT_ACCEPTED;
}

/**
 * EN: Runs the hook `name` with the hook arguments `args`; returns 0 (accepted), 1 (refused or error) or 2 (usage).
 * RU: Выполняет хук `name` с аргументами `args`; возвращает 0 (принято), 1 (отказ или ошибка) или 2 (использование).
 */
export async function runGitHook(
  name: string,
  args: readonly string[],
  io: GitHookIo,
): Promise<number> {
  if (!(HOOK_NAMES as readonly string[]).includes(name)) {
    io.stderr(`${USAGE}\nunknown hook "${name}"\n`);
    return EXIT_USAGE;
  }
  if (name === "commit-msg" && (args[0] ?? "") === "") {
    io.stderr(`${USAGE}\ncommit-msg needs the message file as its argument\n`);
    return EXIT_USAGE;
  }
  const rule: RuleId =
    name === "commit-msg" ? "commit-message" : "protected-branch";
  try {
    const git = gitRunner(io);
    const top = await git(["rev-parse", "--show-toplevel"]);
    if (top.status !== 0 || top.stdout.trim() === "") {
      io.stderr(line(rule, `${io.cwd} is not inside a git repository`));
      return EXIT_REFUSED;
    }
    const loaded = await loadConfig(top.stdout.trim());
    if ("problem" in loaded) {
      io.stderr(
        line(rule, `memory-bank/git.yaml is invalid: ${loaded.problem}`),
      );
      return EXIT_REFUSED;
    }
    if (name === "commit-msg") {
      return await commitMsg(args, loaded.config, io, git);
    }
    return name === "pre-commit"
      ? await preCommit(loaded.config, top.stdout.trim(), io, git)
      : await prePush(loaded.config, io, git);
  } catch (error) {
    io.stderr(
      line(
        rule,
        `${name} cannot be evaluated: ${error instanceof Error ? error.message : String(error)}`,
      ),
    );
    return EXIT_REFUSED;
  }
}
