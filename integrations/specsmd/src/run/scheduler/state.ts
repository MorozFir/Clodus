// EN: Loop state of an intent: `memory-bank/intents/<intent>/run-state.json` (schema `aidlc-run-state/v1`), every write
// EN: atomic (`writeAtomic`) under the lock directory `runStateLockDir` (`withLock`); restart classification of runs.
// RU: Состояние цикла интента: `memory-bank/intents/<intent>/run-state.json` (схема `aidlc-run-state/v1`), каждая запись
// RU: атомарна (`writeAtomic`) под каталогом блокировки `runStateLockDir` (`withLock`); классификация запусков после
// RU: перезапуска.
import { mkdir, readFile, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { LockTimeoutError } from "../../shared/errors.js";
import { withLock, writeAtomic } from "../../shared/fs-atomic.js";
import { ConfigError, NamedLockTimeoutError, RefusalError } from "./errors.js";
import type { SchedulerPorts } from "./ports.js";
import type {
  Backend,
  BoltNode,
  ClassifiedRun,
  ExecutionLimits,
  RunEntry,
  RunState,
  RunStatus,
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

const STATE_FILE = "run-state.json";
const IDENTIFIER = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HANDLE = /^[A-Za-z0-9][A-Za-z0-9._:@/-]*$/;
const BACKENDS: readonly Backend[] = ["orca", "subagent", "session"];
const STATUSES: readonly RunStatus[] = [
  "starting",
  "running",
  "finished",
  "failed",
  "integrated",
  "cleaned",
];

/**
 * EN: True when `handle` is an acceptable worker handle (it starts with a letter or a digit, so it is never an option).
 * RU: True, если `handle` - допустимый handle рабочего (он начинается с буквы или цифры, поэтому не бывает опцией).
 */
export function isValidHandle(handle: string): boolean {
  return HANDLE.test(handle);
}

const relativeStatePath = (intent: string): string =>
  `memory-bank/intents/${intent}/${STATE_FILE}`;

/**
 * EN: Path of `run-state.json` of an intent.
 * RU: Путь `run-state.json` интента.
 */
export function runStatePath(root: string, intent: string): string {
  return join(root, "memory-bank", "intents", intent, STATE_FILE);
}

/**
 * EN: Lock directory of the loop state of an intent, held through `withLock` of `src/shared/fs-atomic.ts`. Its name
 * EN: (`.run-lock`, listed in `.gitignore`) does not contain the state file name, so the atomic write leaves no other
 * EN: `run-state*` entry in the intent directory.
 * RU: Каталог блокировки состояния цикла интента, удерживаемый через `withLock` из `src/shared/fs-atomic.ts`. Его имя
 * RU: (`.run-lock`, указано в `.gitignore`) не содержит имени файла состояния, поэтому атомарная запись не оставляет
 * RU: других записей `run-state*` в каталоге интента.
 */
export function runStateLockDir(root: string, intent: string): string {
  return join(root, "memory-bank", "intents", intent, ".run-lock");
}

// EN: A run state whose content is not a valid record of the schema: the class `bad record`, then the file and the
// EN: position or key (exit 5).
// RU: Состояние запусков, содержимое которого не является корректной записью схемы: класс `bad record`, затем файл и
// RU: позиция или ключ (код 5).
const badRecord = (
  message: string,
  options: { readonly cause?: unknown } = {},
): ConfigError => new ConfigError(`bad record: ${message}`, options);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const stringOrNull = (value: unknown): value is string | null =>
  value === null || typeof value === "string";

// EN: A run entry checked field by field; the message names the file and the position.
// RU: Запись запуска, проверенная по полям; сообщение называет файл и позицию.
function parseRun(value: unknown, index: number, file: string): RunEntry {
  const where = `${file}: runs[${String(index)}]`;
  if (!isRecord(value)) {
    throw badRecord(`${where} must be an object`);
  }
  const bad = (key: string, expected: string): never => {
    throw badRecord(`${where}.${key} must be ${expected}`);
  };
  const { bolt, backend, rule, model, effort, worktree, branch, handle } =
    value;
  const { status, started, ended, limits, notes, resumes } = value;
  if (typeof bolt !== "string" || !IDENTIFIER.test(bolt)) {
    bad("bolt", "a kebab-case bolt id");
  }
  if (typeof backend !== "string" || !BACKENDS.includes(backend as Backend)) {
    bad("backend", "orca|subagent|session");
  }
  if (typeof rule !== "string") {
    bad("rule", "a string");
  }
  if (typeof model !== "string") {
    bad("model", "a string");
  }
  if (!stringOrNull(effort)) {
    bad("effort", "a string or null");
  }
  if (!stringOrNull(worktree)) {
    bad("worktree", "a string or null");
  }
  if (!stringOrNull(branch)) {
    bad("branch", "a string or null");
  }
  if (!stringOrNull(handle)) {
    bad("handle", "a string or null");
  }
  if (typeof status !== "string" || !STATUSES.includes(status as RunStatus)) {
    bad("status", STATUSES.join("|"));
  }
  if (typeof started !== "string") {
    bad("started", "a timestamp string");
  }
  if (!stringOrNull(ended)) {
    bad("ended", "a timestamp string or null");
  }
  if (!isRecord(limits) || !isRecord(limits["tests"])) {
    bad("limits", "the limits snapshot object");
  }
  if (
    !Array.isArray(notes) ||
    !notes.every((note) => typeof note === "string")
  ) {
    bad("notes", "a list of strings");
  }
  if (
    resumes !== undefined &&
    (typeof resumes !== "number" || !Number.isInteger(resumes) || resumes < 0)
  ) {
    bad("resumes", "a non-negative integer");
  }
  return {
    bolt: bolt as string,
    backend: backend as Backend,
    rule: rule as string,
    model: model as string,
    effort: effort as string | null,
    worktree: worktree as string | null,
    branch: branch as string | null,
    handle: handle as string | null,
    status: status as RunStatus,
    started: started as string,
    ended: ended as string | null,
    limits: limits as ExecutionLimits,
    notes: notes as string[],
    ...(resumes === undefined ? {} : { resumes: resumes as number }),
  };
}

/**
 * EN: The loop state; a missing file is an empty state; invalid JSON or an invalid shape is a `ConfigError` (exit 5)
 * EN: whose message starts with the class `bad record` and names the file.
 * RU: Состояние цикла; отсутствующий файл - пустое состояние; неверный JSON или неверная форма - `ConfigError` (код 5),
 * RU: сообщение которой начинается с класса `bad record` и называет файл.
 */
export async function readRunState(
  root: string,
  intent: string,
): Promise<RunState> {
  const file = relativeStatePath(intent);
  let text: string;
  try {
    text = await readFile(runStatePath(root, intent), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { schema: RUN_STATE_SCHEMA, intent, runs: [] };
    }
    throw new ConfigError(
      `${file}: cannot be read: ${error instanceof Error ? error.message : "unreadable"}`,
      { cause: error },
    );
  }
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch (error) {
    throw badRecord(`${file}: invalid JSON`, { cause: error });
  }
  if (!isRecord(document)) {
    throw badRecord(`${file}: the document must be an object`);
  }
  if (document["schema"] !== RUN_STATE_SCHEMA) {
    throw badRecord(`${file}: schema must be ${RUN_STATE_SCHEMA}`);
  }
  if (document["intent"] !== intent) {
    throw badRecord(`${file}: intent must be ${intent}`);
  }
  const runs = document["runs"];
  if (!Array.isArray(runs)) {
    throw badRecord(`${file}: runs must be a list`);
  }
  return {
    schema: RUN_STATE_SCHEMA,
    intent,
    runs: runs.map((run, index) => parseRun(run, index, file)),
  };
}

const timestamp = (options: StateOptions | undefined): string =>
  (options?.now?.() ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");

interface Change<T> {
  readonly runs: RunEntry[];
  readonly value: T;
}

// EN: Reads the state under the lock, applies `change` and writes the result atomically; the file is untouched when
// EN: `change` or the read throws. A lock held for longer than the timeout is a `NamedLockTimeoutError` naming the class
// EN: `lock timeout` and the lock directory.
// RU: Читает состояние под блокировкой, применяет `change` и атомарно записывает результат; файл не меняется, если
// RU: `change` или чтение бросает исключение. Блокировка, занятая дольше тайм-аута, - `NamedLockTimeoutError` с классом
// RU: `lock timeout` и каталогом блокировки.
async function update<T>(
  root: string,
  intent: string,
  options: StateOptions | undefined,
  change: (state: RunState) => Change<T> | Promise<Change<T>>,
): Promise<T> {
  const lockDir = runStateLockDir(root, intent);
  return withLock(
    lockDir,
    async () => {
      const state = await readRunState(root, intent);
      const { runs, value } = await change(state);
      const next: RunState = { schema: RUN_STATE_SCHEMA, intent, runs };
      const path = runStatePath(root, intent);
      await mkdir(dirname(path), { recursive: true });
      await writeAtomic(path, `${JSON.stringify(next, null, 2)}\n`);
      return value;
    },
    options?.lockTimeoutMs === undefined
      ? {}
      : { timeoutMs: options.lockTimeoutMs },
  ).catch((error: unknown) => {
    throw error instanceof LockTimeoutError
      ? new NamedLockTimeoutError(
          `the run-state lock of intent ${intent}`,
          lockDir,
          error,
        )
      : error;
  });
}

// EN: Index of the latest run of `bolt` when it has no `ended`, else a refusal.
// RU: Индекс последнего запуска `bolt`, если у него нет `ended`, иначе отказ.
function openRunIndex(state: RunState, bolt: string): number {
  for (let index = state.runs.length - 1; index >= 0; index -= 1) {
    if (state.runs[index]?.bolt === bolt) {
      if (state.runs[index]?.ended === null) {
        return index;
      }
      break;
    }
  }
  throw new RefusalError(
    `bolt ${bolt} has no run without ended in ${relativeStatePath(state.intent)}`,
  );
}

// EN: Index of the latest run of `bolt` (open or ended), else a refusal.
// RU: Индекс последнего запуска `bolt` (открытого или завершенного), иначе отказ.
function latestRunIndex(state: RunState, bolt: string): number {
  for (let index = state.runs.length - 1; index >= 0; index -= 1) {
    if (state.runs[index]?.bolt === bolt) {
      return index;
    }
  }
  throw new RefusalError(
    `bolt ${bolt} has no run in ${relativeStatePath(state.intent)}`,
  );
}

/**
 * EN: Admission of a new run under the run-state lock: given the state read under the lock, it returns the run to
 * EN: record or throws the refusal; nothing is written when it throws.
 * RU: Допуск нового запуска под блокировкой состояния запусков: получив состояние, прочитанное под блокировкой, он
 * RU: возвращает запуск для записи или бросает отказ; при исключении ничего не записывается.
 */
export type AdmitUnderLock = (state: RunState) => Promise<NewRun>;

/**
 * EN: Appends a run with status `starting`, `handle: null`, `started` now and `ended: null`. When `run` is an admission
 * EN: callback, the admission and the append are one critical section under the run-state lock, so concurrent starts
 * EN: see each other's runs and never exceed a limit.
 * RU: Добавляет запуск со статусом `starting`, `handle: null`, `started` - сейчас и `ended: null`. Если `run` - функция
 * RU: допуска, допуск и добавление образуют одну критическую секцию под блокировкой состояния запусков, поэтому
 * RU: одновременные запуски видят запуски друг друга и никогда не превышают лимит.
 */
export function recordRun(
  root: string,
  intent: string,
  given: NewRun | AdmitUnderLock,
  options?: StateOptions,
): Promise<RecordedRun> {
  return update(root, intent, options, async (state) => {
    const run = typeof given === "function" ? await given(state) : given;
    const entry: RunEntry = {
      bolt: run.bolt,
      backend: run.backend,
      rule: run.rule,
      model: run.model,
      effort: run.effort,
      worktree: run.worktree,
      branch: run.branch,
      handle: null,
      status: "starting",
      started: timestamp(options),
      ended: null,
      limits: run.limits,
      notes: [...(run.notes ?? [])],
    };
    return {
      runs: [...state.runs, entry],
      value: { index: state.runs.length, run: entry },
    };
  });
}

/**
 * EN: Sets the handle of the latest run of `bolt` and its status `running`; refusal (exit 3) when the bolt has no run
 * EN: without `ended`.
 * RU: Устанавливает handle последнего запуска `bolt` и статус `running`; отказ (код 3), если у болта нет запуска без
 * RU: `ended`.
 */
export function setHandle(
  root: string,
  intent: string,
  bolt: string,
  handle: string,
  options?: StateOptions,
): Promise<RecordedRun> {
  if (!HANDLE.test(handle)) {
    return Promise.reject(
      new RefusalError(`invalid handle ${JSON.stringify(handle)}`),
    );
  }
  return update(root, intent, options, (state) => {
    const index = openRunIndex(state, bolt);
    const entry: RunEntry = {
      ...(state.runs[index] as RunEntry),
      handle,
      status: "running",
    };
    const runs = [...state.runs];
    runs[index] = entry;
    return { runs, value: { index, run: entry } };
  });
}

/**
 * EN: Ends the latest run of `bolt` with `finished` or `failed` and `ended` now; refusal (exit 3) when the bolt has no
 * EN: run without `ended`.
 * RU: Завершает последний запуск `bolt` статусом `finished` или `failed` и `ended` - сейчас; отказ (код 3), если у болта
 * RU: нет запуска без `ended`.
 */
export function markFinished(
  root: string,
  intent: string,
  bolt: string,
  outcome: "finished" | "failed",
  options?: StateOptions,
): Promise<RecordedRun> {
  return update(root, intent, options, (state) => {
    const index = openRunIndex(state, bolt);
    const entry: RunEntry = {
      ...(state.runs[index] as RunEntry),
      status: outcome,
      ended: timestamp(options),
    };
    const runs = [...state.runs];
    runs[index] = entry;
    return { runs, value: { index, run: entry } };
  });
}

/**
 * EN: Sets the status `integrated` on the latest run of `bolt` when it is `finished` (its bolt branch is merged into the
 * EN: topic branch); refusal (exit 3) when the bolt has no run or its latest run has another status.
 * RU: Устанавливает статус `integrated` последнему запуску `bolt`, если он `finished` (ветка болта слита в ветку topic);
 * RU: отказ (код 3), если у болта нет запуска или у его последнего запуска другой статус.
 */
export function markIntegrated(
  root: string,
  intent: string,
  bolt: string,
  options?: StateOptions,
): Promise<RecordedRun> {
  return update(root, intent, options, (state) => {
    const index = latestRunIndex(state, bolt);
    const last = state.runs[index];
    if (last?.status !== "finished") {
      throw new RefusalError(
        `bolt ${bolt} has no finished run to mark integrated in ${relativeStatePath(intent)}`,
      );
    }
    const entry: RunEntry = { ...last, status: "integrated" };
    const runs = [...state.runs];
    runs[index] = entry;
    return { runs, value: { index, run: entry } };
  });
}

/**
 * EN: Records the worktree and the branch the git step created for the latest run of `bolt` without `ended`; refusal
 * EN: (exit 3) when the bolt has no run without `ended`.
 * RU: Записывает worktree и ветку, созданные шагом git, в последний запуск `bolt` без `ended`; отказ (код 3), если у
 * RU: болта нет запуска без `ended`.
 */
export function setPlace(
  root: string,
  intent: string,
  bolt: string,
  place: { readonly worktree: string; readonly branch: string },
  options?: StateOptions,
): Promise<RecordedRun> {
  return update(root, intent, options, (state) => {
    const index = openRunIndex(state, bolt);
    const entry: RunEntry = {
      ...(state.runs[index] as RunEntry),
      worktree: place.worktree,
      branch: place.branch,
    };
    const runs = [...state.runs];
    runs[index] = entry;
    return { runs, value: { index, run: entry } };
  });
}

/**
 * EN: Removes the run at `index` when it is the run `starting` of `bolt` with the given `started` time and no `ended`;
 * EN: any other run stays. Used to withdraw a run whose start failed.
 * RU: Удаляет запуск с индексом `index`, если это запуск `starting` болта `bolt` с заданным временем `started` и без
 * RU: `ended`; любой другой запуск остается. Используется, чтобы отозвать запуск, чей старт не удался.
 */
export function removeStartingRun(
  root: string,
  intent: string,
  bolt: string,
  started: string,
  options?: StateOptions,
): Promise<boolean> {
  return update(root, intent, options, (state) => {
    const index = state.runs.findIndex(
      (run) =>
        run.bolt === bolt &&
        run.started === started &&
        run.ended === null &&
        run.status === "starting",
    );
    return {
      runs: state.runs.filter((_, position) => position !== index),
      value: index >= 0,
    };
  });
}

/**
 * EN: Sets the status `cleaned` on the runs with the given indices (used by the cleanup).
 * RU: Устанавливает статус `cleaned` у запусков с заданными индексами (используется очисткой).
 */
export function markCleaned(
  root: string,
  intent: string,
  indices: readonly number[],
  options?: StateOptions,
): Promise<void> {
  return update(root, intent, options, (state) => ({
    runs: state.runs.map((run, index) =>
      indices.includes(index) ? { ...run, status: "cleaned" as const } : run,
    ),
    value: undefined,
  }));
}

/**
 * EN: Appends a run that reuses the worktree and the branch of the latest run of `bolt`, linked by `resumes`; refusal
 * EN: (exit 3) when the bolt has no run or the recorded worktree does not exist. An open run that is resumed is closed
 * EN: as `failed` with `ended` now, so only the new run stays open.
 * RU: Добавляет запуск, повторно использующий worktree и ветку последнего запуска `bolt`, со ссылкой `resumes`; отказ
 * RU: (код 3), если у болта нет запуска или записанного worktree не существует. Открытый продолжаемый запуск
 * RU: закрывается статусом `failed` и `ended` - сейчас, поэтому открытым остается только новый запуск.
 */
export function resumeRun(
  root: string,
  intent: string,
  bolt: string,
  run: ResumeInput,
  options?: StateOptions & {
    readonly pathExists?: (path: string) => Promise<boolean>;
  },
): Promise<RecordedRun> {
  const exists =
    options?.pathExists ??
    (async (path: string): Promise<boolean> => {
      try {
        await stat(path);
        return true;
      } catch {
        return false;
      }
    });
  return update(root, intent, options, async (state) => {
    let previous = -1;
    for (let index = state.runs.length - 1; index >= 0; index -= 1) {
      if (state.runs[index]?.bolt === bolt) {
        previous = index;
        break;
      }
    }
    const last = state.runs[previous];
    if (last === undefined) {
      throw new RefusalError(
        `bolt ${bolt} has no run to resume in ${relativeStatePath(intent)}`,
      );
    }
    if (last.worktree === null || !(await exists(last.worktree))) {
      throw new RefusalError(
        `missing worktree: cannot resume bolt ${bolt}: worktree ${last.worktree ?? "(none recorded)"} does not exist`,
      );
    }
    const entry: RunEntry = {
      bolt,
      backend: run.backend,
      rule: run.rule,
      model: run.model,
      effort: run.effort,
      worktree: last.worktree,
      branch: last.branch,
      handle: null,
      status: "starting",
      started: timestamp(options),
      ended: null,
      limits: run.limits,
      notes: [...(run.notes ?? [])],
      resumes: previous,
    };
    // EN: The resumed run is closed as failed, so it is not reported lost once the new run is in place.
    // RU: Продолжаемый запуск закрывается как failed, чтобы он не сообщался потерянным, когда новый запуск создан.
    const runs = [...state.runs];
    if (last.ended === null) {
      runs[previous] = {
        ...last,
        status: "failed",
        ended: timestamp(options),
        notes: [
          ...last.notes,
          `superseded by resume ${String(state.runs.length)}`,
        ],
      };
    }
    return {
      runs: [...runs, entry],
      value: { index: state.runs.length, run: entry },
    };
  });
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

// EN: A time as `YYYY-MM-DDTHH:MM:SSZ`, null when the text is not a time.
// RU: Время в виде `YYYY-MM-DDTHH:MM:SSZ`, null, если текст не является временем.
function normalizeTime(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const time = Date.parse(value);
  return Number.isNaN(time)
    ? null
    : new Date(time).toISOString().replace(/\.\d{3}Z$/, "Z");
}

// EN: The latest phase change of the verification state of a bolt in its worktree: events other than heartbeats.
// RU: Последняя смена фазы в состоянии проверки болта в его worktree: события, кроме heartbeat.
async function lastPhaseChange(
  worktree: string,
  bolt: string,
): Promise<string | null> {
  let document: unknown;
  try {
    document = JSON.parse(
      await readFile(
        join(
          worktree,
          "memory-bank",
          "bolts",
          bolt,
          "verification",
          "state.json",
        ),
        "utf8",
      ),
    );
  } catch {
    return null;
  }
  const history = isRecord(document) ? document["history"] : undefined;
  if (!Array.isArray(history)) {
    return null;
  }
  let latest: string | null = null;
  for (const event of history) {
    if (!isRecord(event) || event["event"] === "heartbeat") {
      continue;
    }
    const at = normalizeTime(event["at"]);
    if (
      at !== null &&
      (latest === null || Date.parse(at) > Date.parse(latest))
    ) {
      latest = at;
    }
  }
  return latest;
}

const laterOf = (a: string | null, b: string | null): string | null => {
  if (a === null || b === null) {
    return a ?? b;
  }
  return Date.parse(a) >= Date.parse(b) ? a : b;
};

// EN: The resume point named by the hint: the verification status for a verified bolt, the stage otherwise.
// RU: Точка продолжения в подсказке: статус проверки для проверяемого болта, иначе этап.
function resumeHint(bolt: string, node: BoltNode | undefined): string {
  const start = `aidlc-run start ${bolt} --resume`;
  if (node?.type === VERIFIED_TYPE) {
    return `resume point: aidlc-gate status --bolt ${bolt}; restart with ${start}`;
  }
  if (node?.stage !== null && node?.stage !== undefined) {
    return `resume point: stage ${node.stage}; restart with ${start}`;
  }
  return `restart with ${start}`;
}

const VERIFIED_TYPE = "tdd-verified-construction-bolt";

/**
 * EN: Runs as reported after a restart: a run without `ended` on `orca` is `running` when its worker is alive, `lost`
 * EN: when it is dead, `unknown` with probe notes when Orca is unreachable or the handle is not set; on `subagent` and
 * EN: `session` it is `lost`. A lost run has `resume_hint` naming the resume point (`aidlc-gate status --bolt <id>`
 * EN: for a verified bolt, the bolt stage otherwise) and `aidlc-run start <id> --resume`. The file is not changed.
 * RU: Запуски в отчете после перезапуска: запуск без `ended` на `orca` - `running`, если его воркер жив, `lost`, если
 * RU: мертв, `unknown` с заметками проверки, если Orca недоступна или handle не задан; на `subagent` и `session` -
 * RU: `lost`. У потерянного запуска есть `resume_hint` с точкой продолжения (`aidlc-gate status --bolt <id>` для
 * RU: проверяемого болта, иначе этап болта) и `aidlc-run start <id> --resume`. Файл не изменяется.
 */
export async function classifyRuns(
  input: ClassifyInput,
): Promise<ClassifiedRun[]> {
  const nodes = new Map(input.nodes.map((node) => [node.id, node]));
  const result: ClassifiedRun[] = [];
  // EN: Git and file queries run only in worktrees registered in `git worktree list` of the root.
  // RU: Запросы git и чтение файлов выполняются только в worktree, зарегистрированных в `git worktree list` корня.
  let registered: Set<string> | undefined;
  const isRegistered = async (worktree: string): Promise<boolean> => {
    if (registered === undefined) {
      try {
        registered = new Set(
          (await input.ports.git.worktreeList(input.root)).map((entry) =>
            resolve(entry.path),
          ),
        );
      } catch {
        registered = new Set();
      }
    }
    return registered.has(resolve(worktree));
  };
  for (const [index, run] of input.state.runs.entries()) {
    let status: ClassifiedRun["status"] = run.status;
    const probeNotes: string[] = [];
    if (run.ended === null) {
      if (run.backend !== "orca") {
        status = "lost";
        probeNotes.push(`${run.backend} runs end with the coordinator session`);
      } else if (run.handle === null) {
        status = "unknown";
        probeNotes.push("no Orca handle is recorded for the run");
      } else {
        const worker = await input.ports.orcaWorker(run.handle);
        if (worker === "alive") {
          status = "running";
        } else if (worker === "dead") {
          status = "lost";
          probeNotes.push(`Orca worker ${run.handle} is not alive`);
        } else {
          status = "unknown";
          probeNotes.push(`Orca did not answer for worker ${run.handle}`);
        }
      }
    }
    let lastCommit: string | null = null;
    let lastPhase: string | null = null;
    if (
      run.worktree !== null &&
      (await isRegistered(run.worktree)) &&
      (await input.ports.pathExists(run.worktree))
    ) {
      lastCommit = await input.ports.git.lastCommitTime(
        run.worktree,
        run.branch === null ? "HEAD" : `refs/heads/${run.branch}`,
      );
      lastPhase = await lastPhaseChange(run.worktree, run.bolt);
    }
    const { status: recorded, ...rest } = run;
    result.push({
      ...rest,
      index,
      status,
      recorded_status: recorded,
      resume_hint:
        status === "lost" ? resumeHint(run.bolt, nodes.get(run.bolt)) : null,
      probe_notes: probeNotes,
      last_commit: lastCommit,
      last_phase_change: lastPhase,
      last_progress: laterOf(lastCommit, lastPhase),
    });
  }
  return result;
}
