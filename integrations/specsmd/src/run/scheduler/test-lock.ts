// EN: Serialization of gate test runs across the worktrees of one repository: a lock in the common git directory
// EN: (`<git-common-dir>/aidlc/test-run.lock`) and the vitest worker count of `tests.max_workers`.
// RU: Сериализация тестовых запусков gate между worktree одного репозитория: блокировка в общем каталоге git
// RU: (`<git-common-dir>/aidlc/test-run.lock`) и число воркеров vitest из `tests.max_workers`.
import { NotImplementedError } from "./errors.js";
import type { ExecutionLimits } from "./types.js";

/**
 * EN: Options of `withTestRunLock`.
 * RU: Параметры `withTestRunLock`.
 */
export interface TestRunLockOptions {
  /** EN: `tests.max_parallel_runs`. RU: `tests.max_parallel_runs`. */
  readonly maxParallelRuns: number;
  readonly timeoutMs?: number;
  readonly pollMs?: number;
}

/**
 * EN: Result of a locked run: the value of `fn` and whether and how long it waited for the lock.
 * RU: Результат запуска под блокировкой: значение `fn` и ждал ли он блокировку и сколько.
 */
export interface TestRunLockResult<T> {
  readonly value: T;
  readonly waited: boolean;
  readonly waitMs: number;
}

/**
 * EN: The lock directory `<commonDir>/aidlc/test-run.lock`, held through `withLock` of `src/shared/fs-atomic.ts` (its
 * EN: `.lock` file records the holder pid; a lock whose pid is not alive is taken over) (stub).
 * RU: Каталог блокировки `<commonDir>/aidlc/test-run.lock`, удерживаемый через `withLock` из `src/shared/fs-atomic.ts`
 * RU: (его файл `.lock` хранит pid владельца; блокировка с неживым pid перехватывается) (заглушка).
 */
export function testRunLockPath(_commonDir: string): string {
  throw new NotImplementedError("testRunLockPath");
}

/**
 * EN: Runs `fn` while holding a test-run slot of `commonDir` (stub).
 * RU: Выполняет `fn`, удерживая слот тестового запуска `commonDir` (заглушка).
 */
export function withTestRunLock<T>(
  _commonDir: string,
  _options: TestRunLockOptions,
  _fn: () => T | Promise<T>,
): Promise<TestRunLockResult<T>> {
  return Promise.reject(new NotImplementedError("withTestRunLock"));
}

/**
 * EN: The vitest argument `--maxWorkers=<tests.max_workers>` (stub).
 * RU: Аргумент vitest `--maxWorkers=<tests.max_workers>` (заглушка).
 */
export function testWorkersArg(_limits: ExecutionLimits): string {
  throw new NotImplementedError("testWorkersArg");
}
