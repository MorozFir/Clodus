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

const ERROR_CLASS = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;

// EN: Class name of the first `error` event of a JSON-lines output, `unknown` when it has no safe name; `null` without
// EN: such an event. Only the class name leaves this function, never other text of the output.
// RU: Имя класса первого события `error` вывода JSON-строк, `unknown`, если безопасного имени нет; `null` без такого
// RU: события. Из функции выходит только имя класса, но не другой текст вывода.
function errorEventClass(stdout: string): string | null {
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.startsWith("{")) {
      continue;
    }
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (typeof event !== "object" || event === null) {
      continue;
    }
    const record = event as Record<string, unknown>;
    if (record["type"] !== "error") {
      continue;
    }
    const error = record["error"];
    const name =
      typeof error === "object" && error !== null
        ? (error as Record<string, unknown>)["name"]
        : undefined;
    return typeof name === "string" && ERROR_CLASS.test(name)
      ? name
      : "unknown";
  }
  return null;
}

// EN: One probe call; the text of its output is never read into the result.
// RU: Один вызов проверки; текст его вывода никогда не попадает в результат.
async function probeOne(
  command: readonly string[],
  id: string,
  cwd: string,
  format?: "json-events",
): Promise<ProbeResult> {
  try {
    const result = await exec(probeArgv(command, id), {
      cwd,
      timeoutMs: PROBE_TIMEOUT_MS,
      maxBufferBytes: PROBE_MAX_BUFFER_BYTES,
    });
    if (result.status === 0) {
      const errorClass =
        format === "json-events" ? errorEventClass(result.stdout) : null;
      if (errorClass !== null) {
        return {
          id,
          status: "failed",
          exit_code: 0,
          reason: "error-event",
          error_class: errorClass,
        };
      }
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
  options: { cwd: string; format?: "json-events" },
): Promise<ProbeResult[]> {
  const results: ProbeResult[] = [];
  for (const id of ids) {
    results.push(await probeOne(command, id, options.cwd, options.format));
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
  if (result.reason === "error-event") {
    return `failed:${result.error_class ?? "unknown"}`;
  }
  return result.reason === "exit" && result.exit_code !== null
    ? `failed:${String(result.exit_code)}`
    : `failed:${result.reason ?? "exit"}`;
}
