/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.

// EN: Paths of a stage commit and the pathspec form of an `owned_paths` entry.
// RU: Пути коммита стадии и форма pathspec для записи `owned_paths`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface StagePathsInput {
  /** EN: `bolt` for a construction stage, `stage` for inception and operations. RU: `bolt` для стадии construction, `stage` для inception и operations. */
  readonly kind: "bolt" | "stage";
  readonly intent: string;
  readonly unit?: string;
  readonly bolt?: string;
  readonly stage: string;
  readonly ownedPaths: readonly string[];
}

/**
 * EN: Repository-relative stage paths: for a bolt the bolt directory, the `owned_paths`, the unit directory and, for
 * EN: the stage `complete`, the `requirements.md` of the intent; for inception and operations the intent directory.
 * RU: Пути стадии относительно корня репозитория: для болта каталог болта, `owned_paths`, каталог модуля и, для стадии
 * RU: `complete`, `requirements.md` интента; для inception и operations каталог интента.
 */
export function stagePaths(_input: StagePathsInput): string[] {
  throw new NotImplementedError();
}

/**
 * EN: `:(top,glob)<entry>`; an absolute entry, a `..` segment, a leading `:` or `-` and NUL are refused (exit 3).
 * RU: `:(top,glob)<entry>`; абсолютная запись, сегмент `..`, ведущие `:` или `-` и NUL отклоняются (код 3).
 */
export function toPathspec(_entry: string): string {
  throw new NotImplementedError();
}
