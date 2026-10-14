/* eslint-disable @typescript-eslint/no-unused-vars -- stub until implemented / заглушка до реализации */
// EN: Rules of the `Agent` tool call: the model and effort of an `aidlc-*` role follow the resolved assignment.
// RU: Правила вызова инструмента `Agent`: модель и усилие роли `aidlc-*` следуют разрешенному назначению.
import { resolveForCommand } from "../models/cli/resolve.js";
import { NotImplementedError } from "../models/delegate/types.js";
import type { GuardView } from "./active.js";
import type { HookDecision, HookInput } from "./types.js";

/**
 * EN: Allows, completes (`updatedInput`) or denies an `Agent` call of an `aidlc-*` role while a bolt is active.
 * RU: Разрешает, дополняет (`updatedInput`) или запрещает вызов `Agent` роли `aidlc-*` при активном болте.
 */
export function checkAgentCall(
  _input: HookInput,
  _root: string,
  _views: readonly GuardView[],
  _resolve: typeof resolveForCommand = resolveForCommand,
): Promise<HookDecision> {
  return Promise.reject(new NotImplementedError("checkAgentCall"));
}
