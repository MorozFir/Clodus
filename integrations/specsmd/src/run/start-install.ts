// EN: Dependency install of an isolated bolt worktree before the worker starts.
// RU: Установка зависимостей изолированного worktree болта до запуска рабочего.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { formatError } from "../shared/errors.js";
import { RunRefusedError, type RunExec } from "./types.js";

// EN: Lockfile whose presence makes a worktree an npm project that is installed with `npm ci`.
// RU: Lockfile, наличие которого делает worktree проектом npm, устанавливаемым через `npm ci`.
const LOCKFILE = "package-lock.json";

// EN: Directory of installed packages; a worktree that holds it counts as installed on resume.
// RU: Каталог установленных пакетов; worktree с ним считается установленным при продолжении.
const INSTALLED_DIR = "node_modules";

// EN: Timeout of `npm ci` in milliseconds: a clean install of a large lockfile takes minutes.
// RU: Тайм-аут `npm ci` в миллисекундах: чистая установка большого lockfile занимает минуты.
const INSTALL_TIMEOUT_MS = 900_000;

const INSTALL_COMMAND = ["npm", "ci"] as const;

/**
 * EN: True when `worktree` holds installed dependencies (`node_modules`).
 * RU: True, если в `worktree` есть установленные зависимости (`node_modules`).
 */
export function dependenciesInstalled(worktree: string): boolean {
  return existsSync(join(worktree, INSTALLED_DIR));
}

// EN: First non-empty line of a process output, empty when there is none.
// RU: Первая непустая строка вывода процесса, пустая, если ее нет.
const firstLine = (text: string): string =>
  text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "") ?? "";

/**
 * EN: Runs `npm ci` in `worktree` when it holds a `package-lock.json` and does nothing otherwise. A non-zero exit, a
 * EN: signal, a timeout or a failure to start `npm` is a `RunRefusedError` (exit 3) naming `npm ci` and the worktree.
 * RU: Выполняет `npm ci` в `worktree`, если в нем есть `package-lock.json`, иначе ничего не делает. Ненулевой код,
 * RU: сигнал, тайм-аут или сбой запуска `npm` - `RunRefusedError` (код 3) с именем `npm ci` и worktree.
 */
export async function installDependencies(
  worktree: string,
  exec: RunExec,
): Promise<void> {
  if (!existsSync(join(worktree, LOCKFILE))) {
    return;
  }
  const command = INSTALL_COMMAND.join(" ");
  const result = await exec(INSTALL_COMMAND, {
    cwd: worktree,
    timeoutMs: INSTALL_TIMEOUT_MS,
  }).catch((error: unknown) => {
    throw new RunRefusedError(
      `dependency install failed: ${command} in ${worktree} did not complete: ${formatError(error)}`,
      { cause: error },
    );
  });
  if (result.status !== 0) {
    const exit =
      result.status === null
        ? `was stopped by ${result.signal ?? "a signal"}`
        : `exited ${String(result.status)}`;
    const line = firstLine(result.stderr);
    throw new RunRefusedError(
      `dependency install failed: ${command} in ${worktree} ${exit}${line === "" ? "" : `: ${line}`}`,
    );
  }
}
