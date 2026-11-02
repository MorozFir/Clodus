// EN: Advance rule of a stalled test extension (story verify-loop-deadlock): the loop in `extending-tests` with no lock
// EN: pending, no test amendment pending and no OPEN finding left in the extension work can only move to `reporting`.
// RU: Правило продвижения остановившегося расширения тестов (история verify-loop-deadlock): цикл в `extending-tests`
// RU: без ожидающей блокировки, без ожидающей поправки тестов и без OPEN замечаний в работе расширения может только
// RU: перейти в `reporting`.
import type { Ledger } from "../ledger/types.js";
import { NotImplementedError } from "../tests/go-subtests.js";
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
 * EN: The stall record when the phase is `extending-tests`, no lock is pending, no test amendment is pending and no
 * EN: OPEN finding is left in the extension work (single review round: the selection of the fix pass; legacy snapshot:
 * EN: the load-bearing and repro-required sets); otherwise `null`.
 * RU: Запись об остановке, если фаза `extending-tests`, блокировка не ожидается, поправка тестов не ожидается и в
 * RU: работе расширения не осталось OPEN замечаний (единственный раунд проверки: выборка прохода исправлений; снимок
 * RU: прежнего вида: наборы несущих и требующих repro); иначе `null`.
 */
export function extensionStalled(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _state: LoopState,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _ledger: Ledger,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _conflicts: ConflictsFile,
): ExtensionStall | null {
  throw new NotImplementedError("extensionStalled");
}
