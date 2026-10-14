// EN: Availability probe: one minimal client call per candidate model; only status and exit code are kept.
// RU: Проверка доступности: один минимальный вызов клиента на кандидата; сохраняются только статус и код завершения.
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import type { ProbeResult } from "./types.js";

export const PROBE_TIMEOUT_MS = 60_000;
export const MODEL_PLACEHOLDER = "{model}";

// EN: Output of a probe is discarded; the limit only stops a runaway process.
// RU: Вывод проверки отбрасывается; предел лишь останавливает неуправляемый процесс.
const PROBE_MAX_BUFFER_BYTES = 1_048_576;

/**
 * EN: The probe command with the id substituted inside the elements that hold the placeholder.
 * RU: Команда проверки с подстановкой идентификатора внутри элементов с шаблоном.
 */
export function probeArgv(command: readonly string[], id: string): string[] {
  return command.map((element) => element.split(MODEL_PLACEHOLDER).join(id));
}

const failed = (
  id: string,
  reason: NonNullable<ProbeResult["reason"]>,
  exitCode: number | null = null,
): ProbeResult => ({ id, status: "failed", exit_code: exitCode, reason });

// EN: One probe call; the text of its output is never read into the result.
// RU: Один вызов проверки; текст его вывода никогда не попадает в результат.
async function probeOne(
  command: readonly string[],
  id: string,
  cwd: string,
): Promise<ProbeResult> {
  try {
    const result = await exec(probeArgv(command, id), {
      cwd,
      timeoutMs: PROBE_TIMEOUT_MS,
      maxBufferBytes: PROBE_MAX_BUFFER_BYTES,
    });
    if (result.status === 0) {
      return { id, status: "ok", exit_code: 0 };
    }
    return result.status === null
      ? failed(id, "signal")
      : failed(id, "exit", result.status);
  } catch (error) {
    if (error instanceof ExecTimeoutError) {
      return failed(id, "timeout");
    }
    if (error instanceof ExecError) {
      if (error.code === "exec-output-limit") {
        return failed(id, "output-limit");
      }
      return failed(
        id,
        error.spawnErrorCode === "ENOENT" ? "not-installed" : "spawn-error",
      );
    }
    throw error;
  }
}

/**
 * EN: Probes the ids one after another; never throws for a failed probe.
 * RU: Проверяет идентификаторы последовательно; неудачная проверка не бросает исключение.
 */
export async function probeModels(
  command: readonly string[],
  ids: readonly string[],
  options: { cwd: string },
): Promise<ProbeResult[]> {
  const results: ProbeResult[] = [];
  for (const id of ids) {
    results.push(await probeOne(command, id, options.cwd));
  }
  return results;
}

/**
 * EN: The value recorded in `models.<id>.probe`.
 * RU: Значение, записываемое в `models.<id>.probe`.
 */
export function probeValue(result: ProbeResult): string {
  if (result.status !== "failed") {
    return result.status;
  }
  return result.reason === "exit" && result.exit_code !== null
    ? `failed:${String(result.exit_code)}`
    : `failed:${result.reason ?? "exit"}`;
}
