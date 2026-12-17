// EN: Limits of the gate test runs: the shared test-run lock of the git common directory, the vitest worker limit of
// EN: `memory-bank/execution.yaml` and the detection of stale slot locks of dead processes.
// RU: Лимиты тестовых запусков gate: общая блокировка тестовых запусков в общем каталоге git, лимит воркеров vitest из
// RU: `memory-bank/execution.yaml` и обнаружение устаревших блокировок слотов мертвых процессов.
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { loadExecutionSettings } from "../../run/execution-config.js";
import {
  testRunLockPath,
  testWorkersArg,
  withTestRunLock,
} from "../../run/scheduler/test-lock.js";
import { LockTimeoutError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { isProcessAlive } from "../../shared/fs-atomic.js";
import { ConfigError } from "./config.js";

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
export async function loadRunLimits(cwd: string): Promise<RunLimits> {
  const { config } = await loadExecutionSettings(cwd);
  return {
    maxParallelRuns: config.tests.max_parallel_runs,
    maxWorkers: config.tests.max_workers,
  };
}

// EN: An argument that names the vitest program (`vitest`, `.../vitest`, `vitest.mjs`).
// RU: Аргумент, называющий программу vitest (`vitest`, `.../vitest`, `vitest.mjs`).
const VITEST = /^vitest(\.[cm]?js)?$/;

// EN: A worker option of the command itself.
// RU: Собственный параметр воркеров команды.
const WORKER_OPTION = /^--(maxWorkers|max-workers|poolOptions)(?:[=.]|$)/;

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
  const runsVitest = command.some((argument) =>
    VITEST.test(basename(argument)),
  );
  if (!runsVitest || command.some((argument) => WORKER_OPTION.test(argument))) {
    return command;
  }
  return [
    ...command,
    testWorkersArg({
      backend: "auto",
      max_parallel_bolts: 1,
      verifiers_per_bolt: 1,
      max_parallel_refuters: 1,
      min_free_memory_mb: 0,
      tests: {
        max_parallel_runs: limits.maxParallelRuns,
        max_workers: limits.maxWorkers,
      },
    }),
  ];
}

/**
 * EN: The slot locks of `commonDir` (first `slots` slots) whose holder pid is not alive or whose record is unreadable;
 * EN: reads only, never removes or writes a lock.
 * RU: Блокировки слотов `commonDir` (первые `slots` слотов), pid владельца которых не жив или запись которых нечитаема;
 * RU: только читает, никогда не удаляет и не пишет блокировку.
 */
export async function reclaimedSlots(
  commonDir: string,
  slots: number,
): Promise<readonly ReclaimedSlot[]> {
  const found: ReclaimedSlot[] = [];
  const first = testRunLockPath(commonDir);
  for (let slot = 0; slot < slots; slot += 1) {
    const path = slot === 0 ? first : `${first}-${String(slot)}`;
    let text: string;
    try {
      text = await readFile(`${path}/.lock`, "utf8");
    } catch {
      // EN: No record: the slot is free. RU: Записи нет: слот свободен.
      continue;
    }
    const pid = holderPid(text);
    if (pid === null || !isProcessAlive(pid)) {
      found.push({ path, pid });
    }
  }
  return found;
}

// EN: The holder pid of a lock record, `null` when the record is unreadable.
// RU: pid владельца из записи блокировки, `null`, если запись нечитаема.
function holderPid(text: string): number | null {
  try {
    const record = JSON.parse(text) as { pid?: unknown } | null;
    return typeof record?.pid === "number" && Number.isInteger(record.pid)
      ? record.pid
      : null;
  } catch {
    return null;
  }
}

// EN: Environment variable the holder of a slot exports to the processes it starts: `<holder pid>:<common dir>`.
// RU: Переменная окружения, которую владелец слота передает запускаемым процессам: `<pid владельца>:<общий каталог>`.
export const SLOT_MARKER = "AIDLC_TEST_RUN_SLOT";

// EN: True when the marker names `commonDir` and a live holder process (a marker of another repository or of a dead
// EN: holder gives no right to skip the lock).
// RU: True, если маркер называет `commonDir` и живой процесс-владелец (маркер другого репозитория или мертвого
// RU: владельца не дает права пропустить блокировку).
function holdsSlot(commonDir: string, marker: string | undefined): boolean {
  if (marker === undefined) {
    return false;
  }
  const separator = marker.indexOf(":");
  if (separator <= 0) {
    return false;
  }
  const pid = Number(marker.slice(0, separator));
  return (
    marker.slice(separator + 1) === commonDir &&
    Number.isInteger(pid) &&
    isProcessAlive(pid)
  );
}

// EN: The absolute git common directory of `cwd`, `null` outside a repository.
// RU: Абсолютный общий каталог git для `cwd`, `null` вне репозитория.
async function commonDirOf(cwd: string): Promise<string | null> {
  try {
    const result = await exec(["git", "rev-parse", "--git-common-dir"], {
      cwd,
    });
    const line = result.stdout.trim();
    return result.status === 0 && line !== "" ? resolve(cwd, line) : null;
  } catch {
    return null;
  }
}

/**
 * EN: Runs `run` under a test-run slot of the git common directory of `cwd` within `tests.max_parallel_runs`; logs a
 * EN: wait and every reclaimed stale lock on stderr. A lock timeout is a configuration error (exit 5).
 * RU: Выполняет `run` под слотом тестового запуска общего каталога git для `cwd` в пределах `tests.max_parallel_runs`;
 * RU: пишет в stderr ожидание и каждую перехваченную устаревшую блокировку. Тайм-аут блокировки - ошибка конфигурации
 * RU: (код 5).
 */
export async function withGateTestRun<T>(
  cwd: string,
  run: (env: Readonly<Record<string, string>>) => Promise<T>,
  options: GateTestRunOptions = {},
): Promise<GateTestRunResult<T>> {
  const limits = await loadRunLimits(cwd);
  const commonDir = await commonDirOf(cwd);
  if (commonDir === null) {
    // EN: Outside a repository there is no shared lock domain.
    // RU: Вне репозитория нет общей области блокировки.
    return { value: await run({}), waited: false, waitMs: 0, reclaimed: [] };
  }
  if (holdsSlot(commonDir, process.env[SLOT_MARKER])) {
    // EN: Re-entrant: an ancestor process of this one holds a slot of the same lock domain for its whole run (the
    // EN: marker is inherited by child processes), so a nested run takes no further slot.
    // RU: Повторный вход: процесс-предок держит слот этой же области блокировки на весь свой запуск (маркер
    // RU: наследуется дочерними процессами), поэтому вложенный запуск не занимает еще один слот.
    return { value: await run({}), waited: false, waitMs: 0, reclaimed: [] };
  }
  const reclaimed = await reclaimedSlots(commonDir, limits.maxParallelRuns);
  for (const slot of reclaimed) {
    const holder = slot.pid === null ? "unreadable" : String(slot.pid);
    process.stderr.write(
      slot.pid === null
        ? `test-run lock ${slot.path} reclaimed (record is ${holder})\n`
        : `test-run lock ${slot.path} reclaimed (holder pid ${holder} is not running)\n`,
    );
  }
  try {
    const result = await withTestRunLock(
      commonDir,
      {
        maxParallelRuns: limits.maxParallelRuns,
        ...(options.timeoutMs === undefined
          ? {}
          : { timeoutMs: options.timeoutMs }),
        ...(options.pollMs === undefined ? {} : { pollMs: options.pollMs }),
      },
      () => run({ [SLOT_MARKER]: `${String(process.pid)}:${commonDir}` }),
    );
    if (result.waited) {
      process.stderr.write(
        `test run waited ${String(result.waitMs)} ms for a slot\n`,
      );
    }
    return { ...result, reclaimed };
  } catch (error) {
    if (error instanceof LockTimeoutError) {
      throw new ConfigError(`test-run lock: ${error.message}`, {
        cause: error,
      });
    }
    throw error;
  }
}
