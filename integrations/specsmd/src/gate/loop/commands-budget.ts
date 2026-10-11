// EN: Handler of `aidlc-gate budget`: raises the round limits of a running bolt (stub, implemented later).
// RU: Обработчик `aidlc-gate budget`: увеличивает лимиты раундов запущенного болта (заглушка, реализуется позже).
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import type { Clock } from "./context.js";

// EN: Sentinel accepted by the red gate as a valid failure of an unimplemented body.
// RU: Сентинел, который красные ворота принимают как допустимое падение нереализованного тела.
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`NotImplementedError: ${what}`);
    this.name = "NotImplementedError";
  }
}

export function runBudget(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  return Promise.reject(
    new NotImplementedError(`runBudget(${typeof cmd}, ${typeof clock})`),
  );
}
