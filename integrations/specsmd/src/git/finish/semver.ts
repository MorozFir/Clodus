import { validateSlug } from "../ids/ids.js";
import { RefusalError } from "../errors.js";

// EN: SemVer of release and hotfix flows: `MAJOR.MINOR.PATCH`, branch and tag names.
// RU: SemVer потоков release и hotfix: `MAJOR.MINOR.PATCH`, имена веток и тегов.

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export interface Semver {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

/**
 * EN: Parts of `MAJOR.MINOR.PATCH` (non-negative integers without leading zeros); undefined for any other text.
 * RU: Части `MAJOR.MINOR.PATCH` (неотрицательные целые без ведущих нулей); undefined для любого другого текста.
 */
export function parseSemver(version: string): Semver | undefined {
  const match = SEMVER.exec(version);
  if (match === null) {
    return undefined;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

/**
 * EN: Returns the version when it is valid; refuses (exit 3) naming the value otherwise.
 * RU: Возвращает версию, если она корректна; иначе отказывает (код 3), называя значение.
 */
export function assertSemver(version: string): string {
  if (parseSemver(version) === undefined) {
    throw new RefusalError(
      `invalid version "${version}": expected MAJOR.MINOR.PATCH of non-negative integers without leading zeros`,
    );
  }
  return version;
}

/**
 * EN: `release/<version>` of a valid version.
 * RU: `release/<version>` для корректной версии.
 */
export function releaseBranch(version: string): string {
  return `release/${assertSemver(version)}`;
}

/**
 * EN: `hotfix/<name>` of a kebab-case name.
 * RU: `hotfix/<name>` для имени в kebab-case.
 */
export function hotfixBranch(name: string): string {
  return `hotfix/${validateSlug(name, "hotfix name")}`;
}

/**
 * EN: `v<version>` of a valid version.
 * RU: `v<version>` для корректной версии.
 */
export function versionTag(version: string): string {
  return `v${assertSemver(version)}`;
}
