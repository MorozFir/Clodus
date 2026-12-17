// EN: Worker permission profile in the `PreToolUse` hook: lookup of the profile of the calling bolt worker (Orca worker by
// EN: `AIDLC_BOLT` + `AIDLC_COORDINATOR_ROOT`, subagent worker by `agent_type` + the `cd <worktree>` prefix against
// EN: `run-state.json`), rule matching of the generated `Bash(...)`, `Edit(...)`, `Write(...)` forms, the worker marker
// EN: guard and the escalation event of a denied call. A worker is never asked: every decision is allow or deny.
// RU: Профиль разрешений рабочего в хуке `PreToolUse`: поиск профиля вызывающего рабочего болта (рабочий Orca по
// RU: `AIDLC_BOLT` + `AIDLC_COORDINATOR_ROOT`, рабочий-субагент по `agent_type` и префиксу `cd <worktree>` по
// RU: `run-state.json`), сопоставление сгенерированных правил `Bash(...)`, `Edit(...)`, `Write(...)`, защита маркера
// RU: рабочего и событие эскалации для запрещенного вызова. Рабочего никогда не спрашивают: решение - allow или deny.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve, sep } from "node:path";
import { globMatch } from "../shared/glob.js";
import { checkDecisions, nextDirectory } from "./bash-rules.js";
import { roleOfAgentTypeAt } from "./active.js";
import { parseCommandLine, type Redirect } from "./shell.js";
import { WRITE_TOOLS, deny, type Decision, type HookInput } from "./types.js";
import { BOLT_WORKER_AGENT_TYPE, WORKER_MARKERS } from "./worker-markers.js";
import { checkConfigWrite } from "./worker-config-guard.js";
import { readFormProblem } from "./worker-read-forms.js";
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
 * EN: worker of its bolt (`AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`) and enters the bolt worktree. The single definition
 * EN: used by the brief and by the hook. Without `bolt` it is the earlier prefix without `AIDLC_BOLT`, which the hook
 * EN: still accepts from workers started before `AIDLC_BOLT` was added.
 * RU: Префикс, с которого должна начинаться каждая команда Bash рабочего-субагента: он помечает процессы команды как
 * RU: рабочие для его болта (`AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`) и входит в рабочее дерево болта. Единое
 * RU: определение для задания и для хука. Без `bolt` это прежний префикс без `AIDLC_BOLT`, который хук по-прежнему
 * RU: принимает от рабочих, запущенных до появления `AIDLC_BOLT`.
 */
export function subagentCommandPrefix(worktree: string, bolt?: string): string {
  const boltMarker = bolt === undefined ? "" : ` AIDLC_BOLT=${quoted(bolt)}`;
  return `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent${boltMarker}; cd ${quoted(worktree)} && `;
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
  `the command ${how} the worker marker ${marker}; a worker keeps ${WORKER_MARKERS.join(", ")} as the runner set them`;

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

/**
 * EN: Deny of a marker removal or override by a worker without a bolt binding (no profile, no escalation line), else
 * EN: `null`.
 * RU: Запрет удаления или переопределения маркера рабочим без привязки к болту (без профиля и строки эскалации),
 * RU: иначе `null`.
 */
export function markerDenial(command: string): Decision | null {
  const problem = markerProblem(command);
  return problem === null ? null : deny(`${problem}; ${ESCALATE}`);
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

// EN: Main work tree of the repository of a linked work tree `root` (its `.git` file names the common directory), else
// EN: `null`.
// RU: Главное рабочее дерево репозитория связанного рабочего дерева `root` (его файл `.git` называет общий каталог),
// RU: иначе `null`.
function mainWorktreeOf(root: string): string | null {
  try {
    const dotGit = join(root, ".git");
    if (!statSync(dotGit).isFile()) {
      return null;
    }
    const gitdir = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, "utf8"))?.[1];
    if (gitdir === undefined) {
      return null;
    }
    const admin = resolve(root, gitdir.trim());
    const common = resolve(
      admin,
      readFileSync(join(admin, "commondir"), "utf8").trim(),
    );
    return basename(common) === ".git" ? dirname(common) : null;
  } catch {
    return null;
  }
}

// EN: The path and, when it exists, its real path. RU: Путь и, если он существует, его реальный путь.
function pathForms(path: string): string[] {
  const lexical = resolve(path);
  try {
    const real = realpathSync(lexical);
    return real === lexical ? [lexical] : [lexical, real];
  } catch {
    return [lexical];
  }
}

// EN: Where a call acts: its working directory, for Bash every static `cd` / `pushd` and `git -C` target, for a write
// EN: tool the target path.
// RU: Где действует вызов: его рабочий каталог, для Bash каждая статическая цель `cd` / `pushd` и `git -C`, для
// RU: инструмента записи - целевой путь.
function effectiveLocations(input: HookInput, cwd: string): string[] {
  const found = [cwd];
  const command = input.toolInput["command"];
  if (input.toolName === "Bash" && typeof command === "string") {
    let directory: string | null = cwd;
    for (const simple of parseCommandLine(command).commands) {
      const words = simple.words;
      if (DIRECTORY_WORDS.has(words[0] ?? "")) {
        directory = nextDirectory(directory, words);
        if (directory !== null) {
          found.push(directory);
        }
        continue;
      }
      if (baseName(words[0] ?? "") === "git") {
        words.forEach((word, at) => {
          const value = words[at + 1];
          if (word === "-C" && value !== undefined) {
            found.push(resolve(directory ?? cwd, value));
          }
        });
      }
    }
  } else {
    const path = targetPath(input);
    if (path !== undefined) {
      found.push(resolve(cwd, path));
    }
  }
  return found.flatMap(pathForms);
}

/**
 * EN: Worker context of a hook call, or `null` for a call without a bolt binding. An Orca worker is bound by
 * EN: `AIDLC_BOLT` and `AIDLC_COORDINATOR_ROOT` (the active run of the bolt in that root); a subagent bolt worker by its
 * EN: agent type and, for Bash, the prefix of an active subagent run of `run-state.json` under the hook root or
 * EN: `CLAUDE_PROJECT_DIR` (a write is matched to the single active subagent run, or the one whose worktree holds the
 * EN: path). Any other subagent call is bound to the active subagent run whose worktree holds its working directory,
 * EN: a `cd` / `git -C` target or the written path (roots: the hook root, the main work tree of its repository and
 * EN: `CLAUDE_PROJECT_DIR`). A bolt worker call that cannot be bound raises `WorkerContextError`.
 * RU: Контекст рабочего для вызова хука либо `null` для вызова без привязки к болту. Рабочий Orca привязан через
 * RU: `AIDLC_BOLT` и `AIDLC_COORDINATOR_ROOT` (активный запуск болта в этом корне); рабочий-субагент - через тип агента
 * RU: и, для Bash, префикс активного запуска субагента из `run-state.json` в корне хука или `CLAUDE_PROJECT_DIR` (запись
 * RU: сопоставляется с единственным активным запуском субагента или с тем, чье рабочее дерево содержит путь). Любой
 * RU: другой вызов субагента привязывается к активному запуску субагента, рабочее дерево которого содержит его рабочий
 * RU: каталог, цель `cd` / `git -C` или записываемый путь (корни: корень хука, главное рабочее дерево его репозитория и
 * RU: `CLAUDE_PROJECT_DIR`). Вызов рабочего болта, который нельзя привязать, вызывает `WorkerContextError`.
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
  const boltWorker = input.agentType === BOLT_WORKER_AGENT_TYPE;
  if (!boltWorker && input.agentId === undefined) {
    return null;
  }
  const hookRoot = findWorktreeRoot(cwd, vars["CLAUDE_PROJECT_DIR"] ?? "");
  const roots = [
    ...new Set(
      [
        hookRoot,
        hookRoot === null ? null : mainWorktreeOf(hookRoot),
        nonEmpty(vars["CLAUDE_PROJECT_DIR"]),
      ].filter((item): item is string => item !== null && isAbsolute(item)),
    ),
  ];
  const runs: FoundRun[] = [];
  for (const candidate of roots) {
    for (const run of await activeRuns(candidate)) {
      if (
        run.backend === "subagent" &&
        run.worktree !== null &&
        !runs.some(
          (item) => item.bolt === run.bolt && item.intent === run.intent,
        )
      ) {
        runs.push(run);
      }
    }
  }
  if (!boltWorker) {
    // EN: Any other subagent (a role or a nested subagent of a subagent bolt worker) is held to the profile of the run
    // EN: whose worktree its working directory, a `cd` / `git -C` target or the written path resolves into.
    // RU: Любой другой субагент (роль или вложенный субагент рабочего-субагента) подчиняется профилю запуска, в
    // RU: рабочее дерево которого попадает его рабочий каталог, цель `cd` / `git -C` или записываемый путь.
    const locations = effectiveLocations(input, cwd);
    const owner = runs.find((run) =>
      pathForms(run.worktree ?? "").some((worktree) =>
        locations.some((location) => inside(location, worktree)),
      ),
    );
    return owner === undefined ? null : contextOf(owner, "subagent", null, cwd);
  }
  if (runs.length === 0) {
    throw new WorkerContextError(
      `no active subagent bolt run is recorded in run-state.json under ${roots.join(", ") || "the hook root"}, so the call of ${BOLT_WORKER_AGENT_TYPE} cannot be bound to a profile; ${ESCALATE}`,
    );
  }
  if (input.toolName === "Bash") {
    const command = input.toolInput["command"];
    const text = typeof command === "string" ? command : "";
    // EN: The prefix with `AIDLC_BOLT` of the run first, then the earlier prefix without it.
    // RU: Сначала префикс запуска с `AIDLC_BOLT`, затем прежний префикс без него.
    for (const run of runs) {
      const accepted = [
        subagentCommandPrefix(run.worktree ?? "", run.bolt),
        subagentCommandPrefix(run.worktree ?? ""),
      ];
      const prefix = accepted.find((candidate) => text.startsWith(candidate));
      if (prefix !== undefined) {
        return contextOf(run, "subagent", prefix, cwd);
      }
    }
    const required = runs
      .map(
        (run) =>
          `"${subagentCommandPrefix(run.worktree ?? "", run.bolt)}" (earlier form "${subagentCommandPrefix(run.worktree ?? "")}")`,
      )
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

// EN: Global options of git that take a separate value. RU: Глобальные опции git с отдельным значением.
const GIT_VALUE_OPTIONS = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--super-prefix",
  "--config-env",
]);

// EN: Shortest abbreviation of `--output` read as that option (fail closed: `--outp`, `--outpu`, `--output`).
// RU: Кратчайшее сокращение `--output`, читаемое как эта опция (с запретом при сомнении: `--outp`, `--outpu`, `--output`).
const MIN_OUTPUT_ABBREVIATION = "--out".length;

/**
 * EN: Problem of a git command whose `--output[=]<file>` (or an abbreviation such as `--outp=`) writes a file, checked
 * EN: as a write of that file like a redirect; `-C <dir>` moves the base of a relative file. Else `null`.
 * RU: Проблема команды git, чья опция `--output[=]<файл>` (или сокращение вроде `--outp=`) пишет файл; проверяется как
 * RU: запись этого файла, подобно перенаправлению; `-C <каталог>` переносит основу относительного файла. Иначе `null`.
 */
function gitOutputProblem(
  words: readonly string[],
  directory: string | null,
  rules: Rules,
  worktree: string,
  home: string | null,
): string | null {
  if (baseName(words[0] ?? "") !== "git") {
    return null;
  }
  let base = directory;
  for (let at = 1; at < words.length; at += 1) {
    const word = words[at] ?? "";
    if (word === "--") {
      return null;
    }
    if (GIT_VALUE_OPTIONS.has(word)) {
      if (word === "-C") {
        const value = words[at + 1] ?? "";
        base = isAbsolute(value)
          ? value
          : base === null
            ? null
            : resolve(base, value);
      }
      at += 1;
      continue;
    }
    if (!word.startsWith("--")) {
      continue;
    }
    const equals = word.indexOf("=");
    const name = equals === -1 ? word : word.slice(0, equals);
    if (name.length < MIN_OUTPUT_ABBREVIATION || !"--output".startsWith(name)) {
      continue;
    }
    const target = equals === -1 ? words[at + 1] : word.slice(equals + 1);
    if (target === undefined || target === "") {
      return `git ${word} writes a file known only at run time`;
    }
    const resolved = writeTarget(target, base, home);
    if (typeof resolved !== "string") {
      return `git ${word}: ${resolved.problem}`;
    }
    const problem = writeProblem(resolved, rules, worktree);
    if (problem !== null) {
      return `git ${word} is a write: ${problem}`;
    }
  }
  return null;
}

// EN: Home directory of the hook process: an absolute `HOME`, else the home of the user; `null` when neither is known.
// RU: Домашний каталог процесса хука: абсолютный `HOME`, иначе домашний каталог пользователя; `null`, если неизвестен.
function homeOf(
  vars: Readonly<Record<string, string | undefined>>,
): string | null {
  const home = vars["HOME"];
  if (home !== undefined && isAbsolute(home)) {
    return home;
  }
  try {
    const fallback = homedir();
    return isAbsolute(fallback) ? fallback : null;
  } catch {
    return null;
  }
}

const TILDE = /^~([^/]*)(?:\/(.*))?$/s;

/**
 * EN: Absolute path a shell writes for the target word of a redirect or a file option, as the shell expands it: a
 * EN: leading `~` or `~/` is the home directory, an absolute word is itself, any other word is relative to the current
 * EN: directory. A word known only at run time (`$`, a backtick), `~user`, an unknown home or an unknown current
 * EN: directory is a problem, so a worker is denied.
 * RU: Абсолютный путь, в который пишет оболочка для слова-цели перенаправления или файловой опции, как его раскрывает
 * RU: оболочка: ведущие `~` или `~/` - домашний каталог, абсолютное слово - оно само, любое другое слово - относительно
 * RU: текущего каталога. Слово, известное только при запуске (`$`, обратная кавычка), `~user`, неизвестный домашний или
 * RU: текущий каталог - проблема, поэтому рабочему запрещено.
 */
function writeTarget(
  target: string,
  directory: string | null,
  home: string | null,
): string | { readonly problem: string } {
  if (/[$`]/.test(target)) {
    return { problem: "the file is known only at run time" };
  }
  const tilde = TILDE.exec(target);
  if (tilde !== null) {
    const user = tilde[1] ?? "";
    if (user !== "") {
      return {
        problem: `the file is under the home directory of user ${user}, which is not resolved`,
      };
    }
    if (home === null) {
      return {
        problem: "the file is under the home directory, which is not known",
      };
    }
    // EN: `~//x` is `$HOME//x`: extra slashes do not make the path absolute.
    // RU: `~//x` - это `$HOME//x`: лишние слеши не делают путь абсолютным.
    return resolve(home, (tilde[2] ?? "").replace(/^\/+/, ""));
  }
  if (isAbsolute(target)) {
    return resolve(target);
  }
  return directory === null
    ? { problem: "the file follows a cd whose target is not known" }
    : resolve(directory, target);
}

// EN: Problem of a Bash command line: every simple command must match an allow rule and no deny rule, and every file a
// EN: redirect writes is checked as a write. A directory change is not a command of the profile.
// RU: Проблема командной строки Bash: каждая простая команда должна совпасть с правилом allow и ни с одним правилом
// RU: deny, а каждый файл, в который пишет перенаправление, проверяется как запись. Смена каталога - не команда профиля.
function bashProblem(
  command: string,
  cwd: string,
  rules: Rules,
  worktree: string,
  home: string | null,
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
    const readForm = readFormProblem(words);
    if (readForm !== null) {
      return readForm;
    }
    const output = gitOutputProblem(words, directory, rules, worktree, home);
    if (output !== null) {
      return output;
    }
    for (const redirect of simple.redirects.filter(writesFile)) {
      if (/^[0-9]+-?$|^-$/.test(redirect.target)) {
        continue;
      }
      const resolved = writeTarget(redirect.target, directory, home);
      if (typeof resolved !== "string") {
        return `the redirect target ${redirect.target}: ${resolved.problem}`;
      }
      const problem = writeProblem(resolved, rules, worktree);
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
      problem =
        markerProblem(rest) ??
        bashProblem(
          rest,
          worker.prefix === null ? cwd : worker.worktree,
          rules,
          worker.worktree,
          homeOf(env.vars),
        );
      if (problem === null) {
        const guard = await checkDecisions(command, {
          root: findWorktreeRoot(cwd, env.vars["CLAUDE_PROJECT_DIR"] ?? ""),
          cwd,
          caller: {
            agentId: input.agentId,
            role: roleOfAgentTypeAt(
              findWorktreeRoot(cwd, env.vars["CLAUDE_PROJECT_DIR"] ?? ""),
              input.agentType,
            ),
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
 * EN: Worker checks of a worker-marked Bash or write call, before the other rules: the worker binding, then the marker
 * EN: guard and the profile, whose denials name the action and the profile and are escalated. `profiled` is false when
 * EN: the call has no bolt binding (a role run or a worker role of the coordinator session); the caller then applies
 * EN: `markerDenial` after its own rules. A call the profile does not deny, profiled or not, then passes the guard of
 * EN: check configuration.
 * RU: Проверки рабочего для вызова Bash или записи с маркером рабочего, до остальных правил: привязка рабочего, затем
 * RU: защита маркера и профиль, запреты которых называют действие и профиль и эскалируются. `profiled` равно false, если
 * RU: у вызова нет привязки к болту (запуск роли или роль рабочего в сессии координатора); тогда вызывающий применяет
 * RU: `markerDenial` после собственных правил. Вызов, не запрещенный профилем (с профилем или без), затем проходит
 * RU: защиту конфигурации проверок.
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
  const profiled = worker !== null;
  const denied =
    worker === null ? null : await checkWorkerProfile(input, worker, env);
  if (denied !== null) {
    return { decision: denied, profiled };
  }
  const home = homeOf(env.vars);
  const decision = await checkConfigWrite(input, {
    bolt: worker?.bolt ?? nonEmpty(env.vars["AIDLC_BOLT"]),
    boltRoot:
      worker?.coordinatorRoot ?? nonEmpty(env.vars["AIDLC_COORDINATOR_ROOT"]),
    resolveTarget: (word, directory) => writeTarget(word, directory, home),
    warn: env.stderr,
  });
  return { decision, profiled };
}
