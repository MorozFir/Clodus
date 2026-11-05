// EN: `aidlc-hook stop` and `aidlc-hook session-start` (design 6.5): no silent stop in an automatic phase, and the loop
// EN: state injected into a resumed, cleared or compacted session.
// RU: `aidlc-hook stop` и `aidlc-hook session-start` (дизайн 6.5): без тихой остановки в автоматической фазе и с
// RU: внедрением состояния цикла в возобновленную, очищенную или сжатую сессию.
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { loadBearingSet } from "../gate/ledger/ledger.js";
import { loadOrCreateLedger } from "../gate/ledger/ledger-file.js";
import { nextCommand } from "../gate/loop/phases.js";
import { logEvent } from "../gate/loop/state.js";
import type { LoopState } from "../gate/loop/types.js";
import { readGitBlock } from "../git/state/git-state.js";
import { pendingQuestionsContext } from "../run/questions/pending.js";
import { discoverActive } from "./active.js";
import { isWorker } from "./bash-rules.js";
import type { HookEnv } from "./pre-tool-use.js";
import { mutateState } from "./state-update.js";
import type { StopDecision } from "./subagent-stop.js";
import { AUTOMATIC_PHASES, type HookInput } from "./types.js";
import { findWorktreeRoot } from "./worktree.js";

const ALLOW_STOP: StopDecision = { kind: "allow" };
const STOP_EVENT = "stop-blocked";

// EN: The stop was already blocked since the loop last entered the current phase (a history entry marks it).
// RU: Остановка уже блокировалась с момента последнего входа цикла в текущую фазу (отметка - запись в истории).
function alreadyBlocked(state: LoopState): boolean {
  let entered = -1;
  state.history.forEach((entry, position) => {
    if (entry.to === state.phase) {
      entered = position;
    }
  });
  return state.history
    .slice(entered + 1)
    .some((entry) => entry.event === STOP_EVENT);
}

// EN: Coordinator message of each `aidlc-gate checkpoint --name <name>` that the coordinator records for a worker.
// RU: Сообщение координатору для каждой `aidlc-gate checkpoint --name <name>`, которую координатор записывает за рабочего.
const CHECKPOINT_MESSAGES: Readonly<Record<string, string>> = {
  plan: "CP-A ready",
  tests: "CP-B ready",
  report: "CP-C ready",
};

// EN: The message a worker sends the coordinator to ask for `command`, or `null` when the worker runs the command itself.
// EN: The coordinator runs `aidlc-gate green` (message `run green`) and `aidlc-gate checkpoint --name plan|tests|report`.
// RU: Сообщение, которым рабочий просит координатора выполнить `command`, или `null`, если рабочий запускает команду сам.
// RU: Координатор запускает `aidlc-gate green` (сообщение `run green`) и `aidlc-gate checkpoint --name plan|tests|report`.
function coordinatorMessage(command: string): string | null {
  const words = command.split(/\s+/);
  if (words[0] !== "aidlc-gate") {
    return null;
  }
  switch (words[1]) {
    case "green":
      return "run green";
    case "checkpoint": {
      const at = words.indexOf("--name");
      const name = at < 0 ? undefined : words[at + 1];
      return name === undefined ? null : (CHECKPOINT_MESSAGES[name] ?? null);
    }
    default:
      return null;
  }
}

// EN: Block reason of a stop. A worker whose next command the coordinator runs is told to send the coordinator message
// EN: and wait, without the command itself; every other stop names the next command.
// RU: Причина блокировки остановки. Рабочему, следующую команду которого запускает координатор, предлагается отправить
// RU: координатору сообщение и ждать, без самой команды; любая другая остановка называет следующую команду.
function stopReason(state: LoopState, worker: boolean): string {
  const round = state.round > 0 ? ` (round ${String(state.round)})` : "";
  const command = nextCommand(state) ?? "aidlc-gate status";
  const message = worker ? coordinatorMessage(command) : null;
  const step =
    message === null
      ? `Continue with: ${command}. `
      : `The next step is run by the coordinator: send the coordinator the message '${message}' and wait for its reply. `;
  return (
    `Bolt ${state.bolt} is in phase ${state.phase}${round}, which runs without a human. ` +
    step +
    `To hand over to a human instead run: aidlc-gate escalate --bolt ${state.bolt} --reason <text>.`
  );
}

// EN: The bolt runs in its own bolt worktree, outside the session: the `worktree` of the `git:` block of its `bolt.md`
// EN: resolves to a real path other than the session root. A missing or unreadable record, a block without `worktree`
// EN: or a worktree path that does not resolve means the session executes the bolt itself (false). Read-only.
// RU: Болт выполняется в собственном рабочем дереве болта, вне сессии: `worktree` блока `git:` его `bolt.md`
// RU: разрешается в реальный путь, отличный от корня сессии. Отсутствующая или нечитаемая запись, блок без `worktree`
// RU: или неразрешимый путь рабочего дерева означают, что болт выполняет сама сессия (false). Только чтение.
async function runsElsewhere(
  boltFile: string,
  sessionRoot: string,
): Promise<boolean> {
  let worktree: string | null | undefined;
  try {
    worktree = (await readGitBlock(boltFile))?.["worktree"];
  } catch {
    return false;
  }
  if (worktree === undefined || worktree === null || worktree.trim() === "") {
    return false;
  }
  try {
    const recorded = realpathSync(resolve(sessionRoot, worktree));
    return recorded !== realpathSync(sessionRoot);
  } catch {
    return false;
  }
}

/**
 * EN: Blocks the stop of the main session once per phase entry while an active bolt that the session executes is in an
 * EN: automatic phase. A bolt run in its own bolt worktree (`runsElsewhere`) is skipped without reading its lock or
 * EN: writing its state. A worker session (`isWorker`) is not told to run a command the coordinator runs.
 * RU: Блокирует остановку основной сессии один раз на вход в фазу, пока активный болт, выполняемый сессией, находится в
 * RU: автоматической фазе. Болт, выполняемый в собственном рабочем дереве болта (`runsElsewhere`), пропускается без
 * RU: взятия его блокировки и записи его состояния. Сессии рабочего (`isWorker`) не предлагается команда координатора.
 */
export async function mainStop(
  input: HookInput,
  env: HookEnv,
): Promise<StopDecision> {
  if (input.stopHookActive || input.cwd === undefined) {
    return ALLOW_STOP;
  }
  const root = findWorktreeRoot(input.cwd);
  if (root === null) {
    return ALLOW_STOP;
  }
  const worker = isWorker({ agentId: input.agentId, role: null }, env.vars);
  for (const view of discoverActive(root, env.stderr)) {
    const state = view.state;
    if (
      state === null ||
      !AUTOMATIC_PHASES.includes(state.phase) ||
      alreadyBlocked(state) ||
      (await runsElsewhere(view.paths.boltFile, root))
    ) {
      continue;
    }
    let reason = null as string | null;
    try {
      await mutateState(view, env, (fresh, now) => {
        if (fresh.phase !== state.phase || alreadyBlocked(fresh)) {
          return null;
        }
        reason = stopReason(fresh, worker);
        return logEvent(fresh, now, STOP_EVENT, `phase ${fresh.phase}`);
      });
    } catch (error) {
      env.stderr(
        `aidlc-hook: cannot take the verification lock or write the state of bolt ${view.bolt} (${error instanceof Error ? error.message : String(error)}); the stop is allowed\n`,
      );
      return ALLOW_STOP;
    }
    if (reason !== null) {
      return { kind: "block", reason };
    }
  }
  return ALLOW_STOP;
}

async function openLoadBearing(view: {
  paths: { ledgerPath: string };
  bolt: string;
}): Promise<string> {
  try {
    const ledger = await loadOrCreateLedger(view.paths.ledgerPath, view.bolt);
    return String(loadBearingSet(ledger).length);
  } catch {
    return "unknown (the findings ledger cannot be read)";
  }
}

/**
 * EN: Context for a new, resumed, cleared or compacted session: one block per active bolt, or `null` when none is active.
 * RU: Контекст для новой, возобновленной, очищенной или сжатой сессии: блок на каждый активный болт либо `null`.
 */
export async function sessionStart(
  input: HookInput,
  env: HookEnv,
): Promise<string | null> {
  if (input.cwd === undefined) {
    return null;
  }
  const root = findWorktreeRoot(input.cwd);
  if (root === null) {
    return null;
  }
  const blocks: string[] = [];
  for (const view of discoverActive(root, env.stderr)) {
    const state = view.state;
    if (state === null) {
      continue;
    }
    const lines = [
      `Verified bolt ${state.bolt} is active.`,
      `- phase: ${state.phase} (round ${String(state.round)})`,
      `- open load-bearing findings: ${await openLoadBearing(view)}`,
    ];
    if (state.escalation !== null) {
      lines.push(`- waiting for a human: ${state.escalation.summary}`);
    }
    lines.push(
      `- next step: ${nextCommand(state) ?? "none"}`,
      `- state: memory-bank/bolts/${state.bolt}/verification/ is managed by aidlc-gate; read it, do not edit it by hand`,
    );
    blocks.push(lines.join("\n"));
  }
  const questions = await coordinatorQuestions(input, env, root);
  if (questions !== null) {
    blocks.push(questions);
  }
  return blocks.length === 0 ? null : blocks.join("\n\n");
}

// EN: Pending questions for the coordinator session (read-only); nothing for a worker (`AIDLC_ROLE`) or a role run
// EN: (`agent_id`); a read error is reported and skipped.
// RU: Ожидающие вопросы для сессии координатора (только чтение); ничего для рабочего (`AIDLC_ROLE`) или запуска роли
// RU: (`agent_id`); ошибка чтения сообщается и пропускается.
async function coordinatorQuestions(
  input: HookInput,
  env: HookEnv,
  root: string,
): Promise<string | null> {
  if (isWorker({ agentId: input.agentId, role: null }, env.vars)) {
    return null;
  }
  try {
    return await pendingQuestionsContext(root);
  } catch (error) {
    env.stderr(
      `aidlc-hook: cannot read the pending questions (${error instanceof Error ? error.message : String(error)})\n`,
    );
    return null;
  }
}
