// EN: Serialization of gate test runs across the worktrees of one repository: a lock in the common git directory
// EN: (`<git-common-dir>/aidlc/test-run.lock`) and the vitest worker count of `tests.max_workers`.
// RU: Сериализация тестовых запусков gate между worktree одного репозитория: блокировка в общем каталоге git
// RU: (`<git-common-dir>/aidlc/test-run.lock`) и число воркеров vitest из `tests.max_workers`.
import { join } from "node:path";
import { LockTimeoutError } from "../../shared/errors.js";
import { withLock } from "../../shared/fs-atomic.js";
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

const DEFAULT_TIMEOUT_MS = 3_600_000;
const DEFAULT_POLL_MS = 250;

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * EN: The lock directory `<commonDir>/aidlc/test-run.lock`, held through `withLock` of `src/shared/fs-atomic.ts` (its
 * EN: `.lock` file records the holder pid; a lock whose pid is not alive is taken over). With more than one parallel
 * EN: run, the further slots are `test-run.lock-<n>` next to it.
 * RU: Каталог блокировки `<commonDir>/aidlc/test-run.lock`, удерживаемый через `withLock` из `src/shared/fs-atomic.ts`
 * RU: (его файл `.lock` хранит pid владельца; блокировка с неживым pid перехватывается). При более чем одном
 * RU: параллельном запуске остальные слоты - `test-run.lock-<n>` рядом с ним.
 */
export function testRunLockPath(commonDir: string): string {
  return join(commonDir, "aidlc", "test-run.lock");
}

const slotPath = (commonDir: string, slot: number): string =>
  slot === 0
    ? testRunLockPath(commonDir)
    : `${testRunLockPath(commonDir)}-${String(slot)}`;

/**
 * EN: Runs `fn` while holding a test-run slot of `commonDir`. A free slot is taken at once; otherwise the call polls
 * EN: until a slot is free or `timeoutMs` passes (`LockTimeoutError`). The result tells whether and how long it waited.
 * RU: Выполняет `fn`, удерживая слот тестового запуска `commonDir`. Свободный слот занимается сразу; иначе вызов опрашивает
 * RU: слоты, пока один не освободится или не пройдет `timeoutMs` (`LockTimeoutError`). Результат сообщает, ждал ли вызов
 * RU: и сколько.
 */
export async function withTestRunLock<T>(
  commonDir: string,
  options: TestRunLockOptions,
  fn: () => T | Promise<T>,
): Promise<TestRunLockResult<T>> {
  const slots = Math.max(1, Math.floor(options.maxParallelRuns));
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  const started = Date.now();
  let lastTimeout: LockTimeoutError | undefined;
  for (;;) {
    for (let slot = 0; slot < slots; slot += 1) {
      const progress = { entered: false };
      try {
        const value = await withLock(
          slotPath(commonDir, slot),
          async () => {
            progress.entered = true;
            const waitMs = Date.now() - started;
            return { value: await fn(), waitMs };
          },
          { timeoutMs: 0, pollMs },
        );
        return {
          value: value.value,
          waited: lastTimeout !== undefined,
          waitMs: value.waitMs,
        };
      } catch (error) {
        if (progress.entered || !(error instanceof LockTimeoutError)) {
          throw error;
        }
        lastTimeout = error;
      }
    }
    if (Date.now() - started >= timeoutMs) {
      throw new LockTimeoutError(
        lastTimeout?.lockPath ?? slotPath(commonDir, 0),
        timeoutMs,
        lastTimeout?.holder,
      );
    }
    await sleep(pollMs);
  }
}

/**
 * EN: The vitest argument `--maxWorkers=<tests.max_workers>`.
 * RU: Аргумент vitest `--maxWorkers=<tests.max_workers>`.
 */
export function testWorkersArg(limits: ExecutionLimits): string {
  return `--maxWorkers=${String(limits.tests.max_workers)}`;
}
