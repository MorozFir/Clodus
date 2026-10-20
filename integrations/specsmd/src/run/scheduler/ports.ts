// EN: External effects of the scheduler behind ports: integration check, free memory, Orca workers, git and the file
// EN: system. Commands take `Partial<SchedulerPorts>`; missing ports fall back to `defaultPorts()`.
// RU: Внешние эффекты планировщика за портами: проверка интеграции, свободная память, воркеры Orca, git и файловая
// RU: система. Команды принимают `Partial<SchedulerPorts>`; отсутствующие порты берутся из `defaultPorts()`.
import { NotImplementedError } from "./errors.js";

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
  /** EN: `git branch -d <branch>` (never `-D`). RU: `git branch -d <branch>` (никогда `-D`). */
  branchDelete(root: string, branch: string): Promise<void>;
  /** EN: True when `branch` is an ancestor of `into`. RU: True, если `branch` - предок `into`. */
  isMerged(root: string, branch: string, into: string): Promise<boolean>;
  /** EN: True when the worktree has no uncommitted or untracked changes. RU: True, если в worktree нет незакоммиченных и неотслеживаемых изменений. */
  isClean(worktree: string): Promise<boolean>;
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

/**
 * EN: The real ports (stub).
 * RU: Настоящие порты (заглушка).
 */
export function defaultPorts(): SchedulerPorts {
  throw new NotImplementedError("defaultPorts");
}

/**
 * EN: `defaultPorts()` with the given ports replaced (stub).
 * RU: `defaultPorts()` с заменой указанных портов (заглушка).
 */
export function resolvePorts(
  _ports: Partial<SchedulerPorts> | undefined,
): SchedulerPorts {
  throw new NotImplementedError("resolvePorts");
}
