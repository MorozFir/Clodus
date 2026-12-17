// EN: Run state of an intent as the runner sees it: a facade over the loop state of the scheduler
// EN: (`scheduler/state.ts`, the only reader and writer of `memory-bank/intents/<intent>/run-state.json`).
// RU: Состояние запусков намерения в представлении исполнителя: фасад над состоянием цикла планировщика
// RU: (`scheduler/state.ts`, единственного читателя и автора `memory-bank/intents/<intent>/run-state.json`).
import { realpathSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { formatError } from "../shared/errors.js";
import { exec } from "../shared/exec.js";
import {
  RUN_STATE_SCHEMA,
  readRunState,
  runStatePath,
} from "./scheduler/state.js";
import type { RunEntry, RunState } from "./scheduler/types.js";
import { RunRefusedError } from "./types.js";

export { RUN_STATE_SCHEMA, readRunState, runStatePath };
export type { RunEntry, RunState };

/**
 * EN: Active run of a bolt (no `ended`), `undefined` when there is none.
 * RU: Активный запуск болта (без `ended`), `undefined`, если его нет.
 */
export function activeRun(state: RunState, bolt: string): RunEntry | undefined {
  return state.runs.find((run) => run.bolt === bolt && run.ended === null);
}

export interface WorktreeRun {
  // EN: Work tree whose `run-state.json` holds the run (the coordinator root).
  // RU: Рабочее дерево, чей `run-state.json` содержит запуск (корень координатора).
  readonly root: string;
  readonly intent: string;
  readonly run: RunEntry;
}

const realOrSelf = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};

// EN: Work trees of the repository of `cwd` from `git worktree list --porcelain`, the main work tree first. A failing
// EN: command is a `RunRefusedError` naming the class `git failure`, the command and `cwd`.
// RU: Рабочие деревья репозитория `cwd` из `git worktree list --porcelain`, основное рабочее дерево первым. Сбой
// RU: команды - `RunRefusedError` с классом `git failure`, командой и `cwd`.
async function repositoryWorktrees(cwd: string): Promise<string[]> {
  const command = "git worktree list --porcelain";
  const result = await exec(["git", "worktree", "list", "--porcelain"], {
    cwd,
  }).catch((error: unknown) => {
    throw new RunRefusedError(
      `git failure: ${command} in ${cwd} did not run: ${formatError(error)}`,
      { cause: error },
    );
  });
  if (result.status !== 0) {
    const detail =
      result.stderr
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line !== "") ?? "";
    throw new RunRefusedError(
      `git failure: ${command} in ${cwd} exited ${String(result.status)}${detail === "" ? "" : `: ${detail}`}`,
    );
  }
  return result.stdout
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length));
}

// EN: Intent directories under `memory-bank/intents` of a work tree; a work tree without that directory has none.
// RU: Каталоги намерений в `memory-bank/intents` рабочего дерева; у рабочего дерева без этого каталога их нет.
async function intentNames(root: string): Promise<string[]> {
  const intents = join(root, "memory-bank", "intents");
  return readdir(intents, { withFileTypes: true }).then(
    (entries) =>
      entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name),
    (error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return [];
      }
      throw new RunRefusedError(
        `cannot list the intents in ${intents}: ${formatError(error)}`,
        { cause: error },
      );
    },
  );
}

/**
 * EN: The active run whose worktree is `worktree`, looked up in the run states of every work tree of its repository
 * EN: (the main work tree first); `undefined` when no active run names it. Nothing is skipped silently: a failing
 * EN: `git worktree list` rejects with the class `git failure`, the command and the path, and an unreadable or invalid
 * EN: `run-state.json` rejects with the class `bad record` and the file.
 * RU: Активный запуск, worktree которого равен `worktree`, найденный в состояниях запусков всех рабочих деревьев его
 * RU: репозитория (основное рабочее дерево первым); `undefined`, если ни один активный запуск его не называет. Ничего
 * RU: не пропускается молча: сбой `git worktree list` отклоняется с классом `git failure`, командой и путем, а
 * RU: нечитаемый или неверный `run-state.json` - с классом `bad record` и файлом.
 */
export async function findRunOfWorktree(
  worktree: string,
): Promise<WorktreeRun | undefined> {
  const target = realOrSelf(worktree);
  for (const root of await repositoryWorktrees(worktree)) {
    for (const intent of await intentNames(root)) {
      const state = await readRunState(root, intent);
      const run = state.runs.find(
        (entry) =>
          entry.ended === null &&
          entry.worktree !== null &&
          realOrSelf(entry.worktree) === target,
      );
      if (run !== undefined) {
        return { root, intent, run };
      }
    }
  }
  return undefined;
}
