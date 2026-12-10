import { ExecError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";

// EN: Optional staged scan by the pinned `gitleaks` binary. Its output is never forwarded: it may quote secrets.
// RU: Необязательное сканирование индекса закрепленной версией `gitleaks`. Его вывод не передается дальше: в нем
// RU: могут быть секреты.

export const GITLEAKS_VERSION = "8.24.2";

const VERSION_TIMEOUT_MS = 5_000;
const SCAN_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;

export type GitleaksResult = "unavailable" | "clean" | "refused";

type Env = Readonly<Record<string, string | undefined>>;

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

/**
 * EN: Runs `gitleaks` on the staged changes of the repository at `top`. A failed run counts as a refusal.
 * RU: Запускает `gitleaks` на индексированных изменениях репозитория в `top`. Сбой запуска считается отказом.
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
    const result = await exec(
      [
        "gitleaks",
        "git",
        "--pre-commit",
        "--redact",
        "--staged",
        "--no-banner",
        "--ignore-gitleaks-allow",
      ],
      {
        cwd: top,
        env: {
          ...env,
          GITLEAKS_CONFIG: undefined,
          GITLEAKS_CONFIG_TOML: configuration(exclusions),
        },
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
