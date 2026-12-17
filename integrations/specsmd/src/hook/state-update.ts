// EN: The only place where a hook writes `state.json`: a read-change-write cycle under `verification/.lock`, the same lock
// EN: that `aidlc-gate` takes, so a hook never overwrites a concurrent gate command.
// RU: Единственное место, где хук пишет `state.json`: цикл чтение-изменение-запись под `verification/.lock`, той же
// RU: блокировкой, что берет `aidlc-gate`, поэтому хук не перезаписывает параллельную команду ворот.
import { withLock } from "../shared/fs-atomic.js";
import { readLoopState, writeLoopState } from "../gate/loop/state.js";
import type { LoopState } from "../gate/loop/types.js";
import type { GuardView } from "./active.js";
import type { HookEnv } from "./pre-tool-use.js";

const DEFAULT_LOCK_TIMEOUT_MS = 3000;

/**
 * EN: Applies `change` to the freshly read state; a `null` result writes nothing. Throws when the lock cannot be taken in
 * EN: time or the state cannot be read or written.
 * RU: Применяет `change` к только что прочитанному состоянию; результат `null` ничего не пишет. Бросает исключение, если
 * RU: блокировку не удалось взять вовремя или состояние нельзя прочитать или записать.
 */
export async function mutateState(
  view: GuardView,
  env: HookEnv,
  change: (state: LoopState, now: string) => LoopState | null,
): Promise<void> {
  await withLock(
    view.paths.verificationDir,
    async () => {
      const fresh = await readLoopState(view.paths.statePath);
      const next = change(fresh, env.now());
      if (next !== null) {
        await writeLoopState(view.paths.statePath, next);
      }
    },
    { timeoutMs: env.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS },
  );
}
