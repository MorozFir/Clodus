// EN: Rule of `aidlc-hook pre-tool-use` for the tool `AskUserQuestion`: workers ask through `aidlc-run ask`.
// RU: Правило `aidlc-hook pre-tool-use` для инструмента `AskUserQuestion`: рабочие спрашивают через `aidlc-run ask`.
import { NotImplementedError } from "../run/questions/types.js";
import type { Decision, HookInput } from "./types.js";

/**
 * EN: Denies `AskUserQuestion` to a worker (`AIDLC_ROLE` set and not `coordinator`, or input with `agent_id`) with a
 * EN: reason that names `aidlc-run ask`; allows it to the coordinator session.
 * RU: Запрещает `AskUserQuestion` рабочему (`AIDLC_ROLE` задан и не равен `coordinator` или вход с `agent_id`) с
 * RU: причиной, называющей `aidlc-run ask`; разрешает его сессии координатора.
 */
export const checkAskUserQuestion: (
  input: HookInput,
  vars: Readonly<Record<string, string | undefined>>,
) => Decision = () => {
  throw new NotImplementedError("checkAskUserQuestion");
};
