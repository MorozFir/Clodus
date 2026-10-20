// EN: Loop state of an intent: `memory-bank/intents/<intent>/run-state.json` (schema `aidlc-run-state/v1`), every write
// EN: atomic (`writeAtomic`) under the lock directory `runStateLockDir` (`withLock`); restart classification of runs.
// RU: Состояние цикла интента: `memory-bank/intents/<intent>/run-state.json` (схема `aidlc-run-state/v1`), каждая запись
// RU: атомарна (`writeAtomic`) под каталогом блокировки `runStateLockDir` (`withLock`); классификация запусков после
// RU: перезапуска.
import { NotImplementedError } from "./errors.js";
import type { SchedulerPorts } from "./ports.js";
import type {
  Backend,
  BoltNode,
  ClassifiedRun,
  ExecutionLimits,
  RunEntry,
  RunState,
} from "./types.js";

/** EN: Schema id of the loop state. RU: Идентификатор схемы состояния цикла. */
export const RUN_STATE_SCHEMA = "aidlc-run-state/v1";

/**
 * EN: Options of the writers: the clock and the lock timeout.
 * RU: Параметры функций записи: часы и тайм-аут блокировки.
 */
export interface StateOptions {
  readonly now?: () => Date;
  readonly lockTimeoutMs?: number;
}

/**
 * EN: A new run as given by the runner.
 * RU: Новый запуск в том виде, как его передает исполнитель.
 */
export interface NewRun {
  readonly bolt: string;
  readonly backend: Backend;
  readonly rule: string;
  readonly model: string;
  readonly effort: string | null;
  readonly worktree: string | null;
  readonly branch: string | null;
  readonly limits: ExecutionLimits;
  readonly notes?: readonly string[];
}

/** EN: A resumed run: the worktree and the branch come from the previous run. RU: Продолженный запуск: worktree и ветка берутся из предыдущего запуска. */
export type ResumeInput = Omit<NewRun, "bolt" | "worktree" | "branch">;

/**
 * EN: A written run with its index (0-based) in `runs`.
 * RU: Записанный запуск с его индексом (с 0) в `runs`.
 */
export interface RecordedRun {
  readonly index: number;
  readonly run: RunEntry;
}

/**
 * EN: Path of `run-state.json` of an intent (stub).
 * RU: Путь `run-state.json` интента (заглушка).
 */
export function runStatePath(_root: string, _intent: string): string {
  throw new NotImplementedError("runStatePath");
}

/**
 * EN: Lock directory of the loop state of an intent, held through `withLock` of `src/shared/fs-atomic.ts` (stub).
 * RU: Каталог блокировки состояния цикла интента, удерживаемый через `withLock` из `src/shared/fs-atomic.ts` (заглушка).
 */
export function runStateLockDir(_root: string, _intent: string): string {
  throw new NotImplementedError("runStateLockDir");
}

/**
 * EN: The loop state; a missing file is an empty state; invalid JSON or an invalid shape is a `ConfigError` (exit 5)
 * EN: naming the file (stub).
 * RU: Состояние цикла; отсутствующий файл - пустое состояние; неверный JSON или неверная форма - `ConfigError` (код 5)
 * RU: с именем файла (заглушка).
 */
export function readRunState(
  _root: string,
  _intent: string,
): Promise<RunState> {
  return Promise.reject(new NotImplementedError("readRunState"));
}

/**
 * EN: Appends a run with status `starting`, `handle: null`, `started` now and `ended: null` (stub).
 * RU: Добавляет запуск со статусом `starting`, `handle: null`, `started` - сейчас и `ended: null` (заглушка).
 */
export function recordRun(
  _root: string,
  _intent: string,
  _run: NewRun,
  _options?: StateOptions,
): Promise<RecordedRun> {
  return Promise.reject(new NotImplementedError("recordRun"));
}

/**
 * EN: Sets the handle of the latest run of `bolt` and its status `running`; refusal (exit 3) when the bolt has no run
 * EN: without `ended` (stub).
 * RU: Устанавливает handle последнего запуска `bolt` и статус `running`; отказ (код 3), если у болта нет запуска без
 * RU: `ended` (заглушка).
 */
export function setHandle(
  _root: string,
  _intent: string,
  _bolt: string,
  _handle: string,
  _options?: StateOptions,
): Promise<RecordedRun> {
  return Promise.reject(new NotImplementedError("setHandle"));
}

/**
 * EN: Ends the latest run of `bolt` with `finished` or `failed` and `ended` now; refusal (exit 3) when the bolt has no
 * EN: run without `ended` (stub).
 * RU: Завершает последний запуск `bolt` статусом `finished` или `failed` и `ended` - сейчас; отказ (код 3), если у болта
 * RU: нет запуска без `ended` (заглушка).
 */
export function markFinished(
  _root: string,
  _intent: string,
  _bolt: string,
  _outcome: "finished" | "failed",
  _options?: StateOptions,
): Promise<RecordedRun> {
  return Promise.reject(new NotImplementedError("markFinished"));
}

/**
 * EN: Appends a run that reuses the worktree and the branch of the latest run of `bolt`, linked by `resumes`; refusal
 * EN: (exit 3) when the bolt has no run or the recorded worktree does not exist (stub).
 * RU: Добавляет запуск, повторно использующий worktree и ветку последнего запуска `bolt`, со ссылкой `resumes`; отказ
 * RU: (код 3), если у болта нет запуска или записанного worktree не существует (заглушка).
 */
export function resumeRun(
  _root: string,
  _intent: string,
  _bolt: string,
  _run: ResumeInput,
  _options?: StateOptions & {
    readonly pathExists?: (path: string) => Promise<boolean>;
  },
): Promise<RecordedRun> {
  return Promise.reject(new NotImplementedError("resumeRun"));
}

/**
 * EN: Input of `classifyRuns`.
 * RU: Вход `classifyRuns`.
 */
export interface ClassifyInput {
  readonly root: string;
  readonly state: RunState;
  readonly nodes: readonly BoltNode[];
  readonly ports: SchedulerPorts;
}

/**
 * EN: Runs as reported after a restart: a run without `ended` on `orca` is `running` when its worker is alive, `lost`
 * EN: when it is dead, `unknown` with probe notes when Orca is unreachable; on `subagent` it is `lost`. A lost run has
 * EN: `resume_hint` naming the resume point (`aidlc-gate status --bolt <id>` for a verified bolt, the bolt stage
 * EN: otherwise) and `aidlc-run start <id> --resume`. The file is not changed (stub).
 * RU: Запуски в отчете после перезапуска: запуск без `ended` на `orca` - `running`, если его воркер жив, `lost`, если
 * RU: мертв, `unknown` с заметками проверки, если Orca недоступна; на `subagent` - `lost`. У потерянного запуска есть
 * RU: `resume_hint` с точкой продолжения (`aidlc-gate status --bolt <id>` для проверяемого болта, иначе этап болта) и
 * RU: `aidlc-run start <id> --resume`. Файл не изменяется (заглушка).
 */
export function classifyRuns(_input: ClassifyInput): Promise<ClassifiedRun[]> {
  return Promise.reject(new NotImplementedError("classifyRuns"));
}
