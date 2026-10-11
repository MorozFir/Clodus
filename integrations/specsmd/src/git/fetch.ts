import { formatError } from "../shared/errors.js";
import { exec } from "../shared/exec.js";

// EN: `git fetch --prune` of the remote with one failure reason format and one warning format.
// RU: `git fetch --prune` удаленного репозитория с единым форматом причины сбоя и единым форматом предупреждения.

const FETCH_TIMEOUT_MS = 60_000;

/**
 * EN: Runs `git fetch --prune <remote>`; returns the reason of a failure (last stderr line, else `exit <status>` or
 * EN: the signal) or `undefined` on success. The reason is never empty.
 * RU: Выполняет `git fetch --prune <remote>`; возвращает причину сбоя (последняя строка stderr, иначе `exit <код>`
 * RU: или сигнал) либо `undefined` при успехе. Причина никогда не бывает пустой.
 */
export async function fetchRemote(
  root: string,
  remote: string,
): Promise<string | undefined> {
  try {
    const result = await exec(["git", "fetch", "--prune", "--", remote], {
      cwd: root,
      env: {
        GIT_OPTIONAL_LOCKS: "0",
        GIT_TERMINAL_PROMPT: "0",
        LC_ALL: "C",
      },
      timeoutMs: FETCH_TIMEOUT_MS,
    });
    if (result.status === 0) {
      return undefined;
    }
    const last = result.stderr.trim().split("\n").at(-1)?.trim() ?? "";
    if (last !== "") {
      return last;
    }
    return result.status === null
      ? `killed by signal ${result.signal ?? "unknown"}`
      : `exit ${String(result.status)}`;
  } catch (error) {
    const reason = formatError(error);
    return reason === "" ? "unknown error" : reason;
  }
}

/**
 * EN: The warning about remote state that may be stale; `why` is `skipped (--no-fetch)` or `failed (<reason>)`.
 * RU: Предупреждение о возможной устарелости состояния remote; `why` - `skipped (--no-fetch)` или `failed (<причина>)`.
 */
export function staleRemoteWarning(remote: string, why: string): string {
  return `git fetch --prune ${remote} ${why}, remote state may be stale`;
}
