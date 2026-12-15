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

// EN: The next command that only the coordinator runs in an automatic phase: a worker asks for it with `run green`.
// RU: Следующая команда, которую в автоматической фазе запускает только координатор: рабочий просит ее сообщением `run green`.
const COORDINATOR_GREEN = /^aidlc-gate green(\s|$)/;

// EN: Block reason of a stop. A worker whose next command the coordinator runs is told to send the coordinator message
// EN: and wait, without the command itself; every other stop names the next command.
// RU: Причина блокировки остановки. Рабочему, следующую команду которого запускает координатор, предлагается отправить
// RU: координатору сообщение и ждать, без самой команды; любая другая остановка называет следующую команду.
function stopReason(state: LoopState, worker: boolean): string {
  const round = state.round > 0 ? ` (round ${String(state.round)})` : "";
  const command = nextCommand(state) ?? "aidlc-gate status";
  const step =
    worker && COORDINATOR_GREEN.test(command)
      ? "The next step is run by the coordinator: send the coordinator the message 'run green' and wait for its reply. "
      : `Continue with: ${command}. `;
  return (
    `Bolt ${state.bolt} is in phase ${state.phase}${round}, which runs without a human. ` +
    step +
    `To hand over to a human instead run: aidlc-gate escalate --bolt ${state.bolt} --reason <text>.`
  );
}

// EN: Prefix of the branch that `aidlc-git bolt start --isolated` creates for a bolt worktree.
// RU: Префикс ветки, которую `aidlc-git bolt start --isolated` создает для рабочего дерева болта.
const BOLT_BRANCH_PREFIX = "bolt/";

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const isMissingFile = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException | null)?.code === "ENOENT";

// EN: Real path of the root of the session: `CLAUDE_PROJECT_DIR` of the hook environment, or the work tree root of the
// EN: hook cwd when it is not set or does not resolve. The cwd alone does not identify the session: a coordinator may
// EN: stop while its cwd lies in a bolt worktree.
// RU: Реальный путь корня сессии: `CLAUDE_PROJECT_DIR` окружения хука либо корень рабочего дерева cwd хука, если он не
// RU: задан или не разрешается. Один cwd не определяет сессию: координатор может остановиться, когда его cwd лежит в
// RU: рабочем дереве болта.
function sessionRootOf(env: HookEnv, cwdRoot: string): string {
  const projectDir = env.vars?.["CLAUDE_PROJECT_DIR"];
  if (projectDir === undefined || projectDir.trim() === "") {
    return cwdRoot;
  }
  try {
    return realpathSync(resolve(projectDir));
  } catch (error) {
    env.stderr(
      `aidlc-hook: the session root ${projectDir} cannot be resolved (${messageOf(error)}); the work tree root of the cwd is used\n`,
    );
    return cwdRoot;
  }
}

// EN: The bolt is isolated and runs outside the session: the `git:` block of its `bolt.md` records a branch with the
// EN: prefix `bolt/` and a worktree whose real path differs from the session root. A missing record, a block without
// EN: such a branch or without `worktree` means the session executes the bolt itself (false). An unreadable record or a
// EN: path that does not resolve is reported with one stderr line and also gives false. Read-only.
// RU: Болт изолирован и выполняется вне сессии: блок `git:` его `bolt.md` записывает ветку с префиксом `bolt/` и рабочее
// RU: дерево, реальный путь которого отличается от корня сессии. Отсутствующая запись, блок без такой ветки или без
// RU: `worktree` означают, что болт выполняет сама сессия (false). Нечитаемая запись или неразрешимый путь сообщаются
// RU: одной строкой в stderr и тоже дают false. Только чтение.
async function runsElsewhere(
  boltFile: string,
  sessionRoot: string,
  stderr: (text: string) => void,
): Promise<boolean> {
  let block: Awaited<ReturnType<typeof readGitBlock>>;
  try {
    block = await readGitBlock(boltFile);
  } catch (error) {
    if (!isMissingFile(error)) {
      stderr(
        `aidlc-hook: the bolt record ${boltFile} cannot be read (${messageOf(error)}); the bolt is treated as run by this session\n`,
      );
    }
    return false;
  }
  const branch = block?.["branch"];
  const worktree = block?.["worktree"];
  if (
    typeof branch !== "string" ||
    !branch.startsWith(BOLT_BRANCH_PREFIX) ||
    typeof worktree !== "string" ||
    worktree.trim() === ""
  ) {
    return false;
  }
  try {
    const recorded = realpathSync(resolve(sessionRoot, worktree));
    return recorded !== realpathSync(sessionRoot);
  } catch (error) {
    stderr(
      `aidlc-hook: the isolation of the bolt record ${boltFile} cannot be checked (${messageOf(error)}); the bolt is treated as run by this session\n`,
    );
    return false;
  }
}

/**
 * EN: Blocks the stop of the main session once per phase entry while an active bolt that the session executes is in an
 * EN: automatic phase. For a coordinator session (no worker marker) a bolt run in its own bolt worktree
 * EN: (`runsElsewhere`, judged against the session root, not the cwd) is skipped without taking its lock or writing its
 * EN: state. A worker session (`isWorker`) executes the bolt of its worktree, so it is still blocked, but it is not told
 * EN: to run a command the coordinator runs.
 * RU: Блокирует остановку основной сессии один раз на вход в фазу, пока активный болт, выполняемый сессией, находится в
 * RU: автоматической фазе. Для сессии координатора (без метки рабочего) болт, выполняемый в собственном рабочем дереве
 * RU: болта (`runsElsewhere`, по корню сессии, а не по cwd), пропускается без взятия его блокировки и записи его
 * RU: состояния. Сессия рабочего (`isWorker`) выполняет болт своего рабочего дерева, поэтому по-прежнему блокируется,
 * RU: но ей не предлагается команда координатора.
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
  const sessionRoot = worker ? root : sessionRootOf(env, root);
  for (const view of discoverActive(root, env.stderr)) {
    const state = view.state;
    if (
      state === null ||
      !AUTOMATIC_PHASES.includes(state.phase) ||
      alreadyBlocked(state) ||
      (!worker &&
        (await runsElsewhere(view.paths.boltFile, sessionRoot, env.stderr)))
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
