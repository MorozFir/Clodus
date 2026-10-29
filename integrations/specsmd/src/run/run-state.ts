// EN: Run state of an intent as the runner sees it: a facade over the loop state of the scheduler
// EN: (`scheduler/state.ts`, the only reader and writer of `memory-bank/intents/<intent>/run-state.json`).
// RU: Состояние запусков намерения в представлении исполнителя: фасад над состоянием цикла планировщика
// RU: (`scheduler/state.ts`, единственного читателя и автора `memory-bank/intents/<intent>/run-state.json`).
import { realpathSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { exec } from "../shared/exec.js";
import {
  RUN_STATE_SCHEMA,
  readRunState,
  runStatePath,
} from "./scheduler/state.js";
import type { RunEntry, RunState } from "./scheduler/types.js";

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

// EN: Work trees of the repository of `cwd` from `git worktree list --porcelain`, the main work tree first.
// RU: Рабочие деревья репозитория `cwd` из `git worktree list --porcelain`, основное рабочее дерево первым.
async function repositoryWorktrees(cwd: string): Promise<string[]> {
  const result = await exec(["git", "worktree", "list", "--porcelain"], {
    cwd,
  });
  if (result.status !== 0) {
    return [];
  }
  return result.stdout
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length));
}

/**
 * EN: The active run whose worktree is `worktree`, looked up in the run states of every work tree of its repository
 * EN: (the main work tree first); `undefined` when no active run names it. Unreadable run states are skipped.
 * RU: Активный запуск, worktree которого равен `worktree`, найденный в состояниях запусков всех рабочих деревьев его
 * RU: репозитория (основное рабочее дерево первым); `undefined`, если ни один активный запуск его не называет.
 * RU: Нечитаемые состояния запусков пропускаются.
 */
export async function findRunOfWorktree(
  worktree: string,
): Promise<WorktreeRun | undefined> {
  const target = realOrSelf(worktree);
  for (const root of await repositoryWorktrees(worktree)) {
    const intents = join(root, "memory-bank", "intents");
    let names: string[];
    try {
      names = await readdir(intents);
    } catch {
      continue;
    }
    for (const intent of names) {
      let state: RunState;
      try {
        state = await readRunState(root, intent);
      } catch {
        continue;
      }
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
