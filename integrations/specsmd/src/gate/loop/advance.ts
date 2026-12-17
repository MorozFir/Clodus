// EN: Advance rule of a stalled test extension (story verify-loop-deadlock): the loop in `extending-tests` with no lock
// EN: pending, no test amendment pending and no OPEN finding left in the extension work can only move to `reporting`.
// RU: Правило продвижения остановившегося расширения тестов (история verify-loop-deadlock): цикл в `extending-tests`
// RU: без ожидающей блокировки, без ожидающей поправки тестов и без OPEN замечаний в работе расширения может только
// RU: перейти в `reporting`.
import { loadOrCreateLedger } from "../ledger/ledger-file.js";
import type { Ledger } from "../ledger/types.js";
import { fixPassSelection, inFixPass } from "./commands-fix-pass.js";
import { pendingAmendment, readConflicts } from "./conflicts.js";
import { workSets } from "./decide.js";
import type { BoltPaths } from "./paths.js";
import type { ConflictsFile, LoopState } from "./types.js";

/**
 * EN: Why the extension is stalled and the command that advances the loop
 * EN: (`aidlc-gate phase --bolt <id> --set reporting`).
 * RU: Почему расширение остановилось, и команда, продвигающая цикл (`aidlc-gate phase --bolt <id> --set reporting`).
 */
export interface ExtensionStall {
  readonly reason: string;
  readonly command: string;
}

/**
 * EN: The command that moves a stalled extension of `bolt` to `reporting`.
 * RU: Команда, переводящая остановившееся расширение болта `bolt` в `reporting`.
 */
export function advanceCommand(bolt: string): string {
  return `aidlc-gate phase --bolt ${bolt} --set reporting`;
}

/**
 * EN: Ids of the OPEN findings of the extension work, in ledger order. Single review round (fix pass): the findings of
 * EN: the fix pass selection that are OPEN. Legacy snapshot: the load-bearing and repro-required sets of the ledger,
 * EN: widened by every stored selection for a fix round, as in the decision step.
 * RU: Идентификаторы OPEN замечаний работы расширения в порядке журнала. Единственный раунд проверки (проход
 * RU: исправлений): OPEN замечания выборки прохода. Снимок прежнего вида: наборы несущих и требующих repro замечаний
 * RU: журнала, расширенные каждой сохраненной выборкой раунда исправлений, как на шаге решения.
 */
export function openExtensionWork(state: LoopState, ledger: Ledger): string[] {
  if (inFixPass(state)) {
    const selected = new Set(fixPassSelection(state));
    return ledger.findings
      .filter(
        (finding) => finding.status === "OPEN" && selected.has(finding.id),
      )
      .map((finding) => finding.id);
  }
  const sets = workSets(
    ledger,
    (state.selected_for_fix ?? []).flatMap((item) => item.findings),
  );
  const work = new Set(
    [...sets.loadBearing, ...sets.reproRequired].map((finding) => finding.id),
  );
  return ledger.findings
    .filter((finding) => work.has(finding.id))
    .map((finding) => finding.id);
}

/**
 * EN: What still holds the extension in `extending-tests` (pending lock, pending test amendment, open findings of the
 * EN: extension work), as text; empty when nothing does. The phase itself is not checked.
 * RU: Что еще удерживает расширение в `extending-tests` (ожидающая блокировка, ожидающая поправка тестов, открытые
 * RU: замечания работы расширения), в виде текста; пусто, если ничего. Сама фаза не проверяется.
 */
export function extensionHolds(
  state: LoopState,
  ledger: Ledger,
  conflicts: ConflictsFile,
): string[] {
  const holds: string[] = [];
  const bolt = `--bolt ${state.bolt}`;
  if (state.lock_pending) {
    holds.push(
      `the passed red gate waits for the lock: run aidlc-gate lock ${bolt}`,
    );
  }
  const amendment = pendingAmendment(conflicts);
  if (amendment !== null) {
    holds.push(
      `the test amendment of conflict ${amendment.conflict} is not locked: run aidlc-gate lock ${bolt}`,
    );
  }
  const open = openExtensionWork(state, ledger);
  if (open.length > 0) {
    holds.push(
      `open finding ${open.join(", ")} of the extension work: add its repro test and run aidlc-gate red ${bolt} --findings, or settle it at a human checkpoint`,
    );
  }
  return holds;
}

/**
 * EN: The stall record when the phase is `extending-tests`, no lock is pending, no test amendment is pending and no
 * EN: OPEN finding is left in the extension work (single review round: the selection of the fix pass; legacy snapshot:
 * EN: the load-bearing and repro-required sets); otherwise `null`.
 * RU: Запись об остановке, если фаза `extending-tests`, блокировка не ожидается, поправка тестов не ожидается и в
 * RU: работе расширения не осталось OPEN замечаний (единственный раунд проверки: выборка прохода исправлений; снимок
 * RU: прежнего вида: наборы несущих и требующих repro); иначе `null`.
 */
export function extensionStalled(
  state: LoopState,
  ledger: Ledger,
  conflicts: ConflictsFile,
): ExtensionStall | null {
  if (state.phase !== "extending-tests") {
    return null;
  }
  if (extensionHolds(state, ledger, conflicts).length > 0) {
    return null;
  }
  return {
    reason: `no open finding is left in the extension work of round ${String(state.round)} and no lock or test amendment is pending`,
    command: advanceCommand(state.bolt),
  };
}

/**
 * EN: `extensionStalled` with the ledger and the conflicts read from disk; outside `extending-tests` nothing is read.
 * RU: `extensionStalled` с журналом и конфликтами, прочитанными с диска; вне `extending-tests` ничего не читается.
 */
export async function readExtensionStall(
  paths: BoltPaths,
  state: LoopState,
): Promise<ExtensionStall | null> {
  if (state.phase !== "extending-tests") {
    return null;
  }
  const ledger = await loadOrCreateLedger(paths.ledgerPath, state.bolt);
  const conflicts = await readConflicts(paths.conflictsPath, state.bolt);
  return extensionStalled(state, ledger, conflicts);
}
