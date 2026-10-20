// EN: Command specification of `aidlc-run`.
// RU: Описание команд `aidlc-run`.
import type { CliIo, CliSpec } from "../shared/cli.js";
import { NotImplementedError, type RunDeps } from "./types.js";

/**
 * EN: The command tree of `aidlc-run` (stub).
 * RU: Дерево команд `aidlc-run` (заглушка).
 */
export function createRunCli(_deps: RunDeps = {}): CliSpec {
  throw new NotImplementedError("createRunCli");
}

/**
 * EN: Runs one command line of `aidlc-run` and returns the exit code (stub).
 * RU: Выполняет одну командную строку `aidlc-run` и возвращает код завершения (заглушка).
 */
export function runRunCli(
  _argv: readonly string[],
  _io?: CliIo,
  _deps: RunDeps = {},
): Promise<number> {
  return Promise.reject(new NotImplementedError("runRunCli"));
}
