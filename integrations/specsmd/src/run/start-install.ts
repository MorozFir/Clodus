// EN: Dependency install of an isolated bolt worktree before the worker starts.
// RU: Установка зависимостей изолированного worktree болта до запуска рабочего.
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { formatError } from "../shared/errors.js";
import { RunRefusedError, type RunExec } from "./types.js";

// EN: Lockfile whose presence makes a worktree an npm project that is installed with `npm ci`.
// RU: Lockfile, наличие которого делает worktree проектом npm, устанавливаемым через `npm ci`.
const LOCKFILE = "package-lock.json";

// EN: Directory of installed packages; its presence alone does not mean a finished install.
// RU: Каталог установленных пакетов; само его наличие не означает завершенной установки.
const INSTALLED_DIR = "node_modules";

// EN: Marker of a finished install inside `node_modules`, written only after `npm ci` exited 0. `npm ci` removes
// EN: `node_modules` before it installs, and the marker is removed before each install, so an interrupted or failed
// EN: install never leaves it behind.
// RU: Маркер завершенной установки внутри `node_modules`, записываемый только после выхода `npm ci` с кодом 0. `npm ci`
// RU: удаляет `node_modules` перед установкой, а маркер удаляется перед каждой установкой, поэтому прерванная или
// RU: неудачная установка никогда его не оставляет.
const INSTALLED_MARKER = ".aidlc-install-complete";

// EN: Timeout of `npm ci` in milliseconds: a clean install of a large lockfile takes minutes.
// RU: Тайм-аут `npm ci` в миллисекундах: чистая установка большого lockfile занимает минуты.
const INSTALL_TIMEOUT_MS = 900_000;

const INSTALL_COMMAND = ["npm", "ci"] as const;

const markerOf = (worktree: string): string =>
  join(worktree, INSTALLED_DIR, INSTALLED_MARKER);

/**
 * EN: True when `worktree` holds a finished install: the marker `installDependencies` writes after `npm ci` exited 0.
 * EN: A `node_modules` without the marker (an interrupted or failed install) counts as not installed.
 * RU: True, если в `worktree` есть завершенная установка: маркер, который `installDependencies` пишет после выхода
 * RU: `npm ci` с кодом 0. `node_modules` без маркера (прерванная или неудачная установка) считается неустановленным.
 */
export function dependenciesInstalled(worktree: string): boolean {
  return existsSync(markerOf(worktree));
}

// EN: First non-empty line of a process output, empty when there is none.
// RU: Первая непустая строка вывода процесса, пустая, если ее нет.
const firstLine = (text: string): string =>
  text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "") ?? "";

// EN: Writes the marker of a finished install, creating `node_modules` when the install left none.
// RU: Пишет маркер завершенной установки, создавая `node_modules`, если установка его не оставила.
async function markInstalled(worktree: string): Promise<void> {
  const marker = markerOf(worktree);
  try {
    await mkdir(join(worktree, INSTALLED_DIR), { recursive: true });
    await writeFile(marker, `${INSTALL_COMMAND.join(" ")} exited 0\n`);
  } catch (error) {
    throw new RunRefusedError(
      `dependency install marker ${marker} was not written: ${formatError(error)}`,
      { cause: error },
    );
  }
}

/**
 * EN: Runs `npm ci` in `worktree` when it holds a `package-lock.json` and does nothing otherwise. The marker of a
 * EN: finished install is removed before `npm ci` and written after it exited 0, so `dependenciesInstalled` is true only
 * EN: after a successful install. A non-zero exit, a signal, a timeout or a failure to start `npm` is a
 * EN: `RunRefusedError` (exit 3) naming `npm ci` and the worktree.
 * RU: Выполняет `npm ci` в `worktree`, если в нем есть `package-lock.json`, иначе ничего не делает. Маркер завершенной
 * RU: установки удаляется до `npm ci` и пишется после его выхода с кодом 0, поэтому `dependenciesInstalled` истинно
 * RU: только после успешной установки. Ненулевой код, сигнал, тайм-аут или сбой запуска `npm` - `RunRefusedError`
 * RU: (код 3) с именем `npm ci` и worktree.
 */
export async function installDependencies(
  worktree: string,
  exec: RunExec,
): Promise<void> {
  if (!existsSync(join(worktree, LOCKFILE))) {
    return;
  }
  await rm(markerOf(worktree), { force: true }).catch((error: unknown) => {
    throw new RunRefusedError(
      `dependency install marker ${markerOf(worktree)} was not removed: ${formatError(error)}`,
      { cause: error },
    );
  });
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
  await markInstalled(worktree);
}
