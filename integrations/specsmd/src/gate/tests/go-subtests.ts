// EN: Subtest names of Go tests created with a non-literal `t.Run` name (stub, no logic yet).
// RU: Имена подтестов Go, созданных с нелитеральным именем `t.Run` (заглушка, логики пока нет).
import type { ProfileConfig } from "./types.js";

/**
 * EN: Sentinel raised by the stub bodies until the implementation exists.
 * RU: Сигнальная ошибка тел заглушек, пока нет реализации.
 */
export class NotImplementedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotImplementedError";
  }
}

export interface GoDynamicRuns {
  readonly functions: readonly string[];
  readonly calls: number;
}

export type GoSubtestOutcome =
  | { readonly ok: true; readonly names: readonly string[] }
  | { readonly ok: false; readonly reason: string };

/**
 * EN: Top-level test functions with a dynamic `t.Run` and the number of dynamic calls of a Go test file.
 * RU: Функции верхнего уровня с динамическим `t.Run` и число динамических вызовов в файле Go-тестов.
 */
export function findDynamicRuns(content: string): GoDynamicRuns {
  throw new NotImplementedError(
    `findDynamicRuns: ${String(content.length)} characters`,
  );
}

/**
 * EN: Subtest names reported by `go test -json` for the dynamic functions of each file.
 * RU: Имена подтестов из `go test -json` для динамических функций каждого файла.
 */
export function goSubtestNames(options: {
  cwd: string;
  profile: ProfileConfig;
  files: ReadonlyMap<string, string>;
  timeoutMs?: number;
}): Promise<Map<string, GoSubtestOutcome>> {
  return Promise.reject(
    new NotImplementedError(
      `goSubtestNames: ${String(options.files.size)} files`,
    ),
  );
}
