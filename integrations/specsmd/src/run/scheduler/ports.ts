// EN: External effects of the scheduler behind ports: integration check, free memory, Orca workers, git and the file
// EN: system. Commands take `Partial<SchedulerPorts>`; missing ports fall back to `defaultPorts()`.
// RU: Внешние эффекты планировщика за портами: проверка интеграции, свободная память, воркеры Orca, git и файловая
// RU: система. Команды принимают `Partial<SchedulerPorts>`; отсутствующие порты берутся из `defaultPorts()`.
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { readGitBlock } from "../../git/state/git-state.js";
import {
  IntegrationHistory,
  referenceRef,
} from "../../git/state/integration.js";
import { RefusalError } from "../../git/errors.js";
import { exec } from "../../shared/exec.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { resolveOrcaBinary } from "../orca-binary.js";
import { readMemAvailableMb } from "./limits.js";

/**
 * EN: A registered worktree from `git worktree list --porcelain`; `branch` is the short name or null when detached.
 * RU: Зарегистрированный worktree из `git worktree list --porcelain`; `branch` - короткое имя или null без ветки.
 */
export interface WorktreeEntry {
  readonly path: string;
  readonly branch: string | null;
}

/**
 * EN: Git operations of the cleanup; argument arrays only, no shell.
 * RU: Операции git для очистки; только массивы аргументов, без shell.
 */
export interface GitPort {
  worktreeList(root: string): Promise<WorktreeEntry[]>;
  /** EN: `git worktree remove <path>` (never `--force`). RU: `git worktree remove <path>` (никогда `--force`). */
  worktreeRemove(root: string, path: string): Promise<void>;
  /**
   * EN: Deletes `branch` only when it is an ancestor of `into` (the target of the merged check of the caller, not the
   * EN: HEAD of `root`, which `git branch -d` would use) and is not checked out in any work tree (the main one included,
   * EN: the guard of `git branch -d`); refusal otherwise. The delete is bound to the checked tip. Never `git branch -D`.
   * RU: Удаляет `branch`, только если он предок `into` (цель проверки слияния вызывающего, а не HEAD `root`, как у
   * RU: `git branch -d`) и не выбран ни в одном рабочем дереве (включая основное, защита `git branch -d`); иначе отказ.
   * RU: Удаление привязано к проверенной вершине. Никогда `git branch -D`.
   */
  branchDelete(root: string, branch: string, into: string): Promise<void>;
  /** EN: True when `branch` is an ancestor of `into`. RU: True, если `branch` - предок `into`. */
  isMerged(root: string, branch: string, into: string): Promise<boolean>;
  /** EN: True when the worktree has no uncommitted or untracked changes. RU: True, если в worktree нет незакоммиченных и неотслеживаемых изменений. */
  isClean(worktree: string): Promise<boolean>;
  /** EN: True when the local branch exists. RU: True, если локальная ветка существует. */
  branchExists(root: string, branch: string): Promise<boolean>;
  /** EN: `git worktree prune`: drops the records of worktrees whose directory is gone. RU: `git worktree prune`: удаляет записи worktree, чей каталог отсутствует. */
  worktreePrune(root: string): Promise<void>;
  /** EN: Committer time of the tip of `ref` in `worktree` (ISO 8601), null when unknown. RU: Время коммиттера вершины `ref` в `worktree` (ISO 8601), null, если неизвестно. */
  lastCommitTime(worktree: string, ref: string): Promise<string | null>;
}

/** EN: Answer of the Orca worker probe. RU: Ответ проверки воркера Orca. */
export type OrcaWorkerState = "alive" | "dead" | "unknown";

/**
 * EN: Ports of the scheduler.
 * RU: Порты планировщика.
 */
export interface SchedulerPorts {
  /**
   * EN: True when `bolt` is integrated into the topic branch of `intent`: the same check as `aidlc-git bolt start`
   * EN: (`IntegrationHistory` of `src/git/state/integration.ts`: the `Bolt` trailer or the historical integration
   * EN: subject on the history of the topic branch).
   * RU: True, если `bolt` интегрирован в ветку topic интента `intent`: та же проверка, что в `aidlc-git bolt start`
   * RU: (`IntegrationHistory` из `src/git/state/integration.ts`: трейлер `Bolt` или исторический заголовок интеграции в
   * RU: истории ветки topic).
   */
  isIntegrated(root: string, intent: string, bolt: string): Promise<boolean>;
  /** EN: `MemAvailable` in MB, undefined when unknown. RU: `MemAvailable` в МБ, undefined, если неизвестно. */
  memAvailableMb(): Promise<number | undefined>;
  /** EN: State of the Orca worker of a handle; `unknown` when Orca is unreachable. RU: Состояние воркера Orca по handle; `unknown`, если Orca недоступна. */
  orcaWorker(handle: string): Promise<OrcaWorkerState>;
  /** EN: Stops the Orca worker of a handle. RU: Останавливает воркер Orca по handle. */
  stopOrcaWorker(handle: string): Promise<void>;
  readonly git: GitPort;
  pathExists(path: string): Promise<boolean>;
}

const GIT_TIMEOUT_MS = 60_000;
const ORCA_TIMEOUT_MS = 30_000;

async function git(
  cwd: string,
  args: readonly string[],
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  const result = await exec(["git", ...args], {
    cwd,
    timeoutMs: GIT_TIMEOUT_MS,
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

async function gitOk(cwd: string, args: readonly string[]): Promise<string> {
  const result = await git(cwd, args);
  if (result.status !== 0) {
    throw new RefusalError(
      `git ${args.join(" ")} in ${cwd} exited with ${String(result.status)}: ${result.stderr.trim()}`,
    );
  }
  return result.stdout;
}

/**
 * EN: The worktrees of `git worktree list --porcelain` output.
 * RU: Рабочие деревья из вывода `git worktree list --porcelain`.
 */
export function parseWorktrees(output: string): WorktreeEntry[] {
  const entries: WorktreeEntry[] = [];
  let path: string | undefined;
  let branch: string | null = null;
  const flush = (): void => {
    if (path !== undefined) {
      entries.push({ path, branch });
    }
    path = undefined;
    branch = null;
  };
  for (const line of output.split("\n")) {
    if (line.startsWith("worktree ")) {
      flush();
      path = line.slice("worktree ".length);
    } else if (line.startsWith("branch refs/heads/")) {
      branch = line.slice("branch refs/heads/".length);
    }
  }
  flush();
  return entries;
}

const realGit: GitPort = {
  async worktreeList(root) {
    return parseWorktrees(
      await gitOk(root, ["worktree", "list", "--porcelain"]),
    );
  },
  async worktreeRemove(root, path) {
    await gitOk(root, ["worktree", "remove", "--", path]);
  },
  async branchDelete(root, branch, into) {
    // EN: The tip is read once; the merge check, the delete and the old value of the delete all use it.
    // RU: Вершина читается один раз; проверка слияния, удаление и старое значение удаления используют ее.
    const tip = (
      await gitOk(root, ["rev-parse", "--verify", `refs/heads/${branch}`])
    ).trim();
    const check = await git(root, ["merge-base", "--is-ancestor", tip, into]);
    if (check.status === 1) {
      throw new RefusalError(`branch ${branch} is not merged into ${into}`);
    }
    if (check.status !== 0) {
      throw new RefusalError(
        `cannot compare ${branch} with ${into} in ${root}: ${check.stderr.trim()}`,
      );
    }
    // EN: The guard of `git branch -d`: a branch checked out in any work tree (the main one included) is not deleted.
    // RU: Защита `git branch -d`: ветка, выбранная в любом рабочем дереве (включая основное), не удаляется.
    const holder = (await realGit.worktreeList(root)).find(
      (entry) => entry.branch === branch,
    );
    if (holder !== undefined) {
      throw new RefusalError(
        `branch ${branch} is checked out in ${holder.path}`,
      );
    }
    await gitOk(root, ["update-ref", "-d", `refs/heads/${branch}`, tip]);
    await git(root, ["config", "--remove-section", `branch.${branch}`]);
  },
  async isMerged(root, branch, into) {
    const result = await git(root, [
      "merge-base",
      "--is-ancestor",
      `refs/heads/${branch}`,
      into,
    ]);
    if (result.status === 0) {
      return true;
    }
    if (result.status === 1) {
      return false;
    }
    throw new RefusalError(
      `cannot compare ${branch} with ${into} in ${root}: ${result.stderr.trim()}`,
    );
  },
  async isClean(worktree) {
    const out = await gitOk(worktree, ["status", "--porcelain"]);
    return out.trim() === "";
  },
  async branchExists(root, branch) {
    const result = await git(root, [
      "rev-parse",
      "--verify",
      "--quiet",
      `refs/heads/${branch}`,
    ]);
    return result.status === 0;
  },
  async worktreePrune(root) {
    await gitOk(root, ["worktree", "prune"]);
  },
  async lastCommitTime(worktree, ref) {
    const result = await git(worktree, [
      "log",
      "-1",
      "--format=%cI",
      ref,
      "--",
    ]);
    if (result.status !== 0) {
      return null;
    }
    const time = Date.parse(result.stdout.trim());
    return Number.isNaN(time)
      ? null
      : new Date(time).toISOString().replace(/\.\d{3}Z$/, "Z");
  },
};

// EN: The topic branch of the intent from the `git:` block of its `requirements.md`; undefined when there is none.
// RU: Ветка topic интента из блока `git:` ее `requirements.md`; undefined, если ее нет.
export async function topicBranchOf(
  root: string,
  intent: string,
): Promise<string | undefined> {
  try {
    const block = await readGitBlock(
      join(root, "memory-bank", "intents", intent, "requirements.md"),
    );
    return block?.["topic_branch"] ?? undefined;
  } catch {
    return undefined;
  }
}

// EN: The intent named by the `bolt.md` of a bolt, `fallback` when the file is missing or unreadable.
// RU: Интент, названный в `bolt.md` болта, `fallback`, если файла нет или он нечитаем.
async function intentOfBolt(
  root: string,
  bolt: string,
  fallback: string,
): Promise<string> {
  try {
    const document = await readFrontmatter(
      join(root, "memory-bank", "bolts", bolt, "bolt.md"),
    );
    const intent = document.get("intent");
    return typeof intent === "string" ? intent : fallback;
  } catch {
    return fallback;
  }
}

// EN: Histories read once per tip commit of a reference, so repeated checks of one command walk the log once.
// RU: Истории, прочитанные один раз на вершину ссылки, поэтому повторные проверки одной команды обходят журнал один раз.
const histories = new Map<
  string,
  { readonly tip: string; readonly history: IntegrationHistory }
>();

async function historyOf(
  root: string,
  ref: string,
): Promise<IntegrationHistory> {
  const tip = (
    await git(root, ["rev-parse", "--verify", "--quiet", ref])
  ).stdout.trim();
  const key = `${root}\0${ref}`;
  const cached = histories.get(key);
  if (cached !== undefined && tip !== "" && cached.tip === tip) {
    return cached.history;
  }
  const history = await IntegrationHistory.read(root, ref);
  histories.set(key, { tip, history });
  return history;
}

async function orcaProbe(handle: string): Promise<OrcaWorkerState> {
  if (handle.startsWith("-")) {
    return "unknown";
  }
  let result: Awaited<ReturnType<typeof exec>>;
  try {
    result = await exec(
      [
        resolveOrcaBinary(process.env),
        "orchestration",
        "worker-show",
        "--dispatch",
        handle,
        "--json",
      ],
      { timeoutMs: ORCA_TIMEOUT_MS },
    );
  } catch {
    return "unknown";
  }
  if (result.status !== 0) {
    return "unknown";
  }
  return classifyDispatch(result.stdout);
}

const ALIVE = new Set([
  "running",
  "active",
  "in_progress",
  "in-progress",
  "started",
  "dispatched",
  "working",
  "waiting",
]);
const DEAD = new Set([
  "completed",
  "done",
  "failed",
  "stopped",
  "fenced",
  "abandoned",
  "released",
  "cancelled",
  "canceled",
  "settled",
  "exited",
  "finished",
]);

// EN: The state of a dispatch from the `status` or `state` field of the `worker-show` document (also under `dispatch`).
// EN: An unrecognized document is `unknown`.
// RU: Состояние отправки по полю `status` или `state` документа `worker-show` (в том числе внутри `dispatch`).
// RU: Нераспознанный документ - `unknown`.
function classifyDispatch(text: string): OrcaWorkerState {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return "unknown";
  }
  const candidates: unknown[] = [document];
  if (typeof document === "object" && document !== null) {
    const record = document as Record<string, unknown>;
    candidates.push(record["result"], record["dispatch"]);
    const inner = record["result"];
    if (typeof inner === "object" && inner !== null) {
      candidates.push((inner as Record<string, unknown>)["dispatch"]);
    }
  }
  for (const candidate of candidates) {
    if (typeof candidate !== "object" || candidate === null) {
      continue;
    }
    const record = candidate as Record<string, unknown>;
    for (const key of ["status", "state"]) {
      const value = record[key];
      if (typeof value === "string") {
        const normal = value.toLowerCase();
        if (ALIVE.has(normal)) {
          return "alive";
        }
        if (DEAD.has(normal)) {
          return "dead";
        }
      }
    }
  }
  return "unknown";
}

/**
 * EN: The real ports: the integration check of `src/git/state/integration.ts`, `/proc/meminfo`, the `orca` command
 * EN: line (`orchestration worker-show` and `worker-stop`) and `git` with argument arrays.
 * RU: Настоящие порты: проверка интеграции из `src/git/state/integration.ts`, `/proc/meminfo`, командная строка `orca`
 * RU: (`orchestration worker-show` и `worker-stop`) и `git` с массивами аргументов.
 */
export function defaultPorts(): SchedulerPorts {
  return {
    async isIntegrated(root, intent, bolt) {
      const topic = await topicBranchOf(root, intent);
      const ref =
        topic === undefined ? "HEAD" : await referenceRef(root, topic);
      const history = await historyOf(root, ref);
      return (
        history.find(bolt, await intentOfBolt(root, bolt, intent)) !== null
      );
    },
    memAvailableMb: () => readMemAvailableMb(),
    orcaWorker: orcaProbe,
    async stopOrcaWorker(handle) {
      if (handle.startsWith("-")) {
        throw new RefusalError(
          `invalid Orca worker handle ${JSON.stringify(handle)}`,
        );
      }
      const result = await exec(
        [
          resolveOrcaBinary(process.env),
          "orchestration",
          "worker-stop",
          "--dispatch",
          handle,
          "--json",
        ],
        { timeoutMs: ORCA_TIMEOUT_MS },
      );
      if (result.status !== 0) {
        throw new RefusalError(
          `cannot stop the Orca worker ${handle}: ${result.stderr.trim() || result.stdout.trim()}`,
        );
      }
    },
    git: realGit,
    async pathExists(path) {
      try {
        await stat(path);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * EN: `defaultPorts()` with the given ports replaced.
 * RU: `defaultPorts()` с заменой указанных портов.
 */
export function resolvePorts(
  ports: Partial<SchedulerPorts> | undefined,
): SchedulerPorts {
  return { ...defaultPorts(), ...ports };
}
