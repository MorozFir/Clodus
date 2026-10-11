/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.

// EN: SemVer of release and hotfix flows: `MAJOR.MINOR.PATCH`, branch and tag names.
// RU: SemVer потоков release и hotfix: `MAJOR.MINOR.PATCH`, имена веток и тегов.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface Semver {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

/**
 * EN: Parts of `MAJOR.MINOR.PATCH` (non-negative integers without leading zeros); undefined for any other text.
 * RU: Части `MAJOR.MINOR.PATCH` (неотрицательные целые без ведущих нулей); undefined для любого другого текста.
 */
export function parseSemver(_version: string): Semver | undefined {
  throw new NotImplementedError();
}

/**
 * EN: Returns the version when it is valid; refuses (exit 3) naming the value otherwise.
 * RU: Возвращает версию, если она корректна; иначе отказывает (код 3), называя значение.
 */
export function assertSemver(_version: string): string {
  throw new NotImplementedError();
}

/**
 * EN: `release/<version>` of a valid version.
 * RU: `release/<version>` для корректной версии.
 */
export function releaseBranch(_version: string): string {
  throw new NotImplementedError();
}

/**
 * EN: `hotfix/<name>` of a kebab-case name.
 * RU: `hotfix/<name>` для имени в kebab-case.
 */
export function hotfixBranch(_name: string): string {
  throw new NotImplementedError();
}

/**
 * EN: `v<version>` of a valid version.
 * RU: `v<version>` для корректной версии.
 */
export function versionTag(_version: string): string {
  throw new NotImplementedError();
}
