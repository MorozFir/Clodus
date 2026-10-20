// EN: Run state of an intent: `memory-bank/intents/<intent>/run-state.json`, schema `aidlc-run-state/v1`, written
// EN: atomically under a lock.
// RU: Состояние запусков намерения: `memory-bank/intents/<intent>/run-state.json`, схема `aidlc-run-state/v1`,
// RU: записывается атомарно под блокировкой.
import { readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { withLock, writeAtomic } from "../shared/fs-atomic.js";
import {
  BACKENDS,
  RunConfigError,
  type Backend,
  type RuleId,
} from "./types.js";

export const RUN_STATE_SCHEMA = "aidlc-run-state/v1";

// EN: Name of the lock directory next to `run-state.json`; it does not start with the state file name, so the atomic
// EN: write leaves no other `run-state*` entry in the intent directory.
// RU: Имя каталога блокировки рядом с `run-state.json`; оно не начинается с имени файла состояния, поэтому атомарная
// RU: запись не оставляет других записей `run-state*` в каталоге намерения.
export const RUN_STATE_LOCK = ".run-lock";

export interface RunEntry {
  readonly bolt: string;
  readonly backend: Backend;
  readonly rule: RuleId;
  readonly status: "starting" | "running";
  readonly worktree: string | null;
  readonly branch: string | null;
  readonly model: string;
  readonly effort: string | null;
  readonly client: string;
  readonly started: string;
  readonly ended: string | null;
  readonly outcome: string | null;
}

export interface RunState {
  readonly schema: typeof RUN_STATE_SCHEMA;
  readonly intent: string;
  readonly runs: readonly RunEntry[];
}

const intentDirectory = (root: string, intent: string): string =>
  join(root, "memory-bank", "intents", intent);

/**
 * EN: Path of `run-state.json` of an intent.
 * RU: Путь `run-state.json` намерения.
 */
export function runStatePath(root: string, intent: string): string {
  return join(intentDirectory(root, intent), "run-state.json");
}

/**
 * EN: Empty run state of an intent.
 * RU: Пустое состояние запусков намерения.
 */
export function emptyRunState(intent: string): RunState {
  return { schema: RUN_STATE_SCHEMA, intent, runs: [] };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const nullableString = (value: unknown): boolean =>
  value === null || typeof value === "string";

function entryProblem(value: unknown, index: number): string | undefined {
  const at = `runs[${String(index)}]`;
  if (!isRecord(value)) {
    return `${at} is not a mapping`;
  }
  for (const key of ["bolt", "rule", "model", "client", "started"]) {
    if (typeof value[key] !== "string" || value[key] === "") {
      return `${at}.${key} is not a non-empty string`;
    }
  }
  if (!(BACKENDS as readonly unknown[]).includes(value["backend"])) {
    return `${at}.backend is not one of ${BACKENDS.join(", ")}`;
  }
  if (value["status"] !== "starting" && value["status"] !== "running") {
    return `${at}.status is not starting or running`;
  }
  for (const key of ["worktree", "branch", "effort", "ended", "outcome"]) {
    if (!nullableString(value[key])) {
      return `${at}.${key} is not a string or null`;
    }
  }
  return undefined;
}

/**
 * EN: Validates a parsed run state; a wrong schema, intent or entry is a `RunConfigError` naming the file.
 * RU: Проверяет разобранное состояние запусков; неверная схема, намерение или запись - `RunConfigError` с именем файла.
 */
export function validateRunState(
  value: unknown,
  intent: string,
  path: string,
): RunState {
  const problem = ((): string | undefined => {
    if (!isRecord(value)) {
      return "the content is not a mapping";
    }
    if (value["schema"] !== RUN_STATE_SCHEMA) {
      return `schema is not ${RUN_STATE_SCHEMA}`;
    }
    if (value["intent"] !== intent) {
      return `intent is not ${intent}`;
    }
    const runs = value["runs"];
    if (!Array.isArray(runs)) {
      return "runs is not a list";
    }
    return runs
      .map((entry, index) => entryProblem(entry, index))
      .find((text) => text !== undefined);
  })();
  if (problem !== undefined) {
    throw new RunConfigError(`run state ${path}: ${problem}`);
  }
  return value as RunState;
}

async function readAt(path: string, intent: string): Promise<RunState> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return emptyRunState(intent);
    }
    throw new RunConfigError(
      `read run state ${path}: ${(error as Error).message}`,
      { cause: error },
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new RunConfigError(
      `run state ${path}: invalid JSON: ${(error as Error).message}`,
      { cause: error },
    );
  }
  return validateRunState(parsed, intent, path);
}

/**
 * EN: Reads the run state; a missing file is an empty state, an unreadable or invalid file is a `RunConfigError`.
 * RU: Читает состояние запусков; отсутствующий файл - пустое состояние, нечитаемый или неверный файл - `RunConfigError`.
 */
export function readRunState(root: string, intent: string): Promise<RunState> {
  return readAt(runStatePath(root, intent), intent);
}

/**
 * EN: Active run of a bolt (no `ended`), `undefined` when there is none.
 * RU: Активный запуск болта (без `ended`), `undefined`, если его нет.
 */
export function activeRun(state: RunState, bolt: string): RunEntry | undefined {
  return state.runs.find((run) => run.bolt === bolt && run.ended === null);
}

/**
 * EN: Changes the run state under the lock and writes it atomically; a state without runs removes the file.
 * RU: Изменяет состояние запусков под блокировкой и записывает его атомарно; состояние без запусков удаляет файл.
 */
export function updateRunState<T>(
  root: string,
  intent: string,
  change: (state: RunState) => { state: RunState; value: T },
): Promise<T> {
  const path = runStatePath(root, intent);
  return withLock(
    join(intentDirectory(root, intent), RUN_STATE_LOCK),
    async () => {
      const current = await readAt(path, intent);
      const { state, value } = change(current);
      const next = validateRunState(state, intent, path);
      if (next.runs.length === 0) {
        await unlink(path).catch((error: unknown) => {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
            throw error;
          }
        });
      } else {
        await writeAtomic(path, `${JSON.stringify(next, null, 2)}\n`);
      }
      return value;
    },
  );
}
