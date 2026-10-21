// EN: Data types of the scheduler: bolt nodes, plan, ready set, execution limits and the loop state of an intent.
// RU: Типы данных планировщика: узлы болтов, план, множество готовых болтов, лимиты выполнения и состояние цикла интента.

/**
 * EN: A bolt of the intent as read from `memory-bank/bolts/<id>/bolt.md`.
 * RU: Болт интента, прочитанный из `memory-bank/bolts/<id>/bolt.md`.
 */
export interface BoltNode {
  readonly id: string;
  readonly intent: string;
  readonly unit: string;
  /** EN: The `type` key, empty when absent. RU: Ключ `type`, пустая строка, если его нет. */
  readonly type: string;
  /** EN: The `status` key, empty when absent. RU: Ключ `status`, пустая строка, если его нет. */
  readonly status: string;
  /** EN: The `current_stage` key, null when absent. RU: Ключ `current_stage`, null, если его нет. */
  readonly stage: string | null;
  /** EN: `requires_bolts`, de-duplicated, in file order. RU: `requires_bolts` без повторов, в порядке файла. */
  readonly requires: readonly string[];
  /** EN: `enables_bolts`, in file order. RU: `enables_bolts` в порядке файла. */
  readonly enables: readonly string[];
  /** EN: `owned_paths`; empty when the key is missing or the list is empty. RU: `owned_paths`; пусто, если ключа нет или список пуст. */
  readonly ownedPaths: readonly string[];
  /** EN: Notes found while reading, for example `duplicate-requires:<id>`. RU: Заметки, найденные при чтении, например `duplicate-requires:<id>`. */
  readonly notes: readonly string[];
}

/**
 * EN: One bolt in the output of `plan`.
 * RU: Один болт в выводе `plan`.
 */
export interface PlanBolt {
  readonly id: string;
  readonly type: string;
  readonly status: string;
  readonly requires: readonly string[];
  readonly enables: readonly string[];
  readonly integrated: boolean;
}

/**
 * EN: A dependency edge: `to` starts only after `from` is integrated.
 * RU: Ребро зависимости: `to` запускается только после интеграции `from`.
 */
export interface PlanEdge {
  readonly from: string;
  readonly to: string;
}

/**
 * EN: Two bolts of the intent whose `owned_paths` overlap; `patterns[i]` belongs to `bolts[i]`, ids in sorted order.
 * RU: Два болта интента с пересекающимися `owned_paths`; `patterns[i]` принадлежит `bolts[i]`, id в порядке сортировки.
 */
export interface PlanOverlap {
  readonly bolts: readonly [string, string];
  readonly patterns: readonly [string, string];
}

/**
 * EN: Result of `plan`: bolts and edges sorted, waves by longest path with ids sorted inside a wave, sorted notes.
 * RU: Результат `plan`: болты и ребра отсортированы, волны по длиннейшему пути с сортировкой id внутри волны, заметки отсортированы.
 */
export interface Plan {
  readonly bolts: readonly PlanBolt[];
  readonly edges: readonly PlanEdge[];
  readonly waves: readonly (readonly string[])[];
  readonly overlaps: readonly PlanOverlap[];
  readonly notes: readonly string[];
}

/**
 * EN: A bolt that cannot start now with its reasons in the form `<kind>:<detail>`.
 * RU: Болт, который сейчас нельзя запустить, с причинами в форме `<kind>:<detail>`.
 */
export interface BlockedBolt {
  readonly bolt: string;
  readonly reasons: readonly string[];
}

/** EN: Backend preference. RU: Предпочтение исполнителя. */
export type BackendSetting = "auto" | "orca" | "subagent" | "session";

/** EN: Backend of a run. RU: Исполнитель запуска. */
export type Backend = "orca" | "subagent" | "session";

/**
 * EN: Execution limits of `memory-bank/execution.yaml` (schema `aidlc-execution/v1`).
 * RU: Лимиты выполнения из `memory-bank/execution.yaml` (схема `aidlc-execution/v1`).
 */
export interface ExecutionLimits {
  readonly backend: BackendSetting;
  readonly max_parallel_bolts: number;
  readonly verifiers_per_bolt: number;
  readonly max_parallel_refuters: number;
  readonly min_free_memory_mb: number;
  readonly tests: {
    readonly max_parallel_runs: number;
    readonly max_workers: number;
  };
}

/** EN: Key of a limit, nested keys joined by a dot. RU: Ключ лимита, вложенные ключи соединены точкой. */
export type LimitKey =
  | "backend"
  | "max_parallel_bolts"
  | "verifiers_per_bolt"
  | "max_parallel_refuters"
  | "min_free_memory_mb"
  | "tests.max_parallel_runs"
  | "tests.max_workers";

/** EN: Where the effective value of a limit comes from. RU: Откуда взято действующее значение лимита. */
export type LimitSource = "file" | "default";

/**
 * EN: Limits with the source of every value and the file they were read from.
 * RU: Лимиты с источником каждого значения и файлом, из которого они прочитаны.
 */
export interface LoadedLimits {
  readonly limits: ExecutionLimits;
  readonly sources: Readonly<Record<LimitKey, LimitSource>>;
  readonly file: string;
}

/**
 * EN: The `limits` object of `next` and `state`: every key of `LimitKey` with its value and source.
 * RU: Объект `limits` команд `next` и `state`: каждый ключ `LimitKey` со значением и источником.
 */
export type LimitsReport = Readonly<
  Record<
    LimitKey,
    { readonly value: number | string; readonly source: LimitSource }
  >
>;

/**
 * EN: Result of `next`: `ready` and `running` sorted ids, `blocked` sorted by bolt.
 * RU: Результат `next`: `ready` и `running` - отсортированные id, `blocked` отсортирован по болту.
 */
export interface NextResult {
  readonly ready: readonly string[];
  readonly blocked: readonly BlockedBolt[];
  readonly running: readonly string[];
  readonly limits: LimitsReport;
  readonly notes: readonly string[];
}

/** EN: Recorded status of a run. RU: Записанный статус запуска. */
export type RunStatus =
  "starting" | "running" | "finished" | "failed" | "integrated" | "cleaned";

/**
 * EN: One run of one bolt in `run-state.json`. Timestamps are ISO 8601 UTC with seconds precision
 * EN: (`YYYY-MM-DDTHH:MM:SSZ`).
 * RU: Один запуск одного болта в `run-state.json`. Отметки времени - ISO 8601 UTC с точностью до секунд
 * RU: (`YYYY-MM-DDTHH:MM:SSZ`).
 */
export interface RunEntry {
  readonly bolt: string;
  readonly backend: Backend;
  readonly rule: string;
  readonly model: string;
  readonly effort: string | null;
  readonly worktree: string | null;
  readonly branch: string | null;
  /** EN: Orca dispatch id or subagent agent id; null until set. RU: Id отправки Orca или id субагента; null до установки. */
  readonly handle: string | null;
  readonly status: RunStatus;
  readonly started: string;
  readonly ended: string | null;
  /** EN: Snapshot of the limits at start. RU: Снимок лимитов при запуске. */
  readonly limits: ExecutionLimits;
  /** EN: Notes of the run, for example `limits-ignored`. RU: Заметки запуска, например `limits-ignored`. */
  readonly notes: readonly string[];
  /** EN: Index (0-based) of the run this one resumes. RU: Индекс (с 0) запуска, который продолжает этот. */
  readonly resumes?: number;
}

/**
 * EN: The loop state of an intent, `memory-bank/intents/<intent>/run-state.json`.
 * RU: Состояние цикла интента, `memory-bank/intents/<intent>/run-state.json`.
 */
export interface RunState {
  readonly schema: "aidlc-run-state/v1";
  readonly intent: string;
  readonly runs: readonly RunEntry[];
}

/** EN: Status of a run as reported by `state`. RU: Статус запуска в отчете `state`. */
export type ReportedStatus = RunStatus | "lost" | "unknown";

/**
 * EN: A run as reported by `state`: the recorded entry with its index, the reported status (for a run without `ended`:
 * EN: `running`, `lost` or `unknown`), the resume hint of a lost run, the probe notes and the progress times
 * EN: (`last_commit` of the run branch, `last_phase_change` of the verification state, `last_progress` the later of the
 * EN: two; heartbeats are not progress).
 * RU: Запуск в отчете `state`: записанная запись с индексом, статус в отчете (для запуска без `ended`: `running`, `lost`
 * RU: или `unknown`), подсказка продолжения потерянного запуска, заметки проверки и времена прогресса (`last_commit`
 * RU: ветки запуска, `last_phase_change` состояния проверки, `last_progress` - более позднее из двух; heartbeat не прогресс).
 */
export interface ClassifiedRun extends Omit<RunEntry, "status"> {
  readonly index: number;
  readonly status: ReportedStatus;
  readonly recorded_status: RunStatus;
  readonly resume_hint: string | null;
  readonly probe_notes: readonly string[];
  readonly last_commit: string | null;
  readonly last_phase_change: string | null;
  readonly last_progress: string | null;
}

/** EN: Kind of a cleanup item. RU: Вид элемента очистки. */
export type CleanupKind = "worker" | "worktree" | "branch";

/**
 * EN: A cleanup item: the Orca worker handle, the worktree path or the branch name of a run.
 * RU: Элемент очистки: handle воркера Orca, путь worktree или имя ветки запуска.
 */
export interface CleanupItem {
  readonly bolt: string;
  readonly kind: CleanupKind;
  readonly target: string;
}

/**
 * EN: Why an item is kept: `running` (open run), `unmerged` (branch not merged), `dirty` (uncommitted changes),
 * EN: `checked-out` (branch checked out in a work tree), `worker-alive` (Orca worker could not be stopped and may still run).
 * RU: Почему элемент сохранен: `running` (открытый запуск), `unmerged` (ветка не слита), `dirty` (незакоммиченные
 * RU: изменения), `checked-out` (ветка выбрана в рабочем дереве), `worker-alive` (воркер Orca не удалось остановить, он
 * RU: может еще работать).
 */
export type KeepReason =
  "running" | "unmerged" | "dirty" | "checked-out" | "worker-alive";

/**
 * EN: A kept cleanup item with its reason.
 * RU: Сохраненный элемент очистки с причиной.
 */
export interface KeptItem extends CleanupItem {
  readonly reason: KeepReason;
}

/**
 * EN: Result of `cleanup`: removed items, kept items with reasons, items that were already absent.
 * RU: Результат `cleanup`: удаленные элементы, сохраненные элементы с причинами, уже отсутствовавшие элементы.
 */
export interface CleanupResult {
  readonly removed: readonly CleanupItem[];
  readonly kept: readonly KeptItem[];
  readonly absent: readonly CleanupItem[];
}
