// EN: `aidlc-hook pre-tool-use`: write guard and Bash guard over all active bolts (design 6.3, failure policy 6.5).
// RU: `aidlc-hook pre-tool-use`: защита записи и защита Bash по всем активным болтам (дизайн 6.3, политика отказов 6.5).
import { checkBash, checkDecisions } from "./bash-rules.js";
import { discoverActive } from "./active.js";
import { checkAskUserQuestion } from "./ask-user-question.js";
import { checkLocalSettingsAdd } from "./local-settings-rule.js";
import { checkWritePath, type Caller } from "./path-rules.js";
import {
  ALLOW,
  WRITE_TOOLS,
  deny,
  roleOfAgentType,
  type HookDecision,
  type HookInput,
} from "./types.js";
import { findWorktreeRoot, relativeToRoot } from "./worktree.js";

export interface HookEnv {
  readonly stderr: (text: string) => void;
  readonly now: () => string;
  // EN: Wait for `verification/.lock` in milliseconds (default 3000).
  // RU: Ожидание `verification/.lock` в миллисекундах (по умолчанию 3000).
  readonly lockTimeoutMs?: number;
  // EN: Snapshot of the hook process environment (`AIDLC_ROLE`, ...); filled from `process.env` only in `hook-cli.ts`.
  // RU: Снимок окружения процесса хука (`AIDLC_ROLE`, ...); заполняется из `process.env` только в `hook-cli.ts`.
  readonly vars?: Readonly<Record<string, string | undefined>>;
}

function targetPath(input: HookInput): string | undefined {
  for (const key of ["file_path", "notebook_path"]) {
    const value = input.toolInput[key];
    if (typeof value === "string" && value !== "") {
      return value;
    }
  }
  return undefined;
}

/**
 * EN: Allows or denies a write tool call or a Bash command. With no active verified bolt write tools are always allowed and
 * EN: a Bash command is checked by the git rules only; an internal error with an active bolt denies write tools and allows
 * EN: everything else.
 * RU: Разрешает или запрещает вызов инструмента записи либо команду Bash. Без активного проверяемого болта инструменты записи
 * RU: всегда разрешены, а команда Bash проверяется только правилами git; внутренняя ошибка при активном болте запрещает
 * RU: инструменты записи и разрешает остальное.
 */
export async function preToolUse(
  input: HookInput,
  env: HookEnv,
): Promise<HookDecision> {
  if (input.toolName === "AskUserQuestion") {
    return checkAskUserQuestion(input, env.vars ?? {});
  }
  if (input.toolName === "Agent") {
    const agentRoot =
      input.cwd === undefined ? null : findWorktreeRoot(input.cwd);
    if (agentRoot === null) {
      return ALLOW;
    }
    // EN: An `aidlc-*` role must not run on an unchecked model while a bolt is active, so an internal error denies.
    // RU: Роль `aidlc-*` не должна работать на непроверенной модели при активном болте, поэтому внутренняя ошибка запрещает.
    // EN: The rules are imported lazily: they pull the model modules and YAML loading, which would slow every Write and Bash call (latency budget, design 6.5).
    // RU: Правила импортируются лениво: они тянут модули моделей и загрузку YAML, что замедлило бы каждый вызов Write и Bash (бюджет задержки, дизайн 6.5).
    try {
      const { checkAgentCall } = await import("./agent-rules.js");
      return await checkAgentCall(
        input,
        agentRoot,
        discoverActive(agentRoot, env.stderr),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      env.stderr(`aidlc-hook: internal error in pre-tool-use: ${message}\n`);
      return deny(
        `aidlc-hook could not check the Agent call (${message}); it is denied while a bolt is active`,
      );
    }
  }
  const isWrite =
    input.toolName !== undefined && WRITE_TOOLS.includes(input.toolName);
  const isBash = input.toolName === "Bash";
  if ((!isWrite && !isBash) || input.cwd === undefined) {
    return ALLOW;
  }
  const caller: Caller = {
    agentId: input.agentId,
    role: roleOfAgentType(input.agentType),
  };
  const vars = env.vars ?? {};
  const root = findWorktreeRoot(input.cwd);
  if (root === null) {
    // EN: Outside a work tree only the worker guard and the raise guard apply; a `cd` in the command may enter one.
    // RU: Вне рабочего дерева действуют только защита рабочих и защита от повышения уровня; `cd` в команде может войти в дерево.
    const command = input.toolInput["command"];
    return isBash && typeof command === "string"
      ? await checkDecisions(command, {
          root: null,
          cwd: input.cwd,
          caller,
          vars,
        })
      : ALLOW;
  }
  if (isBash) {
    // EN: The personal settings guard applies with or without an active bolt (plan D2).
    // RU: Защита персональных настроек действует при активном болте и без него (план D2).
    const command = input.toolInput["command"];
    if (typeof command === "string") {
      const decision = checkLocalSettingsAdd(command, {
        root,
        cwd: input.cwd,
      });
      if (decision.kind === "deny") {
        return decision;
      }
    }
  }
  const views = discoverActive(root, env.stderr);
  // EN: Without an active bolt only the Bash guard runs (git rules); write tools are not guarded.
  // RU: Без активного болта работает только защита Bash (правила git); инструменты записи не охраняются.
  if (views.length === 0 && !isBash) {
    return ALLOW;
  }
  try {
    if (isWrite) {
      const path = targetPath(input);
      const rel =
        path === undefined ? null : relativeToRoot(root, input.cwd, path);
      if (rel === null) {
        return ALLOW;
      }
      for (const view of views) {
        const decision = checkWritePath(view, rel, caller);
        if (decision.kind === "deny") {
          return decision;
        }
      }
      return ALLOW;
    }
    const command = input.toolInput["command"];
    if (typeof command !== "string") {
      return ALLOW;
    }
    return await checkBash(command, {
      root,
      cwd: input.cwd,
      views,
      caller,
      warn: env.stderr,
      vars,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    env.stderr(`aidlc-hook: internal error in pre-tool-use: ${message}\n`);
    return isWrite
      ? deny(
          `aidlc-hook could not evaluate the write rules (${message}); write tools are denied while a verified bolt is active`,
        )
      : ALLOW;
  }
}
