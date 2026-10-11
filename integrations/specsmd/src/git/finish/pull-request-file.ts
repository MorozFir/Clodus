/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/require-await */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { Change } from "../messages/changes.js";

// EN: The prepared MR/PR file: Markdown with the frontmatter `aidlc-merge-request/v1`.
// RU: Подготовленный файл MR/PR: Markdown с frontmatter `aidlc-merge-request/v1`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

/**
 * EN: What an MR/PR file belongs to; release and hotfix have one file per target.
 * RU: К чему относится файл MR/PR; у release и hotfix по одному файлу на цель.
 */
export type MergeRequestSelector =
  | { readonly kind: "topic"; readonly intent: string }
  | {
      readonly kind: "release";
      readonly version: string;
      readonly target: string;
    }
  | { readonly kind: "hotfix"; readonly name: string; readonly target: string };

export interface MergeRequestFile {
  readonly source: string;
  readonly target: string;
  readonly title: string;
  readonly body: string;
  readonly tag?: string;
}

export interface ComposeInput {
  /** EN: Intent id, `release-<version>` or `hotfix-<name>`. RU: Id интента, `release-<version>` или `hotfix-<name>`. */
  readonly scope: string;
  readonly source: string;
  readonly target: string;
  readonly summary?: string;
  readonly breaking: readonly string[];
  readonly verification: readonly string[];
  readonly changes: readonly Change[];
}

/**
 * EN: Path of the file relative to the work tree root.
 * RU: Путь файла относительно корня рабочего дерева.
 */
export function mergeRequestPath(_selector: MergeRequestSelector): string {
  throw new NotImplementedError();
}

/**
 * EN: Title `merge(<scope>): merge <source> into <target>` and the body with the four sections.
 * RU: Заголовок `merge(<scope>): merge <source> into <target>` и тело с четырьмя разделами.
 */
export function composeMergeRequest(_input: ComposeInput): {
  title: string;
  body: string;
} {
  throw new NotImplementedError();
}

/**
 * EN: Writes the file atomically at the absolute `path`, creating its directories.
 * RU: Атомарно записывает файл по абсолютному пути `path`, создавая каталоги.
 */
export async function writeMergeRequestFile(
  _path: string,
  _file: MergeRequestFile,
): Promise<void> {
  throw new NotImplementedError();
}

/**
 * EN: Reads the file; a missing file or a wrong schema is refused (exit 3).
 * RU: Читает файл; отсутствующий файл или неверная схема отклоняются (код 3).
 */
export async function readMergeRequestFile(
  _path: string,
): Promise<MergeRequestFile> {
  throw new NotImplementedError();
}
