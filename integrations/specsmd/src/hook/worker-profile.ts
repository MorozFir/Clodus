// EN: Worker permission profile in the `PreToolUse` hook: lookup of the profile of the calling bolt worker (Orca worker by
// EN: `AIDLC_BOLT` + `AIDLC_COORDINATOR_ROOT`, subagent worker by `agent_type` + the `cd <worktree>` prefix against
// EN: `run-state.json`), rule matching of the generated `Bash(...)`, `Edit(...)`, `Write(...)` forms, the worker marker
// EN: guard and the escalation event of a denied call. A worker is never asked: every decision is allow or deny.
// RU: Профиль разрешений рабочего в хуке `PreToolUse`: поиск профиля вызывающего рабочего болта (рабочий Orca по
// RU: `AIDLC_BOLT` + `AIDLC_COORDINATOR_ROOT`, рабочий-субагент по `agent_type` и префиксу `cd <worktree>` по
// RU: `run-state.json`), сопоставление сгенерированных правил `Bash(...)`, `Edit(...)`, `Write(...)`, защита маркера
// RU: рабочего и событие эскалации для запрещенного вызова. Рабочего никогда не спрашивают: решение - allow или deny.
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, resolve, sep } from "node:path";
import { globMatch } from "../shared/glob.js";
import { checkDecisions, nextDirectory } from "./bash-rules.js";
import { parseCommandLine, type Redirect } from "./shell.js";
import {
  WRITE_TOOLS,
  deny,
  roleOfAgentType,
  type Decision,
  type HookInput,
} from "./types.js";
import { BOLT_WORKER_AGENT_TYPE, WORKER_MARKERS } from "./worker-markers.js";
import { findWorktreeRoot } from "./worktree.js";

export {
  BOLT_WORKER_AGENT_TYPE,
  isWorkerMarked,
  WORKER_MARKERS,
} from "./worker-markers.js";

// EN: The bolt worker a hook call belongs to and where its profile and event log live.
// RU: Рабочий болта, которому принадлежит вызов хука, и где лежат его профиль и журнал событий.
export interface WorkerContext {
  readonly backend: "orca" | "subagent";
  readonly bolt: string;
  readonly intent: string;
  readonly coordinatorRoot: string;
  readonly worktree: string;
  readonly profilePath: string;
  // EN: The subagent prefix the Bash command starts with; `null` for an Orca worker and for write tools.
  // RU: Префикс субагента, с которого начинается команда Bash; `null` для рабочего Orca и для инструментов записи.
  readonly prefix: string | null;
}

export interface WorkerCheckEnv {
  readonly vars: Readonly<Record<string, string | undefined>>;
  readonly now: () => string;
  readonly stderr: (text: string) => void;
  readonly lockTimeoutMs?: number;
}

/**
 * EN: A worker-marked call whose worker cannot be identified (incomplete marker, no running run, missing prefix); the
 * EN: hook denies it with the message.
 * RU: Вызов с маркером рабочего, рабочего которого нельзя определить (неполный маркер, нет запущенного запуска, нет
 * RU: префикса); хук запрещает его с этим сообщением.
 */
export class WorkerContextError extends Error {}

const BOLT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ESCALATE =
  "do not retry or work around it; escalate through the coordinator (aidlc-run ask)";
const DEFAULT_LOCK_TIMEOUT_MS = 3000;
const MAX_ACTION_LENGTH = 400;
const SHELL_SAFE = /^[A-Za-z0-9_@%+=:,./-]+$/;
const DIRECTORY_WORDS = new Set(["cd", "pushd", "popd"]);
const SINK_FILES = new Set(["/dev/null", "/dev/stdout", "/dev/stderr"]);
const WRITE_REDIRECT = /^(?:[0-9]*>>?|[0-9]*>\||&>>?|[0-9]*<>)$/;
const PATH_GLOB = /[*?[{]/;

const nonEmpty = (value: string | undefined): string | null =>
  value === undefined || value === "" ? null : value;

const quoted = (path: string): string =>
  SHELL_SAFE.test(path) ? path : `'${path.replace(/'/g, "'\\''")}'`;

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * EN: Prefix every Bash command of a subagent bolt worker must start with: it marks the processes of the command as a
 * EN: worker and enters the bolt worktree. The single definition used by the brief and by the hook.
 * RU: Префикс, с которого должна начинаться каждая команда Bash рабочего-субагента: он помечает процессы команды как
 * RU: рабочие и входит в рабочее дерево болта. Единое определение для задания и для хука.
 */
export function subagentCommandPrefix(worktree: string): string {
  return `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent; cd ${quoted(worktree)} && `;
}

// ---------------------------------------------------------------------------
// EN: Marker guard (runner-plan PC-3).  RU: Защита маркера (runner-plan PC-3).
// ---------------------------------------------------------------------------

const isMarker = (name: string): boolean =>
  (WORKER_MARKERS as readonly string[]).includes(name);

const markerOfAssignment = (word: string): string | null => {
  const name = word.split("=")[0] ?? "";
  return isMarker(name) ? name : null;
};

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);

const markerReason = (marker: string, how: string): string =>
  `the command ${how} the worker marker ${marker}; a worker keeps ${WORKER_MARKERS.join(", ")} as the runner set them, ${ESCALATE}`;

// EN: Problem of the arguments of `env` from `start`: clearing the environment, unsetting or assigning a marker.
// RU: Проблема аргументов `env` начиная с `start`: очистка окружения, удаление или присваивание маркера.
function envProblem(words: readonly string[], start: number): string | null {
  for (let at = start; at < words.length; at += 1) {
    const word = words[at] ?? "";
    if (word === "-" || word === "-i" || word === "--ignore-environment") {
      return markerReason(
        "AIDLC_ROLE",
        `clears the environment (env ${word}) and with it`,
      );
    }
    if (word === "--unset" || word === "-u") {
      const name = words[at + 1] ?? "";
      if (isMarker(name)) {
        return markerReason(name, `unsets (env ${word})`);
      }
      at += 1;
      continue;
    }
    if (word.startsWith("--unset=")) {
      const name = word.slice("--unset=".length);
      if (isMarker(name)) {
        return markerReason(name, "unsets (env --unset)");
      }
      continue;
    }
    if (/^-[A-Za-z0-9]+$/.test(word)) {
      const letters = word.slice(1);
      if (letters.includes("i")) {
        return markerReason(
          "AIDLC_ROLE",
          `clears the environment (env ${word}) and with it`,
        );
      }
      const unset = letters.indexOf("u");
      if (unset !== -1) {
        const name =
          unset === letters.length - 1
            ? (words[at + 1] ?? "")
            : letters.slice(unset + 1);
        if (isMarker(name)) {
          return markerReason(name, `unsets (env ${word})`);
        }
        if (unset === letters.length - 1) {
          at += 1;
        }
      }
      continue;
    }
    if (word.startsWith("-")) {
      continue;
    }
    const assigned = /^[A-Za-z_][A-Za-z0-9_]*=/.test(word)
      ? markerOfAssignment(word)
      : null;
    if (assigned !== null) {
      return markerReason(assigned, "overrides (env assignment)");
    }
    if (!word.includes("=")) {
      return null;
    }
  }
  return null;
}

const DECLARATION_WORDS = new Set([
  "export",
  "declare",
  "typeset",
  "local",
  "readonly",
]);

/**
 * EN: Reason when a Bash command removes or overrides a worker marker (`unset`, `env -u`/`--unset`, `env -i`/`-`/
 * EN: `--ignore-environment`, an assignment, `export`/`declare` of a marker, `export -n`), else `null`. A command that
 * EN: cannot be parsed and names a marker is refused too. A program that edits its own environment (an interpreter
 * EN: one-liner) is not detected.
 * RU: Причина, если команда Bash удаляет или переопределяет маркер рабочего (`unset`, `env -u`/`--unset`, `env -i`/`-`/
 * RU: `--ignore-environment`, присваивание, `export`/`declare` маркера, `export -n`), иначе `null`. Неразбираемая
 * RU: команда, называющая маркер, тоже запрещается. Программа, меняющая собственное окружение (однострочник
 * RU: интерпретатора), не обнаруживается.
 */
export function markerProblem(command: string): string | null {
  const parsed = parseCommandLine(command);
  if (parsed.unparsable) {
    const named = WORKER_MARKERS.find((name) => command.includes(name));
    return named === undefined
      ? null
      : markerReason(named, "cannot be parsed and names");
  }
  for (const simple of parsed.commands) {
    for (const assignment of simple.assignments) {
      const name = markerOfAssignment(assignment);
      if (name !== null) {
        return markerReason(name, "assigns");
      }
    }
    const [first = "", ...args] = simple.words;
    if (first === "unset") {
      const name = args.find(isMarker);
      if (name !== undefined) {
        return markerReason(name, "unsets");
      }
    }
    if (DECLARATION_WORDS.has(first)) {
      const name = args
        .filter((arg) => !arg.startsWith("-"))
        .map((arg) => arg.split("=")[0] ?? "")
        .find(isMarker);
      if (name !== undefined) {
        return markerReason(name, `changes (${first})`);
      }
    }
    for (const [at, word] of simple.words.entries()) {
      if (baseName(word) === "env") {
        const problem = envProblem(simple.words, at + 1);
        if (problem !== null) {
          return problem;
        }
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// EN: Worker lookup.  RU: Поиск рабочего.
// ---------------------------------------------------------------------------

interface FoundRun {
  readonly root: string;
  readonly intent: string;
  readonly bolt: string;
  readonly backend: string;
  readonly worktree: string | null;
}

// EN: Active runs (no `ended`) of every intent under `root` that pass `keep`.
// RU: Активные запуски (без `ended`) всех намерений внутри `root`, удовлетворяющие `keep`.
async function activeRuns(root: string): Promise<FoundRun[]> {
  const intents = join(root, "memory-bank", "intents");
  let names: string[];
  try {
    names = await readdir(intents);
  } catch {
    return [];
  }
  const { readRunState, runStatePath } = await import("../run/run-state.js");
  const found: FoundRun[] = [];
  for (const intent of names.sort()) {
    if (!BOLT_ID.test(intent) || !existsSync(runStatePath(root, intent))) {
      continue;
    }
    const state = await readRunState(root, intent);
    for (const run of state.runs) {
      if (run.ended === null) {
        found.push({
          root,
          intent,
          bolt: run.bolt,
          backend: run.backend,
          worktree: run.worktree,
        });
      }
    }
  }
  return found;
}

const profilePathOf = (root: string, bolt: string): string =>
  join(root, "memory-bank", "bolts", bolt, "run", "permissions.json");

function targetPath(input: HookInput): string | undefined {
  for (const key of ["file_path", "notebook_path"]) {
    const value = input.toolInput[key];
    if (typeof value === "string" && value !== "") {
      return value;
    }
  }
  return undefined;
}

const inside = (path: string, directory: string): boolean =>
  path === directory || path.startsWith(`${directory}${sep}`);

function contextOf(
  run: FoundRun,
  backend: WorkerContext["backend"],
  prefix: string | null,
  fallbackWorktree: string,
): WorkerContext {
  return {
    backend,
    bolt: run.bolt,
    intent: run.intent,
    coordinatorRoot: run.root,
    worktree: run.worktree ?? fallbackWorktree,
    profilePath: profilePathOf(run.root, run.bolt),
    prefix,
  };
}

/**
 * EN: Worker context of a hook call, or `null` for a call without a bolt binding. An Orca worker is bound by
 * EN: `AIDLC_BOLT` and `AIDLC_COORDINATOR_ROOT` (the active run of the bolt in that root); a subagent bolt worker by its
 * EN: agent type and, for Bash, the prefix of an active subagent run of `run-state.json` under the hook root or
 * EN: `CLAUDE_PROJECT_DIR` (a write is matched to the single active subagent run, or the one whose worktree holds the
 * EN: path). A marked call that cannot be bound raises `WorkerContextError`.
 * RU: Контекст рабочего для вызова хука либо `null` для вызова без привязки к болту. Рабочий Orca привязан через
 * RU: `AIDLC_BOLT` и `AIDLC_COORDINATOR_ROOT` (активный запуск болта в этом корне); рабочий-субагент - через тип агента
 * RU: и, для Bash, префикс активного запуска субагента из `run-state.json` в корне хука или `CLAUDE_PROJECT_DIR` (запись
 * RU: сопоставляется с единственным активным запуском субагента или с тем, чье рабочее дерево содержит путь). Вызов с
 * RU: маркером, который нельзя привязать, вызывает `WorkerContextError`.
 */
export async function findWorkerContext(
  input: HookInput,
  vars: Readonly<Record<string, string | undefined>>,
): Promise<WorkerContext | null> {
  const cwd = input.cwd ?? "";
  const bolt = nonEmpty(vars["AIDLC_BOLT"]);
  const root = nonEmpty(vars["AIDLC_COORDINATOR_ROOT"]);
  if (bolt !== null || root !== null) {
    if (bolt === null || root === null) {
      throw new WorkerContextError(
        `the worker marker is incomplete: AIDLC_BOLT and AIDLC_COORDINATOR_ROOT are both required; ${ESCALATE}`,
      );
    }
    if (!BOLT_ID.test(bolt) || !isAbsolute(root)) {
      throw new WorkerContextError(
        `the worker marker is invalid (AIDLC_BOLT=${JSON.stringify(bolt)}, AIDLC_COORDINATOR_ROOT=${JSON.stringify(root)}); ${ESCALATE}`,
      );
    }
    const run = (await activeRuns(root)).find((item) => item.bolt === bolt);
    if (run === undefined) {
      throw new WorkerContextError(
        `bolt ${bolt} has no active run in the run state of ${root}, so its permission profile does not apply; ${ESCALATE}`,
      );
    }
    return contextOf(
      run,
      "orca",
      null,
      findWorktreeRoot(cwd, vars["CLAUDE_PROJECT_DIR"] ?? "") ?? cwd,
    );
  }
  if (input.agentType !== BOLT_WORKER_AGENT_TYPE) {
    return null;
  }
  const roots = [
    ...new Set(
      [
        findWorktreeRoot(cwd, vars["CLAUDE_PROJECT_DIR"] ?? ""),
        nonEmpty(vars["CLAUDE_PROJECT_DIR"]),
      ].filter((item): item is string => item !== null && isAbsolute(item)),
    ),
  ];
  const runs: FoundRun[] = [];
  for (const candidate of roots) {
    for (const run of await activeRuns(candidate)) {
      if (run.backend === "subagent" && run.worktree !== null) {
        runs.push(run);
      }
    }
  }
  if (runs.length === 0) {
    throw new WorkerContextError(
      `no active subagent bolt run is recorded in run-state.json under ${roots.join(", ") || "the hook root"}, so the call of ${BOLT_WORKER_AGENT_TYPE} cannot be bound to a profile; ${ESCALATE}`,
    );
  }
  if (input.toolName === "Bash") {
    const command = input.toolInput["command"];
    const text = typeof command === "string" ? command : "";
    for (const run of runs) {
      const prefix = subagentCommandPrefix(run.worktree ?? "");
      if (text.startsWith(prefix)) {
        return contextOf(run, "subagent", prefix, cwd);
      }
    }
    const required = runs
      .map((run) => `"${subagentCommandPrefix(run.worktree ?? "")}"`)
      .join(" or ");
    throw new WorkerContextError(
      `every Bash command of a subagent bolt worker starts with the prefix of its run: ${required}`,
    );
  }
  const path = targetPath(input);
  const absolute = path === undefined ? null : resolve(cwd, path);
  const [single] = runs;
  const owner =
    runs.length === 1
      ? single
      : runs.find(
          (run) =>
            absolute !== null &&
            run.worktree !== null &&
            inside(absolute, run.worktree),
        );
  if (owner === undefined) {
    throw new WorkerContextError(
      `the write of ${path ?? "an unknown path"} cannot be attributed to one of ${String(runs.length)} active subagent bolt runs; ${ESCALATE}`,
    );
  }
  return contextOf(owner, "subagent", null, cwd);
}

// ---------------------------------------------------------------------------
// EN: Rule matching.  RU: Сопоставление правил.
// ---------------------------------------------------------------------------

interface Rules {
  readonly allow: readonly string[];
  readonly deny: readonly string[];
}

type Mode = "allow" | "deny";

const RULE = /^([A-Za-z]+)(?:\(([\s\S]*)\))?$/;

function ruleParts(rule: string): { tool: string; content: string | null } {
  const match = RULE.exec(rule);
  return match === null
    ? { tool: "", content: null }
    : { tool: match[1] ?? "", content: match[2] ?? null };
}

/**
 * EN: True when a `Bash(...)` rule matches the text of one simple command: `Bash` and `Bash(*)` match any, `<p>:*` is a
 * EN: prefix (a word prefix for allow, any prefix for deny), `*` elsewhere is a wildcard, any other text is exact (for
 * EN: deny also with more arguments). Deny rules match more widely, so a doubt denies.
 * RU: True, если правило `Bash(...)` совпадает с текстом одной простой команды: `Bash` и `Bash(*)` совпадают с любой,
 * RU: `<p>:*` - префикс (префикс по словам для allow, любой префикс для deny), `*` в других местах - подстановочный
 * RU: знак, любой другой текст - точное совпадение (для deny также с дополнительными аргументами). Правила deny
 * RU: совпадают шире, поэтому сомнение запрещает.
 */
export function bashRuleMatches(
  rule: string,
  text: string,
  mode: Mode,
): boolean {
  const { tool, content } = ruleParts(rule);
  if (tool !== "Bash") {
    return false;
  }
  if (content === null || content === "" || content === "*") {
    return true;
  }
  if (content.endsWith(":*")) {
    const prefix = content.slice(0, -2);
    return mode === "deny"
      ? text.startsWith(prefix)
      : text === prefix || text.startsWith(`${prefix} `);
  }
  if (content.includes("*")) {
    const source = content
      .split("*")
      .map((part) => part.replace(/[\\^$.+?()[\]{}|]/g, "\\$&"))
      .join("[\\s\\S]*");
    return new RegExp(`^${source}${mode === "deny" ? "" : "$"}`).test(text);
  }
  return mode === "deny"
    ? text === content || text.startsWith(`${content} `)
    : text === content;
}

/**
 * EN: True when an `Edit(...)`, `Write(...)`, `MultiEdit(...)` or `NotebookEdit(...)` rule matches the absolute path:
 * EN: `//<path>` and `/<path>` are absolute, `~/` is the home directory, any other pattern is relative to the worktree;
 * EN: a pattern without glob characters also matches everything below it. A pattern that cannot be compiled matches
 * EN: only as a deny rule.
 * RU: True, если правило `Edit(...)`, `Write(...)`, `MultiEdit(...)` или `NotebookEdit(...)` совпадает с абсолютным
 * RU: путем: `//<путь>` и `/<путь>` абсолютны, `~/` - домашний каталог, любой другой шаблон - относительно рабочего
 * RU: дерева; шаблон без символов glob совпадает и со всем, что под ним. Шаблон, который нельзя скомпилировать,
 * RU: совпадает только как правило deny.
 */
export function writeRuleMatches(
  rule: string,
  path: string,
  worktree: string,
  mode: Mode,
): boolean {
  const { tool, content } = ruleParts(rule);
  if (!WRITE_TOOLS.includes(tool)) {
    return false;
  }
  if (content === null || content === "" || content === "**") {
    return true;
  }
  const pattern = content.startsWith("//")
    ? content.slice(1)
    : content.startsWith("~/")
      ? join(homedir(), content.slice(2))
      : content.startsWith("/")
        ? content
        : join(worktree, content);
  try {
    if (globMatch(pattern, path)) {
      return true;
    }
  } catch {
    return mode === "deny";
  }
  if (PATH_GLOB.test(pattern)) {
    return false;
  }
  const directory = pattern.replace(/\/+$/, "");
  return path === directory || path.startsWith(`${directory}/`);
}

// EN: Problem of a write of `path`: a deny rule matches or no allow rule does.
// RU: Проблема записи `path`: совпадает правило deny или не совпадает ни одно правило allow.
function writeProblem(
  path: string,
  rules: Rules,
  worktree: string,
): string | null {
  const denied = rules.deny.find((rule) =>
    writeRuleMatches(rule, path, worktree, "deny"),
  );
  if (denied !== undefined) {
    return `the write of ${path} matches the deny rule ${denied}`;
  }
  return rules.allow.some((rule) =>
    writeRuleMatches(rule, path, worktree, "allow"),
  )
    ? null
    : `the write of ${path} matches no allow rule`;
}

const writesFile = (redirect: Redirect): boolean =>
  WRITE_REDIRECT.test(redirect.op) && !SINK_FILES.has(redirect.target);

// EN: Problem of a Bash command line: every simple command must match an allow rule and no deny rule, and every file a
// EN: redirect writes is checked as a write. A directory change is not a command of the profile.
// RU: Проблема командной строки Bash: каждая простая команда должна совпасть с правилом allow и ни с одним правилом
// RU: deny, а каждый файл, в который пишет перенаправление, проверяется как запись. Смена каталога - не команда профиля.
function bashProblem(
  command: string,
  cwd: string,
  rules: Rules,
  worktree: string,
): string | null {
  const parsed = parseCommandLine(command);
  if (parsed.unparsable) {
    return "the command cannot be parsed, so it cannot be matched against the profile";
  }
  let directory: string | null = cwd;
  for (const simple of parsed.commands) {
    const words = simple.words;
    if (DIRECTORY_WORDS.has(words[0] ?? "")) {
      directory = nextDirectory(directory, words);
      continue;
    }
    const text = [...simple.assignments, ...words].join(" ");
    if (text !== "") {
      const denied = rules.deny.find((rule) =>
        bashRuleMatches(rule, text, "deny"),
      );
      if (denied !== undefined) {
        return `${text} matches the deny rule ${denied}`;
      }
      if (!rules.allow.some((rule) => bashRuleMatches(rule, text, "allow"))) {
        return `${text} matches no allow rule`;
      }
    }
    for (const redirect of simple.redirects.filter(writesFile)) {
      if (/^[0-9]+-?$|^-$/.test(redirect.target)) {
        continue;
      }
      if (/[$`]/.test(redirect.target)) {
        return `the redirect target ${redirect.target} is known only at run time`;
      }
      const base = isAbsolute(redirect.target) ? "/" : directory;
      if (base === null) {
        return `the redirect target ${redirect.target} follows a cd whose target is not known`;
      }
      const problem = writeProblem(
        resolve(base, redirect.target),
        rules,
        worktree,
      );
      if (problem !== null) {
        return problem;
      }
    }
  }
  return null;
}

async function readRules(path: string): Promise<Rules> {
  const data = JSON.parse(await readFile(path, "utf8")) as {
    permissions?: { allow?: unknown; deny?: unknown };
  };
  const list = (value: unknown, key: string): string[] => {
    if (
      !Array.isArray(value) ||
      !value.every((item): item is string => typeof item === "string")
    ) {
      throw new TypeError(`permissions.${key} must be a list of strings`);
    }
    return value;
  };
  return {
    allow: list(data.permissions?.allow, "allow"),
    deny: list(data.permissions?.deny, "deny"),
  };
}

// ---------------------------------------------------------------------------
// EN: Escalation (worker-permission-profile AC-5, runner-plan PC-9).  RU: Эскалация.
// ---------------------------------------------------------------------------

const isoSeconds = (value: string): string => {
  const time = new Date(value);
  const valid = Number.isNaN(time.getTime()) ? new Date() : time;
  return valid.toISOString().replace(/\.\d{3}Z$/, "Z");
};

// EN: Phase of the gate state of the bolt in its worktree, or `null`.
// RU: Фаза состояния ворот болта в его рабочем дереве либо `null`.
async function stageOf(worker: WorkerContext): Promise<string | null> {
  try {
    const state = JSON.parse(
      await readFile(
        join(
          worker.worktree,
          "memory-bank",
          "bolts",
          worker.bolt,
          "verification",
          "state.json",
        ),
        "utf8",
      ),
    ) as { phase?: unknown };
    return typeof state.phase === "string" ? state.phase : null;
  } catch {
    return null;
  }
}

function actionOf(input: HookInput, command: string | null): string {
  const tool = input.toolName ?? "tool";
  const subject = command ?? targetPath(input) ?? "";
  const text = `${tool} ${subject}`.trim();
  return text.length > MAX_ACTION_LENGTH
    ? `${text.slice(0, MAX_ACTION_LENGTH)}...`
    : text;
}

/**
 * EN: Profile decision for a worker call: `null` when the call is inside the profile, else a deny naming the action,
 * EN: the profile and the escalation, with one `escalation` line appended to `events.jsonl` of the intent in the
 * EN: coordinator root under its lock. A Bash line must also pass the worker guard of the human-decision commands. When
 * EN: the line cannot be appended (lock timeout), the call is still denied and the escalation goes to stderr and into
 * EN: the reason.
 * RU: Решение профиля для вызова рабочего: `null`, если вызов внутри профиля, иначе запрет с действием, профилем и
 * RU: эскалацией и одной строкой `escalation` в `events.jsonl` намерения в корне координатора под его блокировкой.
 * RU: Строка Bash также должна пройти защиту рабочих для команд решения человека. Если строку нельзя дописать (тайм-аут
 * RU: блокировки), вызов все равно запрещается, а эскалация идет в stderr и в причину.
 */
export async function checkWorkerProfile(
  input: HookInput,
  worker: WorkerContext,
  env: WorkerCheckEnv,
): Promise<Decision | null> {
  const cwd = input.cwd ?? worker.worktree;
  const raw = input.toolInput["command"];
  const command =
    input.toolName === "Bash" && typeof raw === "string" ? raw : null;
  let problem: string | null;
  try {
    const rules = await readRules(worker.profilePath);
    if (command !== null) {
      const rest =
        worker.prefix === null ? command : command.slice(worker.prefix.length);
      problem = bashProblem(
        rest,
        worker.prefix === null ? cwd : worker.worktree,
        rules,
        worker.worktree,
      );
      if (problem === null) {
        const guard = await checkDecisions(command, {
          root: findWorktreeRoot(cwd, env.vars["CLAUDE_PROJECT_DIR"] ?? ""),
          cwd,
          caller: {
            agentId: input.agentId,
            role: roleOfAgentType(input.agentType),
          },
          vars: { ...env.vars, AIDLC_ROLE: "worker" },
        });
        problem = guard.kind === "deny" ? guard.reason : null;
      }
    } else {
      const path = targetPath(input);
      problem =
        path === undefined
          ? "the write names no file"
          : writeProblem(resolve(cwd, path), rules, worker.worktree);
    }
  } catch (error) {
    problem = `the permission profile cannot be read (${messageOf(error)})`;
  }
  if (problem === null) {
    return null;
  }
  const action = actionOf(input, command);
  const profile = `memory-bank/bolts/${worker.bolt}/run/permissions.json`;
  const events = `memory-bank/intents/${worker.intent}/events.jsonl`;
  const reason = `${action} is outside the permission profile ${profile} of bolt ${worker.bolt}: ${problem}`;
  let recorded = `the escalation is recorded in ${events} of the coordinator`;
  try {
    const { appendEvent } = await import("../autonomy/events.js");
    await appendEvent(
      worker.coordinatorRoot,
      worker.intent,
      {
        kind: "escalation",
        bolt: worker.bolt,
        stage: await stageOf(worker),
        action,
        reason: problem,
        ts: isoSeconds(env.now()),
      },
      { timeoutMs: env.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS },
    );
  } catch (error) {
    recorded = `the escalation could not be recorded in ${events} (${messageOf(error)}): report it to the coordinator with aidlc-run ask`;
    env.stderr(
      `aidlc-hook: escalation of bolt ${worker.bolt} not recorded (${messageOf(error)}): ${reason}\n`,
    );
  }
  return deny(`${reason}. ${ESCALATE}; ${recorded}`);
}

/**
 * EN: Worker checks of a worker-marked Bash or write call, before the other rules: the worker binding, the marker guard
 * EN: and the profile. `profiled` is false when the call has no bolt binding (a role run or a worker role of the
 * EN: coordinator session); the caller then applies `markerProblem` after its own rules.
 * RU: Проверки рабочего для вызова Bash или записи с маркером рабочего, до остальных правил: привязка рабочего, защита
 * RU: маркера и профиль. `profiled` равно false, если у вызова нет привязки к болту (запуск роли или роль рабочего в
 * RU: сессии координатора); тогда вызывающий применяет `markerProblem` после собственных правил.
 */
export async function checkWorkerCall(
  input: HookInput,
  env: WorkerCheckEnv,
): Promise<{ readonly decision: Decision | null; readonly profiled: boolean }> {
  let worker: WorkerContext | null;
  try {
    worker = await findWorkerContext(input, env.vars);
  } catch (error) {
    if (error instanceof WorkerContextError) {
      return { decision: deny(error.message), profiled: true };
    }
    throw error;
  }
  if (worker === null) {
    return { decision: null, profiled: false };
  }
  const command = input.toolInput["command"];
  if (input.toolName === "Bash" && typeof command === "string") {
    const problem = markerProblem(command.slice(worker.prefix?.length ?? 0));
    if (problem !== null) {
      return { decision: deny(problem), profiled: true };
    }
  }
  return {
    decision: await checkWorkerProfile(input, worker, env),
    profiled: true,
  };
}
