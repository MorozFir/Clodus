import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { EncodingError, FrontmatterError } from "../../shared/errors.js";
import { RefusalError } from "../errors.js";
import type { GitConfig } from "../config/config.js";
import { renderChangeList, type Change } from "../messages/changes.js";
import { assertValidMessage } from "../messages/templates.js";

// EN: The prepared MR/PR file: Markdown with the frontmatter `aidlc-merge-request/v1`.
// RU: Подготовленный файл MR/PR: Markdown с frontmatter `aidlc-merge-request/v1`.

const SCHEMA = "aidlc-merge-request/v1";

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
export function mergeRequestPath(selector: MergeRequestSelector): string {
  switch (selector.kind) {
    case "topic":
      return `memory-bank/intents/${selector.intent}/merge-request.md`;
    case "release":
      return `memory-bank/releases/${selector.version}/to-${selector.target}.md`;
    case "hotfix":
      return `memory-bank/hotfixes/${selector.name}/to-${selector.target}.md`;
  }
}

const bullets = (items: readonly string[]): string =>
  items.length === 0 ? "None." : items.map((item) => `- ${item}`).join("\n");

/**
 * EN: Title `merge(<scope>): merge <source> into <target>` and the body with the four sections.
 * RU: Заголовок `merge(<scope>): merge <source> into <target>` и тело с четырьмя разделами.
 */
export function composeMergeRequest(input: ComposeInput): {
  title: string;
  body: string;
} {
  const summary = input.summary?.trim() ?? "";
  const list = renderChangeList(input.changes);
  const sections: [string, string][] = [
    [
      "Summary",
      summary === "" ? `Merge ${input.source} into ${input.target}.` : summary,
    ],
    ["Changes per module", list === "" ? "None." : list],
    ["Breaking changes", bullets(input.breaking)],
    ["Verification", bullets(input.verification)],
  ];
  return {
    title: `merge(${input.scope}): merge ${input.source} into ${input.target}`,
    body: `${sections.map(([name, text]) => `## ${name}\n\n${text}`).join("\n\n")}\n`,
  };
}

/**
 * EN: Writes the file atomically at the absolute `path`, creating its directories.
 * RU: Атомарно записывает файл по абсолютному пути `path`, создавая каталоги.
 */
export async function writeMergeRequestFile(
  path: string,
  file: MergeRequestFile,
): Promise<void> {
  const document = FrontmatterDocument.parse("---\n---\n");
  document.set("schema", SCHEMA);
  document.set("source", file.source);
  document.set("target", file.target);
  document.set("title", file.title);
  if (file.tag !== undefined) {
    document.set("tag", file.tag);
  }
  await mkdir(dirname(path), { recursive: true });
  await writeAtomic(
    path,
    Buffer.concat([document.toBytes(), Buffer.from(`\n${file.body}`, "utf8")]),
  );
}

// EN: A string value of the frontmatter; any other type is refused (exit 3).
// RU: Строковое значение frontmatter; значение другого типа отклоняется (код 3).
function textOf(
  document: FrontmatterDocument,
  key: string,
  path: string,
): string {
  const value = document.get(key);
  if (typeof value !== "string" || value === "") {
    throw new RefusalError(
      `${path}: frontmatter key ${key} must be a non-empty string`,
    );
  }
  return value;
}

/**
 * EN: Reads the file; a missing file or a wrong schema is refused (exit 3).
 * RU: Читает файл; отсутствующий файл или неверная схема отклоняются (код 3).
 */
export async function readMergeRequestFile(
  path: string,
): Promise<MergeRequestFile> {
  let bytes: Buffer;
  try {
    bytes = await readFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new RefusalError(`MR/PR file ${path} does not exist`, {
        cause: error,
      });
    }
    throw error;
  }
  let document: FrontmatterDocument;
  try {
    document = FrontmatterDocument.parse(bytes, { file: path });
  } catch (error) {
    if (error instanceof FrontmatterError || error instanceof EncodingError) {
      throw new RefusalError(
        `MR/PR file ${path} is not readable: ${error.message}`,
        {
          cause: error,
        },
      );
    }
    throw error;
  }
  if (document.get("schema") !== SCHEMA) {
    throw new RefusalError(`MR/PR file ${path}: schema must be ${SCHEMA}`);
  }
  const tag = document.get("tag");
  if (tag !== undefined && (typeof tag !== "string" || tag === "")) {
    throw new RefusalError(
      `${path}: frontmatter key tag must be a non-empty string`,
    );
  }
  const body = document.body.toString("utf8");
  return {
    source: textOf(document, "source", path),
    target: textOf(document, "target", path),
    title: textOf(document, "title", path),
    body: body.startsWith("\n") ? body.slice(1) : body,
    ...(tag === undefined ? {} : { tag }),
  };
}

/**
 * EN: Validates the text of a tool-generated MR/PR (`merge(<scope>): ...`): the type `merge` of the title is exempt
 * EN: from `commit.types`; scope, forbidden patterns and body rules of the project still apply.
 * RU: Проверяет текст MR/PR, создаваемого инструментом (`merge(<scope>): ...`): тип `merge` заголовка не проверяется
 * RU: по `commit.types`; правила scope, запрещенных шаблонов и тела проекта действуют.
 */
export function assertGeneratedMergeRequest(
  text: string,
  config: GitConfig,
  subject?: string,
): string {
  const types = config.commit.types.includes("merge")
    ? config.commit.types
    : [...config.commit.types, "merge"];
  assertValidMessage(
    text,
    {
      ...config,
      commit: { ...config.commit, types },
    },
    subject,
  );
  return text;
}
