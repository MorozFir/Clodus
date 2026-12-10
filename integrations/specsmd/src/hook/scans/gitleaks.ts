import { realpath } from "node:fs/promises";
import { isAbsolute, relative, sep } from "node:path";
import { withPrivateFiles } from "../../git/commands/commit-files.js";
import { AidlcError, ExecError } from "../../shared/errors.js";
import type { AidlcErrorOptions } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";

// EN: Optional staged scan by the pinned `gitleaks` binary. Its output is never forwarded: it may quote secrets.
// RU: Необязательное сканирование индекса закрепленной версией `gitleaks`. Его вывод не передается дальше: в нем
// RU: могут быть секреты.

export const GITLEAKS_VERSION = "8.24.2";

const VERSION_TIMEOUT_MS = 5_000;
const SCAN_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
// EN: The pinned version derives the configuration format from the file extension.
// RU: Закрепленная версия определяет формат конфигурации по расширению файла.
const CONFIG_FILE = "gitleaks.toml";

export type GitleaksResult = "unavailable" | "clean" | "refused";

type Env = Readonly<Record<string, string | undefined>>;

// EN: The scanner cannot be given its configuration, so it cannot check the staged changes.
// RU: Сканеру нельзя передать его конфигурацию, поэтому он не может проверить индексированные изменения.
class ScannerConfigurationError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("gitleaks-configuration", message, options);
  }
}

// EN: Configuration that replaces the repository and environment configuration: default rules and the reviewed
// EN: exclusions only.
// RU: Конфигурация, заменяющая конфигурацию репозитория и окружения: только правила по умолчанию и проверенные
// RU: исключения.
function configuration(exclusions: readonly string[]): string {
  const base = "[extend]\nuseDefault = true\n";
  if (exclusions.length === 0) {
    return base;
  }
  const paths = exclusions.map((path) =>
    JSON.stringify(`^${path.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}(?:/|$)`),
  );
  return `${base}[allowlist]\npaths = [${paths.join(", ")}]\n`;
}

async function pinned(cwd: string, env: Env): Promise<boolean> {
  try {
    const result = await exec(["gitleaks", "version"], {
      cwd,
      env,
      timeoutMs: VERSION_TIMEOUT_MS,
      maxBufferBytes: MAX_OUTPUT_BYTES,
    });
    const version = result.stdout.trim().replace(/^v/, "");
    return result.status === 0 && version === GITLEAKS_VERSION;
  } catch (error) {
    if (error instanceof ExecError) {
      return false;
    }
    throw error;
  }
}

// EN: Whether `path` lies in `directory`; both are resolved paths.
// RU: Лежит ли `path` внутри `directory`; оба пути разрешены.
function within(directory: string, path: string): boolean {
  const way = relative(directory, path);
  return way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

async function scan(
  top: string,
  env: Env,
  config: string,
): Promise<GitleaksResult> {
  try {
    const result = await exec(
      [
        "gitleaks",
        "git",
        "--pre-commit",
        "--redact",
        "--staged",
        "--no-banner",
        "--ignore-gitleaks-allow",
        "--config",
        config,
      ],
      {
        cwd: top,
        env,
        timeoutMs: SCAN_TIMEOUT_MS,
        maxBufferBytes: MAX_OUTPUT_BYTES,
      },
    );
    return result.status === 0 ? "clean" : "refused";
  } catch (error) {
    if (error instanceof ExecError) {
      return "refused";
    }
    throw error;
  }
}

/**
 * EN: Runs `gitleaks` on the staged changes of the repository at `top`. A failed run counts as a refusal. The
 * EN: configuration is a private temporary file outside the repository, removed after the run. Throws when that file
 * EN: cannot be provided or removed; the caller must refuse the commit then.
 * RU: Запускает `gitleaks` на индексированных изменениях репозитория в `top`. Сбой запуска считается отказом.
 * RU: Конфигурация передается приватным временным файлом вне репозитория, удаляемым после запуска. Бросает ошибку,
 * RU: если этот файл нельзя предоставить или удалить; тогда вызывающий обязан отклонить коммит.
 */
export async function runGitleaks(
  top: string,
  env: Env,
  exclusions: readonly string[],
): Promise<GitleaksResult> {
  if (!(await pinned(top, env))) {
    return "unavailable";
  }
  try {
    return await withPrivateFiles(
      { [CONFIG_FILE]: configuration(exclusions) },
      async (paths) => {
        // EN: The scanner starts in `top`, so a relative temporary directory is resolved before the run.
        // RU: Сканер запускается в `top`, поэтому относительный временный каталог разрешается до запуска.
        const config = await realpath(paths[CONFIG_FILE] ?? "");
        if (within(await realpath(top), config)) {
          throw new ScannerConfigurationError(
            "the temporary directory lies inside the repository",
          );
        }
        return scan(top, env, config);
      },
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new ScannerConfigurationError(`gitleaks configuration: ${reason}`, {
      cause: error,
    });
  }
}
