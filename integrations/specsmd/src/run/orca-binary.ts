// EN: The single Orca binary resolver and the Orca probe of `aidlc-run start`.
// RU: Единственное разрешение программы Orca и проверка Orca для `aidlc-run start`.
import { ExecError, ExecTimeoutError } from "../shared/errors.js";
import { exec as defaultExec } from "../shared/exec.js";
import { isWorkerRole } from "../gate/loop/worker-role.js";
import { type Env, type OrcaProbeResult, type RunExec } from "./types.js";

// EN: Timeout of one probe step in milliseconds.
// RU: Тайм-аут одного шага проверки в миллисекундах.
export const PROBE_TIMEOUT_MS = 5000;

// EN: Note of a probe whose caller is an Orca worker.
// RU: Примечание проверки, вызывающий которой - рабочий Orca.
export const WORKER_CALLER_NOTE = "orca unavailable: caller is an Orca worker";

const nonEmpty = (value: string | undefined): string | null => {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
};

/**
 * EN: Orca binary of the session, by the rule of the orchestration skill (`~/.agents/skills/orchestration/SKILL.md`,
 * EN: "Orca CLI binary"): the trimmed `ORCA_CLI_COMMAND` when non-empty (one executable, never split); else `orca-dev`
 * EN: when `ORCA_DEV_REPO_ROOT` is non-empty; else on Linux `orca` inside an Orca terminal (`ORCA_TERMINAL_HANDLE`
 * EN: non-empty) and `orca-ide` outside it, because a bare `orca` there is the screen reader; else `orca`. Every Orca
 * EN: call of the toolkit takes its program from this function.
 * RU: Программа Orca для сессии по правилу навыка оркестрации (`~/.agents/skills/orchestration/SKILL.md`, «Orca CLI
 * RU: binary»): обрезанный `ORCA_CLI_COMMAND`, если он непуст (одна программа, без разбиения); иначе `orca-dev`, если
 * RU: `ORCA_DEV_REPO_ROOT` непуст; иначе на Linux `orca` внутри терминала Orca (`ORCA_TERMINAL_HANDLE` непуст) и
 * RU: `orca-ide` вне его, потому что голый `orca` там - экранный диктор; иначе `orca`. Каждый вызов Orca в
 * RU: инструментарии берет программу из этой функции.
 */
export function resolveOrcaBinary(
  env: Env,
  platform: NodeJS.Platform = process.platform,
): string {
  const command = nonEmpty(env["ORCA_CLI_COMMAND"]);
  if (command !== null) {
    return command;
  }
  if (nonEmpty(env["ORCA_DEV_REPO_ROOT"]) !== null) {
    return "orca-dev";
  }
  if (platform === "linux") {
    return nonEmpty(env["ORCA_TERMINAL_HANDLE"]) === null ? "orca-ide" : "orca";
  }
  return "orca";
}

export interface ProbeOptions {
  readonly env: Env;
  readonly platform?: NodeJS.Platform;
  readonly cwd?: string;
  readonly exec?: RunExec;
}

type Step =
  | { readonly ok: true; readonly result: Record<string, unknown> }
  | { readonly ok: false; readonly reason: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// EN: Runs one probe command and returns its `result` object or the reason it is not usable.
// RU: Выполняет одну команду проверки и возвращает ее объект `result` либо причину непригодности.
async function probeStep(
  options: ProbeOptions,
  argv: readonly string[],
): Promise<Step> {
  const run = options.exec ?? defaultExec;
  const binary = argv[0] ?? "";
  const label = argv.slice(0, argv.indexOf("--json")).join(" ");
  let output;
  try {
    output = await run(argv, {
      ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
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
      return { ok: false, reason: `${binary} not found` };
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
    return { ok: false, reason: `${label} answered without an ok result` };
  }
  return { ok: true, result: data["result"] };
}

/**
 * EN: Probes the resolved Orca binary once and never throws: a caller with a worker `AIDLC_ROLE` makes Orca unavailable
 * EN: without a call; otherwise `<binary> status --json` must answer a reachable runtime, and inside an Orca terminal
 * EN: `<binary> orchestration check --terminal <handle> --peek --json` must name no `dispatchId` (a live dispatch
 * EN: means the caller is an Orca worker). A failure of the binary is reported and no other binary is tried.
 * RU: Один раз проверяет разрешенную программу Orca и не бросает исключений: вызывающий со значением рабочего в
 * RU: `AIDLC_ROLE` делает Orca недоступным без вызова; иначе `<binary> status --json` должен ответить доступной средой,
 * RU: а внутри терминала Orca `<binary> orchestration check --terminal <handle> --peek --json` не должен называть
 * RU: `dispatchId` (живая рассылка означает, что вызывающий - рабочий Orca). Сбой программы сообщается, другие
 * RU: программы не пробуются.
 */
export async function probeOrca(
  options: ProbeOptions,
): Promise<OrcaProbeResult> {
  const binary = resolveOrcaBinary(options.env, options.platform);
  const result = (
    reachable: boolean,
    callerIsWorker: boolean,
    notes: readonly string[],
  ): OrcaProbeResult => ({ binary, reachable, callerIsWorker, notes });
  if (isWorkerRole(options.env)) {
    return result(false, true, [WORKER_CALLER_NOTE]);
  }
  const status = await probeStep(options, [binary, "status", "--json"]);
  if (!status.ok) {
    return result(false, false, [`orca unreachable: ${status.reason}`]);
  }
  const runtime = status.result["runtime"];
  if (!isRecord(runtime) || runtime["reachable"] !== true) {
    return result(false, false, ["orca unreachable: runtime is not reachable"]);
  }
  const handle = nonEmpty(options.env["ORCA_TERMINAL_HANDLE"]);
  if (handle === null) {
    return result(true, false, []);
  }
  const peek = await probeStep(options, [
    binary,
    "orchestration",
    "check",
    "--terminal",
    handle,
    "--peek",
    "--json",
  ]);
  if (!peek.ok) {
    return result(false, false, [
      `orca unavailable: dispatch check failed: ${peek.reason}`,
    ]);
  }
  const dispatch = peek.result["dispatchId"];
  if (typeof dispatch === "string" && dispatch !== "") {
    return result(false, true, [WORKER_CALLER_NOTE]);
  }
  return result(true, false, []);
}
