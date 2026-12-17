import { AidlcError, ExecTimeoutError } from "../../shared/errors.js";
import { resolveOrcaBinary } from "../../run/orca-binary.js";
import { exec } from "../../shared/exec.js";
import type {
  OrcaClient,
  OrcaCreateOptions,
  OrcaStatus,
  OrcaWorktree,
} from "./types.js";

// EN: Real Orca client: runs the Orca program of the single resolver with argument arrays and parses its `--json` output.
// RU: Настоящий клиент Orca: запускает программу Orca единого разрешения с массивами аргументов и разбирает ее вывод
// RU: `--json`.

export interface OrcaExecResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

export type OrcaExec = (
  argv: readonly string[],
  options?: { readonly cwd?: string },
) => Promise<OrcaExecResult>;

export interface OrcaClientOptions {
  /** EN: Replaces the process runner; used by tests. RU: Заменяет запуск процесса; используется в тестах. */
  readonly exec?: OrcaExec;
  readonly cwd?: string;
  /** EN: Environment of the binary resolver; the process environment when absent. RU: Окружение для разрешения программы; по умолчанию окружение процесса. */
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** EN: Platform of the binary resolver; the process platform when absent. RU: Платформа для разрешения программы; по умолчанию платформа процесса. */
  readonly platform?: NodeJS.Platform;
}

/**
 * EN: An `orca` call failed or printed output that is not the expected JSON.
 * RU: Вызов `orca` завершился ошибкой или напечатал вывод, не соответствующий ожидаемому JSON.
 */
export class OrcaError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("orca", message, options);
  }
}

/**
 * EN: The outcome of an `orca` call is unknown: the program timed out or answered with output that is not the expected
 * EN: JSON, so a worktree may exist; the caller must not repeat the call or fall back to another provider.
 * RU: Результат вызова `orca` неизвестен: программа превысила время или ответила выводом, не соответствующим ожидаемому
 * RU: JSON, поэтому worktree мог появиться; вызывающий код не должен повторять вызов или переходить на другой провайдер.
 */
export class OrcaIndeterminateError extends OrcaError {}

/**
 * EN: `orca worktree create` failed before a worktree existed; the caller may fall back to the git provider.
 * RU: `orca worktree create` завершился ошибкой до появления worktree; вызывающий код может перейти на провайдер git.
 */
export class OrcaCreateError extends OrcaError {}

const HEADS = "refs/heads/";

const defaultExec: OrcaExec = async (argv, options) => {
  const result = await exec(argv, {
    ...(options?.cwd === undefined ? {} : { cwd: options.cwd }),
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
};

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function branchName(value: string): string {
  return value.startsWith(HEADS) ? value.slice(HEADS.length) : value;
}

// EN: Message of an error reported by the program: stderr, else the `error` field of the JSON output.
// RU: Сообщение об ошибке программы: stderr, иначе поле `error` JSON-вывода.
function failureDetail(result: OrcaExecResult): string {
  const stderr = result.stderr.trim();
  if (stderr !== "") {
    return stderr;
  }
  try {
    const parsed: unknown = JSON.parse(result.stdout);
    if (isRecord(parsed)) {
      const error = parsed["error"];
      const message = isRecord(error) ? text(error["message"]) : text(error);
      if (message !== undefined) {
        return message;
      }
    }
  } catch {
    // EN: The output is not JSON; the status is the only detail. RU: Вывод не JSON; остается только статус.
  }
  return "no error output";
}

export function createOrcaClient(options: OrcaClientOptions = {}): OrcaClient {
  const run = options.exec ?? defaultExec;
  const callOptions =
    options.cwd === undefined ? undefined : { cwd: options.cwd };
  const binary = resolveOrcaBinary(
    options.env ?? process.env,
    options.platform ?? process.platform,
  );

  // EN: Runs `orca <args>` and returns the `result` object of a successful `--json` reply.
  // RU: Выполняет `orca <args>` и возвращает объект `result` успешного ответа `--json`.
  async function call(args: readonly string[]): Promise<Json> {
    const argv = [binary, ...args];
    let result: OrcaExecResult;
    try {
      result = await run(argv, callOptions);
    } catch (error) {
      if (error instanceof ExecTimeoutError) {
        throw new OrcaIndeterminateError(
          `${argv.slice(0, 3).join(" ")}: ${error.message}`,
          { cause: error },
        );
      }
      throw error;
    }
    if (result.status === null) {
      // EN: A process ended by a signal may have finished its work: the outcome is unknown.
      // RU: Процесс, завершенный сигналом, мог выполнить работу: результат неизвестен.
      throw new OrcaIndeterminateError(
        `${argv.slice(0, 3).join(" ")}: terminated by a signal: ${failureDetail(result)}`,
      );
    }
    if (result.status !== 0) {
      throw new OrcaError(
        `${argv.slice(0, 3).join(" ")} exited with ${String(result.status)}: ${failureDetail(result)}`,
      );
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(result.stdout);
    } catch (error) {
      throw new OrcaIndeterminateError(
        `${argv.slice(0, 3).join(" ")}: output is not JSON`,
        { cause: error },
      );
    }
    if (!isRecord(parsed) || parsed["ok"] !== true) {
      const definite = isRecord(parsed) && parsed["ok"] === false;
      throw new (definite ? OrcaError : OrcaIndeterminateError)(
        `${argv.slice(0, 3).join(" ")}: reply is not a successful JSON result: ${failureDetail(result)}`,
      );
    }
    const payload = parsed["result"];
    return isRecord(payload) ? payload : {};
  }

  function worktreeOf(value: unknown, what: string): OrcaWorktree {
    if (!isRecord(value)) {
      throw new OrcaIndeterminateError(
        `${what}: worktree is missing in the reply`,
      );
    }
    const path = text(value["path"]);
    const branch = text(value["branch"]);
    const head = text(value["head"]);
    if (path === undefined || branch === undefined || head === undefined) {
      throw new OrcaIndeterminateError(
        `${what}: worktree needs path, branch and head`,
      );
    }
    return { path, branch: branchName(branch), head };
  }

  return {
    async status(): Promise<OrcaStatus> {
      let payload: Json;
      try {
        payload = await call(["status", "--json"]);
      } catch (error) {
        return {
          reachable: false,
          reason: error instanceof Error ? error.message : String(error),
        };
      }
      const runtime = payload["runtime"];
      if (isRecord(runtime) && runtime["reachable"] === true) {
        return { reachable: true };
      }
      const state = isRecord(runtime) ? text(runtime["state"]) : undefined;
      return {
        reachable: false,
        reason: `runtime is not reachable${state === undefined ? "" : ` (state ${state})`}`,
      };
    },
    async create(create: OrcaCreateOptions): Promise<OrcaWorktree> {
      const payload = await call([
        "worktree",
        "create",
        "--name",
        create.name,
        "--base-branch",
        create.baseBranch,
        ...(create.parentBranch === undefined
          ? []
          : ["--parent-worktree", `branch:${create.parentBranch}`]),
        "--json",
      ]);
      return worktreeOf(payload["worktree"], "orca worktree create");
    },
    async remove(path: string): Promise<void> {
      await call(["worktree", "rm", "--worktree", `path:${path}`, "--json"]);
    },
    async list(): Promise<OrcaWorktree[]> {
      const payload = await call(["worktree", "list", "--json"]);
      const items = payload["worktrees"];
      if (!Array.isArray(items)) {
        throw new OrcaError(
          "orca worktree list: worktrees are missing in the reply",
        );
      }
      return items.map((item) => worktreeOf(item, "orca worktree list"));
    },
  };
}
