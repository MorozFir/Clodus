// EN: Single predicate of decision kind `push-mr` shared by the hook rule `human-only` and `aidlc-run decide-allowed`:
// EN: `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm` are delegated to the
// EN: main session of an intent at level `autonomous` whose target branch is allowed; every other push-mr command stays
// EN: with the human.
// RU: Единый предикат вида решения `push-mr`, общий для правила хука `human-only` и `aidlc-run decide-allowed`:
// RU: `aidlc-git publish --intent <id> --confirm` и `aidlc-git pr merge --intent <id> --confirm` делегируются основной
// RU: сессии намерения уровня `autonomous` с допустимой целевой веткой; любая другая команда push-mr остается за человеком.
import { NotImplementedError } from "../metrics/types.js";

/**
 * EN: Who runs the command: the main session, a process under a worker `AIDLC_ROLE`, or a role run (`agentId`).
 * RU: Кто выполняет команду: основная сессия, процесс под ролью рабочего `AIDLC_ROLE` или запуск роли (`agentId`).
 */
export type PublishCaller = "main" | "worker" | "role";

/**
 * EN: One invocation of a push-mr tool: the tool and its arguments after the launcher words.
 * RU: Один вызов инструмента push-mr: инструмент и его аргументы после слов запуска.
 */
export interface PublishInvocation {
  readonly tool: "aidlc-git" | "git" | "gh" | "glab";
  readonly args: readonly string[];
}

/**
 * EN: Names of the seven push-mr commands.
 * RU: Имена семи команд push-mr.
 */
export type PushMrCommand =
  | "aidlc-git publish --confirm"
  | "aidlc-git pr merge --confirm"
  | "git push"
  | "gh pr create"
  | "gh pr merge"
  | "glab mr create"
  | "glab mr merge";

/**
 * EN: Input of `decidePublish`: repository root, caller and the invocation.
 * RU: Вход `decidePublish`: корень репозитория, вызывающий и вызов.
 */
export interface PublishRequest {
  readonly root: string;
  readonly caller: PublishCaller;
  readonly invocation: PublishInvocation;
}

/**
 * EN: Outcome: `allowed` for a delegated command, `rule` of the decision table, `reason` naming why.
 * RU: Результат: `allowed` для делегированной команды, `rule` таблицы решений, `reason` с причиной.
 */
export interface PublishDecision {
  readonly allowed: boolean;
  readonly rule: string;
  readonly reason: string;
}

/**
 * EN: Name of the push-mr command of an invocation, or `null` when the invocation is not a push-mr command.
 * RU: Имя команды push-mr вызова либо `null`, если вызов не является командой push-mr.
 */
export function classifyPublishInvocation(
  invocation: PublishInvocation,
): PushMrCommand | null {
  void invocation;
  throw new NotImplementedError("classifyPublishInvocation");
}

/**
 * EN: Decision on a push-mr invocation; fails closed on an unreadable level, target or `memory-bank/git.yaml`.
 * RU: Решение по вызову push-mr; при нечитаемом уровне, цели или `memory-bank/git.yaml` - отказ.
 */
export function decidePublish(
  request: PublishRequest,
): Promise<PublishDecision> {
  void request;
  return Promise.reject(new NotImplementedError("decidePublish"));
}
