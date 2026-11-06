// EN: Dependency install of an isolated bolt worktree before the worker starts.
// RU: Установка зависимостей изолированного worktree болта до запуска рабочего.
import { NotImplementedError } from "./scheduler/errors.js";
import type { RunExec } from "./types.js";

/**
 * EN: Runs `npm ci` in `worktree` when it holds a `package-lock.json`; a failure is a `RunRefusedError` naming `npm ci`.
 * RU: Выполняет `npm ci` в `worktree`, если в нем есть `package-lock.json`; сбой - `RunRefusedError` с именем `npm ci`.
 */
export function installDependencies(
  worktree: string,
  exec: RunExec,
): Promise<void> {
  void exec;
  return Promise.reject(
    new NotImplementedError(`installDependencies(${worktree})`),
  );
}
