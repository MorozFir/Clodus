// EN: Executor selection and the Orca reachability probe (design 6.1).
// RU: Выбор исполнителя и проверка доступности Orca (дизайн 6.1).
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import type { ClientDescriptor } from "../config/types.js";
import {
  DelegationError,
  type ExecutorChoiceResult,
  type OrcaProbe,
  type SelectInput,
} from "./types.js";

export const NATIVE_MODEL_PATTERNS: Readonly<Record<string, RegExp>> = {
  alias: /^[a-z]+$/,
};

/**
 * EN: Pattern of the model ids a native subagent accepts, or `null` when the client descriptor names no known kind.
 * RU: Шаблон идентификаторов моделей, которые принимает нативный субагент, либо `null`, если вид не задан или неизвестен.
 */
export function nativeModelPattern(profile: ClientDescriptor): RegExp | null {
  const kind = profile.native_model_kind;
  return kind !== undefined && Object.hasOwn(NATIVE_MODEL_PATTERNS, kind)
    ? (NATIVE_MODEL_PATTERNS[kind] ?? null)
    : null;
}

export interface ProbeOptions {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly run?: typeof exec;
}

const PROBE_TIMEOUT_MS = 5000;

type Step =
  | { readonly ok: true; readonly result: Record<string, unknown> }
  | { readonly ok: false; readonly reason: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// EN: Runs one probe command and returns its `result` object or the reason it is not usable.
// RU: Выполняет одну команду проверки и возвращает ее объект `result` либо причину непригодности.
async function probeStep(
  run: typeof exec,
  options: ProbeOptions,
  argv: readonly string[],
): Promise<Step> {
  const label = argv.slice(0, argv.indexOf("--json")).join(" ");
  let output;
  try {
    output = await run(argv, {
      cwd: options.cwd,
      env: options.env,
      timeoutMs: PROBE_TIMEOUT_MS,
    });
  } catch (error) {
    if (error instanceof ExecTimeoutError) {
      return {
        ok: false,
        reason: `${label} timed out after ${String(error.timeoutMs)} ms`,
      };
    }
    if (error instanceof ExecError && error.spawnErrorCode === "ENOENT") {
      return { ok: false, reason: "binary not found" };
    }
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
  if (output.status !== 0) {
    return {
      ok: false,
      reason: `${label} exited ${String(output.status ?? output.signal)}`,
    };
  }
  let data: unknown;
  try {
    data = JSON.parse(output.stdout);
  } catch {
    return { ok: false, reason: `${label} output is not valid JSON` };
  }
  if (!isRecord(data) || data["ok"] !== true || !isRecord(data["result"])) {
    return { ok: false, reason: `${label} answered without ok result` };
  }
  return { ok: true, result: data["result"] };
}

/**
 * EN: Probes `orca status --json` and `orca worktree current --json`; never throws.
 * RU: Проверяет `orca status --json` и `orca worktree current --json`; не бросает исключений.
 */
export async function probeOrca(options: ProbeOptions): Promise<OrcaProbe> {
  const run = options.run ?? exec;
  const unreachable = (reason: string): OrcaProbe => ({
    reachable: false,
    notes: [`orca unreachable: ${reason}`],
  });
  const status = await probeStep(run, options, ["orca", "status", "--json"]);
  if (!status.ok) {
    return unreachable(status.reason);
  }
  const runtime = status.result["runtime"];
  if (!isRecord(runtime) || runtime["reachable"] !== true) {
    return unreachable("runtime not reachable");
  }
  const worktree = await probeStep(run, options, [
    "orca",
    "worktree",
    "current",
    "--json",
  ]);
  if (!worktree.ok) {
    return unreachable(worktree.reason);
  }
  if (!isRecord(worktree.result["worktree"])) {
    return unreachable("orca worktree current returned no worktree");
  }
  return { reachable: true, notes: [] };
}

function recommendation(input: SelectInput): string {
  const { assignment, sessionModel } = input;
  const base = `run stage ${assignment.stage} in the main session on model ${assignment.model} (effort ${assignment.effort})`;
  return sessionModel !== undefined && sessionModel !== assignment.model
    ? `${base}; switch the session model from ${sessionModel} to ${assignment.model}`
    : base;
}

/**
 * EN: Chooses the executor of a stage; a `DelegationError` when none applies.
 * RU: Выбирает исполнителя стадии; `DelegationError`, если ни один не подходит.
 */
export function selectExecutor(input: SelectInput): ExecutorChoiceResult {
  const { assignment, descriptor, probe } = input;
  if (input.interactive || input.sessionModel === assignment.model) {
    return {
      executor: "session",
      spawn: null,
      recommendation: recommendation(input),
    };
  }
  const choice = input.executor ?? "auto";
  if (choice !== "subagent") {
    const hasOrca = descriptor.executor_kinds.includes("orca");
    if (hasOrca && probe?.reachable === true) {
      return { executor: "orca", spawn: null, recommendation: null };
    }
    if (choice === "orca") {
      const reason = hasOrca
        ? (probe?.notes.join("; ") ?? "orca was not probed")
        : `client ${assignment.client} has no orca executor kind`;
      throw new DelegationError(
        `executor orca is chosen for stage ${assignment.stage}, but it cannot run: ${reason}`,
      );
    }
  }
  const pattern = nativeModelPattern(descriptor);
  const subagent = descriptor.executor_kinds.includes("subagent");
  if (subagent && pattern?.test(assignment.model) === true) {
    return {
      executor: "subagent",
      spawn: { model: assignment.model, effort: assignment.client_effort },
      recommendation: null,
    };
  }
  const reason = !subagent
    ? `client ${assignment.client} has no subagent executor kind`
    : pattern === null
      ? `client ${assignment.client} names no native model kind`
      : "the model is not accepted by a native subagent";
  throw new DelegationError(
    `stage ${assignment.stage} cannot be delegated on model ${assignment.model}: ${reason}; an Orca runtime is needed`,
  );
}
