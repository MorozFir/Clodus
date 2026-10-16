// EN: `aidlc-hook subagent-stop`: keeps a verifier or refuter role from finishing without a schema-valid output file
// EN: (design 6.4). The second stop of the same run is allowed and the role is marked `failed` for the round.
// RU: `aidlc-hook subagent-stop`: не дает роли верификатора или рефьютера завершиться без валидного по схеме выходного
// RU: файла (дизайн 6.4). Вторая остановка того же запуска разрешается, роль помечается `failed` для раунда.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  parseJsonText,
  validateReport,
  validateVerdict,
  type ValidationIssue,
} from "../gate/ledger/validate.js";
import { logEvent } from "../gate/loop/state.js";
import type { PendingOutput } from "../gate/loop/types.js";
import { extractTraceability } from "../gate/tests/traceability.js";
import {
  STAGE_OF_AGENT_TYPE,
  captureSubagentUsage,
} from "../models/runs/capture.js";
import { discoverActive, type GuardView } from "./active.js";
import type { HookEnv } from "./pre-tool-use.js";
import { mutateState } from "./state-update.js";
import { roleOfAgentType, type HookInput } from "./types.js";
import { findWorktreeRoot, relativeToRoot } from "./worktree.js";

export type StopDecision =
  | { readonly kind: "allow" }
  | { readonly kind: "block"; readonly reason: string };

const ALLOW_STOP: StopDecision = { kind: "allow" };
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

const describeIssues = (issues: readonly ValidationIssue[]): string =>
  issues
    .slice(0, 5)
    .map((issue) => `${issue.path || "/"} ${issue.message}`)
    .join("; ");

// EN: The output a run is expected to write: registered by `aidlc-gate expect`, else derived from role and round (verifier
// EN: roles in `verifying` only; a refuter output depends on a finding and a lens, so it cannot be derived).
// RU: Выходной файл, который должен записать запуск: зарегистрирован `aidlc-gate expect` либо выведен из роли и раунда
// RU: (только роли верификаторов в `verifying`; вывод рефьютера зависит от замечания и линзы, его нельзя вывести).
function expectation(
  view: GuardView,
  agentId: string,
  role: PendingOutput["role"],
): PendingOutput | null {
  const state = view.state;
  if (state === null) {
    return null;
  }
  const registered = Object.hasOwn(state.pending_outputs, agentId)
    ? state.pending_outputs[agentId]
    : undefined;
  if (registered !== undefined) {
    return registered.role === role ? registered : null;
  }
  if (role === "refuter" || state.phase !== "verifying") {
    return null;
  }
  return {
    role,
    round: state.round,
    output: `memory-bank/bolts/${view.bolt}/verification/round-${String(state.round)}/${role}.json`,
    hook_blocks: 0,
    status: "pending",
  };
}

function criteriaOf(view: GuardView): string[] | undefined {
  try {
    return Object.keys(
      extractTraceability(readFileSync(view.paths.testPlanPath, "utf8"))
        .criteria,
    ).sort();
  } catch {
    return undefined;
  }
}

// EN: Why the output is not acceptable, or `null` when `aidlc-gate ingest`/`tally` would accept it.
// RU: Почему выходной файл не принимается, либо `null`, если `aidlc-gate ingest`/`tally` его примут.
function outputProblem(
  root: string,
  view: GuardView,
  entry: PendingOutput,
): string | null {
  const dir = `memory-bank/bolts/${view.bolt}/verification/`;
  const rel = relativeToRoot(root, root, entry.output);
  if (rel === null || !rel.startsWith(dir)) {
    return `${entry.output}: the registered output lies outside ${dir}`;
  }
  let text: string;
  try {
    text = readFileSync(join(root, rel), "utf8");
  } catch {
    return `${rel}: file is missing`;
  }
  let raw: unknown;
  try {
    raw = parseJsonText(text, rel);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  if (entry.role === "refuter") {
    const verdict = validateVerdict(raw, {
      bolt: view.bolt,
      round: entry.round,
    });
    if (!verdict.ok) {
      return `${rel}: ${describeIssues(verdict.issues)}`;
    }
    if (
      entry.finding !== undefined &&
      verdict.value.finding !== entry.finding
    ) {
      return `${rel}: finding ${verdict.value.finding} is not the registered finding ${entry.finding}`;
    }
    if (entry.lens !== undefined && verdict.value.lens !== entry.lens) {
      return `${rel}: lens ${verdict.value.lens} is not the registered lens ${entry.lens}`;
    }
    return null;
  }
  const criteria = criteriaOf(view);
  const result = validateReport(raw, {
    bolt: view.bolt,
    round: entry.round,
    ...(criteria === undefined ? {} : { criteria }),
    readFile: (path) => {
      try {
        return readFileSync(join(root, path), "utf8");
      } catch {
        return undefined;
      }
    },
  });
  if (!result.ok) {
    return `${rel}: ${describeIssues(result.issues)}`;
  }
  const report = result.value;
  if (report.role !== entry.role) {
    return `${rel}: role ${report.role} is not ${entry.role}`;
  }
  const state = view.state;
  if (state !== null) {
    if (report.base_commit !== state.base_commit) {
      return `${rel}: base_commit ${report.base_commit} is not ${state.base_commit}`;
    }
    const tree = state.last_green?.reviewed_tree ?? null;
    if (tree !== null && report.reviewed_tree !== tree) {
      return `${rel}: reviewed_tree ${report.reviewed_tree} is not the tree of the last green gate ${tree}`;
    }
  }
  return null;
}

// EN: The decision and whether the stop marked the role `failed` (the second stop without a valid output).
// RU: Решение и признак того, что остановка пометила роль как `failed` (вторая остановка без валидного вывода).
interface StopOutcome {
  readonly decision: StopDecision;
  readonly failed: boolean;
}

const PLAIN_ALLOW: StopOutcome = { decision: ALLOW_STOP, failed: false };

async function decideStop(
  input: HookInput,
  env: HookEnv,
): Promise<StopOutcome> {
  const role = roleOfAgentType(input.agentType);
  const agentId = input.agentId;
  if (
    role === null ||
    agentId === undefined ||
    !RUN_ID.test(agentId) ||
    input.cwd === undefined
  ) {
    return PLAIN_ALLOW;
  }
  const root = findWorktreeRoot(input.cwd);
  if (root === null) {
    return PLAIN_ALLOW;
  }
  for (const view of discoverActive(root, env.stderr)) {
    const entry = expectation(view, agentId, role);
    if (entry === null) {
      continue;
    }
    const problem = outputProblem(root, view, entry);
    if (problem === null) {
      return PLAIN_ALLOW;
    }
    let decision: StopDecision = ALLOW_STOP;
    try {
      await mutateState(view, env, (state, now) => {
        const current = Object.hasOwn(state.pending_outputs, agentId)
          ? state.pending_outputs[agentId]
          : undefined;
        const base = current ?? entry;
        const second = input.stopHookActive || base.hook_blocks >= 1;
        const updated: PendingOutput = {
          ...base,
          hook_blocks: base.hook_blocks + 1,
          status: second ? "failed" : base.status,
        };
        decision = second
          ? ALLOW_STOP
          : {
              kind: "block",
              reason: `Write the ${role} output before finishing: expected ${entry.output}. ${problem}. The file must follow its published schema; stopping again without a valid file marks the ${role} role as failed for round ${String(entry.round)}.`,
            };
        return logEvent(
          {
            ...state,
            pending_outputs: { ...state.pending_outputs, [agentId]: updated },
          },
          now,
          "verifier-output",
          `${role} ${agentId}: ${second ? "failed" : "blocked"}`,
        );
      });
    } catch (error) {
      env.stderr(
        `aidlc-hook: cannot take the verification lock or write the state of ${agentId} (${error instanceof Error ? error.message : String(error)}); the stop is allowed to avoid a loop\n`,
      );
      return PLAIN_ALLOW;
    }
    return { decision, failed: decision.kind === "allow" };
  }
  return PLAIN_ALLOW;
}

// EN: Records the run of an allowed stop of an `aidlc-*` subagent in the log of the first active bolt; errors go to stderr.
// RU: Записывает запуск разрешенной остановки субагента `aidlc-*` в журнал первого активного болта; ошибки идут в stderr.
async function captureUsage(
  input: HookInput,
  env: HookEnv,
  failed: boolean,
): Promise<void> {
  const agentType = input.agentType;
  if (
    agentType === undefined ||
    !Object.hasOwn(STAGE_OF_AGENT_TYPE, agentType) ||
    input.cwd === undefined
  ) {
    return;
  }
  try {
    const root = findWorktreeRoot(input.cwd);
    const view =
      root === null ? undefined : discoverActive(root, () => undefined)[0];
    if (root === null || view === undefined) {
      return;
    }
    await captureSubagentUsage({
      root,
      bolt: view.bolt,
      agentType,
      ...(input.agentId === undefined ? {} : { agentId: input.agentId }),
      ...(input.agentTranscriptPath === undefined
        ? {}
        : { transcriptPath: input.agentTranscriptPath }),
      outcome: failed ? "failed" : "completed",
      now: env.now,
    });
  } catch (error) {
    env.stderr(
      `aidlc-hook: cannot record the usage of ${agentType} (${error instanceof Error ? error.message : String(error)})\n`,
    );
  }
}

/**
 * EN: Blocks the first stop of a verifier or refuter run whose output is missing or invalid; allows every other stop.
 * EN: An allowed stop of an `aidlc-*` subagent also appends its run record (usage) to the log of the first active bolt.
 * RU: Блокирует первую остановку запуска верификатора или рефьютера с отсутствующим или невалидным выходным файлом;
 * RU: остальные остановки разрешает. Разрешенная остановка субагента `aidlc-*` также дописывает запись запуска (расход)
 * RU: в журнал первого активного болта.
 */
export async function subagentStop(
  input: HookInput,
  env: HookEnv,
): Promise<StopDecision> {
  const { decision, failed } = await decideStop(input, env);
  if (decision.kind === "allow") {
    await captureUsage(input, env, failed);
  }
  return decision;
}
