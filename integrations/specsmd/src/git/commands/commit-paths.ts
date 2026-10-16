import { UsageError } from "../../shared/errors.js";
import { RefusalError } from "../errors.js";

// EN: Paths of a stage commit and the pathspec form of an `owned_paths` entry.
// RU: Пути коммита стадии и форма pathspec для записи `owned_paths`.

export interface StagePathsInput {
  /** EN: `bolt` for a construction stage, `stage` for inception and operations. RU: `bolt` для стадии construction, `stage` для inception и operations. */
  readonly kind: "bolt" | "stage";
  readonly intent: string;
  readonly unit?: string;
  readonly bolt?: string;
  readonly stage: string;
  readonly ownedPaths: readonly string[];
  /** EN: Ids of the bolts of the intent; used by the inception stage. RU: Идентификаторы болтов интента; используются стадией inception. */
  readonly intentBolts?: readonly string[];
}

/**
 * EN: Repository-relative stage paths: for a bolt the bolt directory, the `owned_paths`, the unit directory and, for
 * EN: the stage `complete`, the `requirements.md` of the intent; for operations the intent directory; for inception also the `bolt.md` of the bolts of the intent.
 * RU: Пути стадии относительно корня репозитория: для болта каталог болта, `owned_paths`, каталог модуля и, для стадии
 * RU: `complete`, `requirements.md` интента; для operations каталог интента; для inception также `bolt.md` болтов интента.
 */
export function stagePaths(input: StagePathsInput): string[] {
  const intentDirectory = `memory-bank/intents/${input.intent}`;
  if (input.kind === "stage") {
    if (input.stage !== "inception") {
      return [intentDirectory];
    }
    return [
      intentDirectory,
      ...(input.intentBolts ?? []).map(
        (bolt) => `memory-bank/bolts/${bolt}/bolt.md`,
      ),
    ];
  }
  if (input.unit === undefined || input.bolt === undefined) {
    throw new UsageError("the unit and the bolt are required for a bolt stage");
  }
  const paths = [
    `memory-bank/bolts/${input.bolt}`,
    ...input.ownedPaths,
    `${intentDirectory}/units/${input.unit}`,
  ];
  if (input.stage === "complete") {
    paths.push(`${intentDirectory}/requirements.md`);
  }
  return paths;
}

/**
 * EN: `:(top,glob)<entry>`; an absolute entry, a `..` segment, a leading `:` or `-` and NUL are refused (exit 3).
 * RU: `:(top,glob)<entry>`; абсолютная запись, сегмент `..`, ведущие `:` или `-` и NUL отклоняются (код 3).
 */
export function toPathspec(entry: string): string {
  const problem =
    entry === ""
      ? "it is empty"
      : entry.includes("\0")
        ? "it contains a NUL character"
        : entry.startsWith("/") || /^[A-Za-z]:[\\/]/.test(entry)
          ? "it is an absolute path"
          : entry.startsWith(":")
            ? "it starts with a pathspec magic prefix"
            : entry.startsWith("-")
              ? "it starts with a dash"
              : entry.split(/[\\/]/).includes("..")
                ? "it has a parent segment"
                : undefined;
  if (problem !== undefined) {
    throw new RefusalError(
      `path ${JSON.stringify(entry)} is refused: ${problem}`,
    );
  }
  return `:(top,glob)${entry}`;
}
