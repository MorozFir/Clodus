import { createRequire } from "node:module";
import { join } from "node:path";
import { exec } from "../shared/exec.js";

// EN: Environment probes of `doctor` and `verify` (design 3.5): Node and git versions, script dependencies.
// RU: Проверки окружения для `doctor` и `verify` (дизайн 3.5): версии Node и git, зависимости скриптов.

/** EN: Minimal git version (`merge-file -p --diff3`). RU: Минимальная версия git (`merge-file -p --diff3`). */
export const MIN_GIT_VERSION = "2.40";

export function parseVersion(text: string): number[] {
  const match = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(text);
  return [
    Number(match?.[1] ?? 0),
    Number(match?.[2] ?? 0),
    Number(match?.[3] ?? 0),
  ];
}

/**
 * EN: Negative, zero or positive when `a` is lower than, equal to or higher than `b`.
 * RU: Отрицательное, ноль или положительное, если `a` меньше, равно или больше `b`.
 */
export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);
  for (let i = 0; i < 3; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

/**
 * EN: Minimum of a `>=X.Y` range (a bare version is accepted too).
 * RU: Минимум диапазона `>=X.Y` (допускается и просто версия).
 */
export function minimumOf(range: string): string {
  return range.replace(/^\s*>=?\s*/, "").trim();
}

/**
 * EN: Detected git version, or undefined when git cannot be started.
 * RU: Обнаруженная версия git или undefined, если git запустить нельзя.
 */
export async function detectGitVersion(
  env: Readonly<Record<string, string | undefined>> = {},
): Promise<string | undefined> {
  try {
    const result = await exec(["git", "--version"], { env, timeoutMs: 10_000 });
    const match = /(\d+\.\d+(?:\.\d+)?)/.exec(result.stdout);
    return result.status === 0 ? match?.[1] : undefined;
  } catch {
    return undefined;
  }
}

/**
 * EN: True when `dependency` resolves from `.specsmd/aidlc/scripts/` through the ancestor `node_modules`.
 * RU: True, если `dependency` разрешается из `.specsmd/aidlc/scripts/` через `node_modules` предков.
 */
export function defaultResolveDependency(
  dependency: string,
  root: string,
): boolean {
  try {
    createRequire(
      join(root, ".specsmd", "aidlc", "scripts", "placeholder.cjs"),
    ).resolve(dependency);
    return true;
  } catch {
    return false;
  }
}
