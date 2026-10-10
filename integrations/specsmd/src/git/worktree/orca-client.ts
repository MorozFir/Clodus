// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { OrcaClient } from "./types.js";
/* eslint-disable @typescript-eslint/no-unused-vars */

// EN: Real Orca client: runs the `orca` program with argument arrays and parses its `--json` output.
// RU: Настоящий клиент Orca: запускает программу `orca` с массивами аргументов и разбирает ее вывод `--json`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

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
}

export function createOrcaClient(_options: OrcaClientOptions = {}): OrcaClient {
  throw new NotImplementedError();
}
