// EN: Phase machine of the verification loop (design 4.3).
// RU: Автомат фаз цикла проверки (дизайн 4.3).
import { isSingleRound } from "../tests/config.js";
import type { ExtensionStall } from "./advance.js";
import { FINAL_PHASES, PHASES, type LoopState, type Phase } from "./types.js";

export type TransitionOwner =
  | "phase"
  | "red"
  | "lock"
  | "checkpoint"
  | "green"
  | "ingest"
  | "tally"
  | "decide"
  | "escalate"
  | "resume"
  | "conflict"
  | "complete-check"
  | "abort";

// EN: Transitions with their primary command. `awaiting-human` and `aborted` are reachable from every active phase
// EN: (through `escalate`/`abort` or the gate that exhausted its attempts) and are added below.
// RU: Переходы и их основная команда. В `awaiting-human` и `aborted` можно попасть из любой активной фазы
// RU: (через `escalate`/`abort` либо ворота с исчерпанными попытками); они добавляются ниже.
const DIRECT: Partial<Record<Phase, Partial<Record<Phase, TransitionOwner>>>> =
  {
    planning: { "test-authoring": "phase" },
    "test-authoring": { locking: "red" },
    locking: { implementing: "checkpoint", "test-authoring": "checkpoint" },
    // EN: `implementing -> reporting` is the green gate of the fix pass of the single review round.
    // RU: `implementing -> reporting` - зеленые ворота прохода исправлений единственного раунда проверки.
    implementing: { verifying: "green", reporting: "green" },
    verifying: { triaging: "ingest" },
    triaging: { deciding: "tally" },
    deciding: {
      "extending-tests": "decide",
      reporting: "decide",
    },
    // EN: `extending-tests -> reporting`: `phase --set reporting` of a stalled extension (no open finding of the
    // EN: extension work, no lock or test amendment pending); `runPhase` checks the stall.
    // RU: `extending-tests -> reporting`: `phase --set reporting` остановившегося расширения (нет открытых замечаний
    // RU: работы расширения, не ожидаются блокировка и поправка тестов); остановку проверяет `runPhase`.
    "extending-tests": { implementing: "lock", reporting: "phase" },
    // EN: `reporting -> extending-tests`: `resume --extra-round` of a legacy snapshot, `fix-pass` of the single review round.
    // RU: `reporting -> extending-tests`: `resume --extra-round` снимка прежнего вида, `fix-pass` единственного раунда.
    reporting: { complete: "complete-check", "extending-tests": "resume" },
  };

/**
 * EN: The command that performs the transition `from -> to`, or `null` when the transition is not allowed.
 * RU: Команда, выполняющая переход `from -> to`, или `null`, если переход запрещен.
 */
export function transitionOwner(
  from: Phase,
  to: Phase,
): TransitionOwner | null {
  if (FINAL_PHASES.includes(from)) {
    return null;
  }
  if (to === "aborted") {
    return "abort";
  }
  if (to === "awaiting-human") {
    return from === "awaiting-human" ? null : "escalate";
  }
  if (from === "awaiting-human") {
    return PHASES.includes(to) && !FINAL_PHASES.includes(to) ? "resume" : null;
  }
  return DIRECT[from]?.[to] ?? null;
}

/**
 * EN: The command to run next for the current state, or `null` when the bolt is final. `stall` is the result of
 * EN: `extensionStalled` for the state: a stalled `extending-tests` names its advance command.
 * RU: Команда для следующего шага в текущем состоянии или `null`, если болт завершен. `stall` - результат
 * RU: `extensionStalled` для состояния: остановившееся `extending-tests` называет свою команду продвижения.
 */
export function nextCommand(
  state: LoopState,
  stall: ExtensionStall | null = null,
): string | null {
  const base = `aidlc-gate`;
  const bolt = `--bolt ${state.bolt}`;
  switch (state.phase) {
    case "planning":
      return state.checkpoints.plan === undefined
        ? `${base} checkpoint ${bolt} --name plan --approved-by <name>`
        : `${base} phase ${bolt} --set test-authoring`;
    case "test-authoring":
      return `${base} red ${bolt}`;
    case "locking":
      return state.lock_pending
        ? `${base} lock ${bolt}`
        : `${base} checkpoint ${bolt} --name tests --approved-by <name>`;
    case "implementing":
      return `${base} green ${bolt}`;
    case "verifying":
      return `${base} ingest ${bolt} --round ${String(state.round)}`;
    case "triaging":
      return `${base} tally ${bolt} --round ${String(state.round)}`;
    case "deciding":
      return `${base} decide ${bolt}`;
    case "extending-tests":
      if (stall !== null) {
        return stall.command;
      }
      return state.lock_pending
        ? `${base} lock ${bolt}`
        : `${base} red ${bolt} --findings`;
    case "awaiting-human":
      return `${base} resume ${bolt} --approved-by <name>${isSingleRound(state.config.loop) ? "" : " [--extra-round]"} | ${base} finding accept ${bolt} --finding <id> --kind accepted|deferred --rationale <text> --approved-by <name> | ${base} conflict resolve ${bolt} --conflict <id> --as test-wrong|spec-wrong|implementation-wrong --approved-by <name> | ${base} abort ${bolt} --reason <text> --approved-by <name>`;
    case "reporting":
      return state.checkpoints.report === undefined
        ? `${base} checkpoint ${bolt} --name report --approved-by <name>`
        : `${base} complete-check ${bolt}`;
    case "complete":
    case "aborted":
      return null;
  }
}
