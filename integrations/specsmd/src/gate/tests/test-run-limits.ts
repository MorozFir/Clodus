// EN: Limits of the gate test runs: the shared test-run lock of the git common directory, the vitest worker limit of
// EN: `memory-bank/execution.yaml` and the detection of stale slot locks of dead processes.
// RU: Лимиты тестовых запусков gate: общая блокировка тестовых запусков в общем каталоге git, лимит воркеров vitest из
// RU: `memory-bank/execution.yaml` и обнаружение устаревших блокировок слотов мертвых процессов.
import { NotImplementedError } from "./go-subtests.js";

/**
 * EN: `tests.max_parallel_runs` and `tests.max_workers` of `memory-bank/execution.yaml`.
 * RU: `tests.max_parallel_runs` и `tests.max_workers` из `memory-bank/execution.yaml`.
 */
export interface RunLimits {
  readonly maxParallelRuns: number;
  readonly maxWorkers: number;
}

/**
 * EN: A slot lock whose holder is not running: the slot lock directory (as `testRunLockPath` and its `-<n>` siblings)
 * EN: and the holder pid, `null` when the record is unreadable.
 * RU: Блокировка слота, владелец которой не запущен: каталог блокировки слота (как `testRunLockPath` и соседние `-<n>`)
 * RU: и pid владельца, `null`, если запись нечитаема.
 */
export interface ReclaimedSlot {
  readonly path: string;
  readonly pid: number | null;
}

/**
 * EN: Options of `withGateTestRun`; passed to `withTestRunLock`.
 * RU: Параметры `withGateTestRun`; передаются в `withTestRunLock`.
 */
export interface GateTestRunOptions {
  readonly timeoutMs?: number;
  readonly pollMs?: number;
}

/**
 * EN: Result of a locked gate test run: the value of `run`, the wait for a slot and the reclaimed stale slot locks.
 * RU: Результат тестового запуска gate под блокировкой: значение `run`, ожидание слота и перехваченные устаревшие
 * RU: блокировки слотов.
 */
export interface GateTestRunResult<T> {
  readonly value: T;
  readonly waited: boolean;
  readonly waitMs: number;
  readonly reclaimed: readonly ReclaimedSlot[];
}

/**
 * EN: Reads the test-run limits of `<cwd>/memory-bank/execution.yaml` (defaults 1 and 2 for a missing file; an invalid
 * EN: file is the `RunConfigError` of the loader, exit 5).
 * RU: Читает лимиты тестовых запусков из `<cwd>/memory-bank/execution.yaml` (по умолчанию 1 и 2 для отсутствующего
 * RU: файла; неверный файл - `RunConfigError` загрузчика, код 5).
 */
export function loadRunLimits(cwd: string): Promise<RunLimits> {
  void cwd;
  return Promise.reject(new NotImplementedError("loadRunLimits"));
}

/**
 * EN: Appends `--maxWorkers=<maxWorkers>` to a vitest command without a worker option of its own; other commands are
 * EN: returned unchanged.
 * RU: Добавляет `--maxWorkers=<maxWorkers>` к команде vitest без собственного параметра воркеров; прочие команды
 * RU: возвращаются без изменений.
 */
export function withWorkers(
  command: readonly string[],
  limits: RunLimits,
): readonly string[] {
  void command;
  void limits;
  throw new NotImplementedError("withWorkers");
}

/**
 * EN: The slot locks of `commonDir` (first `slots` slots) whose holder pid is not alive or whose record is unreadable;
 * EN: reads only, never removes or writes a lock.
 * RU: Блокировки слотов `commonDir` (первые `slots` слотов), pid владельца которых не жив или запись которых нечитаема;
 * RU: только читает, никогда не удаляет и не пишет блокировку.
 */
export function reclaimedSlots(
  commonDir: string,
  slots: number,
): Promise<readonly ReclaimedSlot[]> {
  void commonDir;
  void slots;
  return Promise.reject(new NotImplementedError("reclaimedSlots"));
}

/**
 * EN: Runs `run` under a test-run slot of the git common directory of `cwd` within `tests.max_parallel_runs`; logs a
 * EN: wait and every reclaimed stale lock on stderr. A lock timeout is a configuration error (exit 5).
 * RU: Выполняет `run` под слотом тестового запуска общего каталога git для `cwd` в пределах `tests.max_parallel_runs`;
 * RU: пишет в stderr ожидание и каждую перехваченную устаревшую блокировку. Тайм-аут блокировки - ошибка конфигурации
 * RU: (код 5).
 */
export function withGateTestRun<T>(
  cwd: string,
  run: () => Promise<T>,
  options: GateTestRunOptions = {},
): Promise<GateTestRunResult<T>> {
  void cwd;
  void run;
  void options;
  return Promise.reject(new NotImplementedError("withGateTestRun"));
}
