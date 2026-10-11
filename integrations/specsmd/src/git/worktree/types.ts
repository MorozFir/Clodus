// EN: Types of the worktree providers: the provider interface, the Orca client interface and their records.
// RU: Типы провайдеров worktree: интерфейс провайдера, интерфейс клиента Orca и их записи.

export type ProviderName = "orca" | "git";

/**
 * EN: Request to create a branch with a worktree: `base` is the start point (a ref), `parent` the parent branch for Orca.
 * RU: Запрос на создание ветки с worktree: `base` - точка старта (ссылка), `parent` - родительская ветка для Orca.
 */
export interface WorktreeRequest {
  readonly branch: string;
  readonly base: string;
  readonly parent?: string;
}

/**
 * EN: Verified result of a creation: the actual path and the commit the branch started from.
 * RU: Проверенный результат создания: фактический путь и коммит, от которого начата ветка.
 */
export interface WorktreeRecord {
  readonly provider: ProviderName;
  readonly branch: string;
  readonly worktree: string;
  readonly base_commit: string;
}

/**
 * EN: One worktree of the repository; `branch` is null for a detached HEAD.
 * RU: Один worktree репозитория; `branch` равен null при отсоединенном HEAD.
 */
export interface WorktreeEntry {
  readonly path: string;
  readonly branch: string | null;
  readonly head: string;
}

/**
 * EN: `target` is the ref that must contain the branch (`merge-base --is-ancestor`) before a removal.
 * RU: `target` - ссылка, которая должна содержать ветку (`merge-base --is-ancestor`) перед удалением.
 */
export interface RemoveOptions {
  readonly target: string;
}

export interface WorktreeProvider {
  readonly name: ProviderName;
  create(request: WorktreeRequest): Promise<WorktreeRecord>;
  remove(record: WorktreeRecord, options: RemoveOptions): Promise<void>;
  list(): Promise<WorktreeEntry[]>;
}

/**
 * EN: A worktree as reported by `orca`; `branch` is without the `refs/heads/` prefix.
 * RU: Worktree в представлении `orca`; `branch` без префикса `refs/heads/`.
 */
export interface OrcaWorktree {
  readonly path: string;
  readonly branch: string;
  readonly head: string;
}

export interface OrcaCreateOptions {
  readonly name: string;
  readonly baseBranch: string;
  readonly parentBranch?: string;
}

export interface OrcaStatus {
  readonly reachable: boolean;
  readonly reason?: string;
}

export interface OrcaClient {
  status(): Promise<OrcaStatus>;
  create(options: OrcaCreateOptions): Promise<OrcaWorktree>;
  remove(path: string): Promise<void>;
  list(): Promise<OrcaWorktree[]>;
}

export interface GitRunResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Runs `git <args>` in `cwd`; providers use it for every git call (a test double can record the calls).
 * RU: Выполняет `git <args>` в `cwd`; провайдеры используют его для каждого вызова git (двойник в тестах записывает вызовы).
 */
export type GitRun = (
  args: readonly string[],
  options: { readonly cwd: string },
) => Promise<GitRunResult>;

export interface SelectedProvider {
  readonly provider: WorktreeProvider;
  /** EN: Reason of the fallback to git; absent when the configured provider is used. RU: Причина перехода на git; отсутствует, если используется настроенный провайдер. */
  readonly fallback?: string;
}
