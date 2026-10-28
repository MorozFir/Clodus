// EN: Orca command line for the question bridge: binary resolution by the rule of the orchestration guide and calls
// EN: through `exec` with argument arrays, timeouts and defensive parsing of the JSON reply.
// RU: Командная строка Orca для моста вопросов: выбор бинарного файла по правилу руководства оркестрации и вызовы через
// RU: `exec` с массивами аргументов, тайм-аутами и защитным разбором JSON-ответа.
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { resolveOrcaBinary } from "../orca-binary.js";
import {
  asRecord,
  oneLine,
  parseJsonText,
  stringField,
  type Env,
} from "./context.js";
import { TransportError } from "./types.js";

// EN: Orca executable of the session: the shared resolver of `src/run/orca-binary.ts`.
// RU: Программа Orca для сессии: общий резолвер из `src/run/orca-binary.ts`.
export { resolveOrcaBinary };

// EN: Parsed reply of one Orca call.
// RU: Разобранный ответ одного вызова Orca.
export interface OrcaResponse {
  // EN: `ok` of the JSON reply (an `ask` that timed out is `ok` with exit status 1).
  // RU: `ok` из JSON-ответа (`ask` с истекшим тайм-аутом - `ok` при коде завершения 1).
  readonly ok: boolean;
  readonly result: Readonly<Record<string, unknown>> | null;
  readonly errorCode: string | null;
  // EN: One-line error text when `ok` is false.
  // RU: Однострочный текст ошибки, если `ok` ложно.
  readonly error: string | null;
}

function failure(code: string | null, message: string): OrcaResponse {
  return { ok: false, result: null, errorCode: code, error: oneLine(message) };
}

/**
 * EN: Runs `<orca> <args>` with the command environment; a start failure or a timeout is a failed response, never a
 * EN: thrown error.
 * RU: Выполняет `<orca> <args>` с окружением команды; сбой запуска или тайм-аут - неуспешный ответ, а не исключение.
 */
export async function callOrca(
  env: Env,
  args: readonly string[],
  timeoutMs: number,
): Promise<OrcaResponse> {
  const binary = resolveOrcaBinary(env);
  let status: number | null;
  let stdout: string;
  let stderr: string;
  try {
    ({ status, stdout, stderr } = await exec([binary, ...args], {
      env,
      timeoutMs,
    }));
  } catch (error) {
    if (error instanceof ExecError) {
      const what = args.slice(0, 2).join(" ");
      const problem =
        error instanceof ExecTimeoutError
          ? `timed out after ${String(timeoutMs)} ms`
          : error.message;
      return failure(error.code, `${binary} ${what}: ${problem}`);
    }
    throw error;
  }
  const document = asRecord(parseJsonText(stdout.trim()));
  const detail = asRecord(document?.["error"]);
  if (document?.["ok"] === true) {
    return {
      ok: true,
      result: asRecord(document["result"]),
      errorCode: null,
      error: null,
    };
  }
  const message =
    stringField(detail, "message") ??
    (stderr.trim().split("\n")[0] || `exit status ${String(status)}`);
  return failure(stringField(detail, "code"), message);
}

/**
 * EN: Result of a successful response, or a `TransportError` naming `what` and the Orca error.
 * RU: Результат успешного ответа либо `TransportError` с названием `what` и ошибкой Orca.
 */
export function orcaResult(
  response: OrcaResponse,
  what: string,
): Readonly<Record<string, unknown>> {
  if (!response.ok) {
    throw new TransportError(`${what}: ${response.error ?? "unknown error"}`);
  }
  return response.result ?? {};
}
