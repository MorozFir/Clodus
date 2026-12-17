// EN: `aidlc-hook pre-tool-use`: write guard and Bash guard over all active bolts (design 6.3, failure policy 6.5).
// RU: `aidlc-hook pre-tool-use`: защита записи и защита Bash по всем активным болтам (дизайн 6.3, политика отказов 6.5).
import {
  checkBash,
  checkDecisions,
  checkLevelShellWrites,
} from "./bash-rules.js";
import { parseCommandLine } from "./shell.js";
import { discoverActive, roleOfAgentTypeAt } from "./active.js";
import { checkAskUserQuestion } from "./ask-user-question.js";
import { checkLocalSettingsAdd } from "./local-settings-rule.js";
import { checkLevelWrite } from "./autonomy-level-guard.js";
import { checkMcpControl } from "./mcp-controls.js";
import { patchTargets } from "./mcp-patch.js";
import { consumeMcpGrant, grantCommand } from "./mcp-grant.js";
import {
  MCP_POLICY_PATH,
  loadMcpPolicy,
  matchesMcpPattern,
} from "./mcp-policy.js";
import { checkRemovalPath, checkWritePath, type Caller } from "./path-rules.js";
import {
  ALLOW,
  WRITE_TOOLS,
  deny,
  type HookDecision,
  type HookInput,
} from "./types.js";
import { isWorkerMarked } from "./worker-markers.js";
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
 * EN: Decision of the `PreToolUse` hook. A worker-marked Bash or write call (`isWorkerMarked`) goes through the worker
 * EN: checks first (`checkWorkerCall`: binding, marker guard, permission profile with escalation), then through the
 * EN: rules below; a worker is never asked, and an internal error of the worker checks denies.
 * RU: Решение хука `PreToolUse`. Вызов Bash или записи с маркером рабочего (`isWorkerMarked`) сначала проходит проверки
 * RU: рабочего (`checkWorkerCall`: привязка, защита маркера, профиль разрешений с эскалацией), затем правила ниже;
 * RU: рабочего никогда не спрашивают, а внутренняя ошибка проверок рабочего запрещает вызов.
 */
export async function preToolUse(
  input: HookInput,
  env: HookEnv,
): Promise<HookDecision> {
  const toolName = input.toolName;
  if (toolName === "Bash" && input.cwd === undefined) {
    return preToolUse({ ...input, cwd: process.cwd() }, env);
  }
  if (toolName === "apply_patch") {
    try {
      const targets = patchTargets(input.toolInput["command"]);
      const cwd = input.cwd ?? process.cwd();
      const root = findWorktreeRoot(cwd);
      for (const target of targets) {
        const decision = await preToolUse(
          {
            ...input,
            cwd,
            toolName: "Write",
            toolInput: { file_path: target.path },
          },
          env,
        );
        if (decision.kind !== "allow") return decision;
        if (root !== null && target.removal) {
          const rel = relativeToRoot(root, cwd, target.path);
          if (rel !== null) {
            for (const view of discoverActive(root, env.stderr)) {
              const removal = checkRemovalPath(view, rel, {
                agentId: input.agentId,
                role: roleOfAgentTypeAt(root, input.agentType),
              });
              if (removal.kind === "deny") return removal;
            }
          }
        }
      }
      return ALLOW;
    } catch (error) {
      return deny(
        `cannot evaluate native patch: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  if (toolName !== undefined && WRITE_TOOLS.includes(toolName)) {
    try {
      const cwd = input.cwd ?? process.cwd();
      // EN: The level files are guarded for every caller, also outside a work tree.
      // RU: Файлы уровня защищены для любого вызывающего, в том числе вне рабочего дерева.
      const level = checkLevelWrite(toolName, input.toolInput, cwd);
      if (level.kind === "deny") return level;
      const root = findWorktreeRoot(cwd);
      const path = targetPath(input);
      if (root !== null && path !== undefined) {
        const control = checkMcpControl(root, cwd, path);
        if (control.kind === "deny") return control;
      }
    } catch (error) {
      return deny(
        `cannot evaluate control write: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  if (toolName?.startsWith("mcp__")) {
    // EN: Keep root discovery, policy loading and evaluation inside the same fail-closed boundary.
    // RU: Поиск корня, загрузка политики и проверка находятся внутри одной границы с запретом при ошибке.
    try {
      const root = input.cwd === undefined ? null : findWorktreeRoot(input.cwd);
      if (root === null) {
        return deny(
          `${toolName}: cannot load ${MCP_POLICY_PATH}: project root is unavailable`,
        );
      }
      const patterns = loadMcpPolicy(root);
      if (patterns.some((pattern) => matchesMcpPattern(toolName, pattern))) {
        return ALLOW;
      }
      // EN: A one-shot grant applies only to the main session: never to a worker or a subagent.
      // RU: Одноразовое разрешение действует только в основной сессии: не для рабочего и не для субагента.
      if (
        !isWorkerMarked(input, env.vars ?? {}) &&
        consumeMcpGrant(root, toolName, env.now())
      ) {
        return ALLOW;
      }
      return deny(
        `${toolName}: not listed in ${MCP_POLICY_PATH}; MCP write is denied; to allow this one call, a human runs in the terminal: !${grantCommand(toolName)}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return deny(
        `${toolName}: cannot evaluate ${MCP_POLICY_PATH}: ${message}`,
      );
    }
  }
  const vars = env.vars ?? {};
  const guarded =
    input.toolName === "Bash" ||
    (input.toolName !== undefined && WRITE_TOOLS.includes(input.toolName));
  if (!guarded || !isWorkerMarked(input, vars)) {
    return baseDecision(input, env);
  }
  // EN: A worker-marked call without `cwd` is checked against the directory of the hook process, never skipped.
  // RU: Вызов с маркером рабочего без `cwd` проверяется по каталогу процесса хука, а не пропускается.
  const located =
    input.cwd === undefined ? { ...input, cwd: process.cwd() } : input;
  return workerDecision(located, env, vars);
}

// EN: Worker checks, then the rules of every caller; without a bolt binding the marker guard follows the rules, so their
// EN: reasons come first.
// RU: Проверки рабочего, затем правила для любого вызывающего; без привязки к болту защита маркера идет после правил,
// RU: чтобы их причины шли первыми.
async function workerDecision(
  input: HookInput,
  env: HookEnv,
  vars: Readonly<Record<string, string | undefined>>,
): Promise<HookDecision> {
  // EN: Loaded lazily: only worker-marked calls pay for the profile rules (latency budget, design 6.5).
  // RU: Загружается лениво: только вызовы с маркером рабочего платят за правила профиля (бюджет задержки, дизайн 6.5).
  let worker: typeof import("./worker-profile.js");
  let checked: Awaited<ReturnType<typeof worker.checkWorkerCall>>;
  try {
    worker = await import("./worker-profile.js");
    checked = await worker.checkWorkerCall(input, {
      vars,
      now: env.now,
      stderr: env.stderr,
      ...(env.lockTimeoutMs === undefined
        ? {}
        : { lockTimeoutMs: env.lockTimeoutMs }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    env.stderr(`aidlc-hook: internal error in pre-tool-use: ${message}\n`);
    return deny(
      `aidlc-hook could not check the worker permission profile (${message}); the call of a worker is denied, escalate through the coordinator (aidlc-run ask)`,
    );
  }
  if (checked.decision !== null) {
    return checked.decision;
  }
  const decision = await baseDecision(input, env);
  const command = input.toolInput["command"];
  if (
    decision.kind !== "allow" ||
    checked.profiled ||
    input.toolName !== "Bash" ||
    typeof command !== "string"
  ) {
    return decision;
  }
  return worker.markerDenial(command) ?? decision;
}

/**
 * EN: Apply bolt-specific write rules after unconditional control protection. Without active bolts unrelated writes remain
 * EN: allowed and Bash still applies the control and git rules. Internal bolt-rule errors deny native writes.
 * RU: Применяем правила записи болта после безусловной защиты файлов управления. Без активных болтов посторонние записи
 * RU: разрешены, а Bash сохраняет правила управления и git. Внутренние ошибки правил болта запрещают нативную запись.
 */
async function baseDecision(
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
  const vars = env.vars ?? {};
  const root = findWorktreeRoot(input.cwd);
  const caller: Caller = {
    agentId: input.agentId,
    role: roleOfAgentTypeAt(root, input.agentType),
  };
  if (root === null) {
    // EN: Outside a work tree only the worker guard and the raise guard apply; a `cd` in the command may enter one.
    // RU: Вне рабочего дерева действуют только защита рабочих и защита от повышения уровня; `cd` в команде может войти в дерево.
    const command = input.toolInput["command"];
    if (!isBash || typeof command !== "string") {
      return ALLOW;
    }
    const level = checkLevelShellWrites(
      command,
      parseCommandLine(command),
      input.cwd,
    );
    return level.kind === "deny"
      ? level
      : await checkDecisions(command, {
          root: null,
          cwd: input.cwd,
          caller,
          vars,
        });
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
  // EN: Control writes were already checked; without an active bolt unrelated native writes are allowed.
  // RU: Файлы управления уже проверены; без активного болта посторонние нативные записи разрешены.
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
