// EN: Rule of `aidlc-hook pre-tool-use` for the tool `AskUserQuestion`: workers ask through `aidlc-run ask`.
// RU: Правило `aidlc-hook pre-tool-use` для инструмента `AskUserQuestion`: рабочие спрашивают через `aidlc-run ask`.
import { isWorker } from "./bash-rules.js";
import { ALLOW, deny, type Decision, type HookInput } from "./types.js";

const REASON =
  "AskUserQuestion is not available to a worker or a subagent: no human watches this session. " +
  "Ask the coordinator instead with: aidlc-run ask --intent <intent> --bolt <bolt> --stage <stage> " +
  "--kind <kind> --question <text> --option <a> --option <b> --recommendation <a> " +
  "(the answer comes back through the bridge of this run).";

/**
 * EN: Denies `AskUserQuestion` to a worker (`AIDLC_ROLE` set and not `coordinator`, or input with `agent_id`) with a
 * EN: reason that names `aidlc-run ask`; allows it to the coordinator session.
 * RU: Запрещает `AskUserQuestion` рабочему (`AIDLC_ROLE` задан и не равен `coordinator` или вход с `agent_id`) с
 * RU: причиной, называющей `aidlc-run ask`; разрешает его сессии координатора.
 */
export function checkAskUserQuestion(
  input: HookInput,
  vars: Readonly<Record<string, string | undefined>>,
): Decision {
  return isWorker({ agentId: input.agentId, role: null }, vars)
    ? deny(REASON)
    : ALLOW;
}
