// EN: Budget facts of a bolt for the budget exception (interpretation 4): round counters of `verification/state.json`
// EN: and the open load-bearing findings of `verification/findings.json`.
// RU: Факты бюджета болта для исключения бюджета (интерпретация 4): счетчики раундов из `verification/state.json` и
// RU: открытые несущие замечания из `verification/findings.json`.
import { stat } from "node:fs/promises";
import { loadBearingSet } from "../gate/ledger/ledger.js";
import { loadOrCreateLedger } from "../gate/ledger/ledger-file.js";
import { boltPaths } from "../gate/loop/paths.js";
import { readLoopState } from "../gate/loop/state.js";
import type { BudgetSnapshot } from "./rules.js";

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

/**
 * EN: Budget snapshot of `bolt` under `root`, or `null` when the bolt has no loop state (the table row applies). An
 * EN: invalid state or ledger raises the error of the gate (exit 4 or 1); a missing ledger counts no finding.
 * RU: Снимок бюджета болта `bolt` внутри `root` либо `null`, если у болта нет состояния цикла (действует строка
 * RU: таблицы). Неверное состояние или журнал вызывают ошибку ворот (код 4 или 1); отсутствующий журнал - ноль замечаний.
 */
export async function readBudgetSnapshot(
  root: string,
  bolt: string,
): Promise<BudgetSnapshot | null> {
  const paths = boltPaths(root, bolt);
  if (!(await exists(paths.statePath))) {
    return null;
  }
  const state = await readLoopState(paths.statePath);
  const ledger = await loadOrCreateLedger(paths.ledgerPath, bolt);
  return {
    round: state.round,
    maxRounds: state.config.loop.max_rounds,
    extraRoundsUsed: state.extra_rounds_used,
    maxExtraRounds: state.config.loop.max_extra_rounds,
    openLoadBearing: loadBearingSet(ledger).length,
  };
}
