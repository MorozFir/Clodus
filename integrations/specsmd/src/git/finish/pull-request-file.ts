import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { EncodingError, FrontmatterError } from "../../shared/errors.js";
import { RefusalError } from "../errors.js";
import { isCheckConfigPath } from "../../hook/path-rules-config.js";
import { DEFAULT_GIT_CONFIG, type GitConfig } from "../config/config.js";
import {
  groupByModule,
  oneLine,
  renderChangeList,
  type Change,
  type ChangeKind,
} from "../messages/changes.js";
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
  /**
   * EN: Full per-file list (`<kind> <path>` per change, in diff order) of a condensed body; absent otherwise.
   * RU: Полный список файлов (`<kind> <path>` на изменение, в порядке diff) сжатого тела; иначе отсутствует.
   */
  readonly files?: readonly string[];
}

/**
 * EN: Size limits of the generated body: maximum length in UTF-16 code units and the file count above which a module
 * EN: is listed as counts per status.
 * RU: Ограничения размера создаваемого тела: максимальная длина в единицах UTF-16 и число файлов, выше которого модуль
 * RU: выводится как количества по статусам.
 */
export interface MergeRequestLimits {
  readonly bodyMaxLength: number;
  readonly moduleFilesThreshold: number;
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
  /** EN: Defaults: `DEFAULT_GIT_CONFIG.merge_request`. RU: По умолчанию: `DEFAULT_GIT_CONFIG.merge_request`. */
  readonly limits?: MergeRequestLimits;
}

/**
 * EN: Composed text: `condensed` tells whether the changes section was shortened; `files` is the full per-file list of
 * EN: a condensed body and is absent when the body holds the full list.
 * RU: Составленный текст: `condensed` показывает, сокращен ли раздел изменений; `files` - полный список файлов сжатого
 * RU: тела, отсутствует, если тело содержит полный список.
 */
export interface ComposedMergeRequest {
  readonly title: string;
  readonly body: string;
  readonly condensed: boolean;
  readonly files?: readonly string[];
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

const KIND_ORDER: readonly ChangeKind[] = ["A", "M", "D", "T", "U", "X"];

// EN: Counts per change kind as `A 2, M 1`; kinds without changes are omitted.
// RU: Количества по видам изменений в виде `A 2, M 1`; виды без изменений опускаются.
function countsOf(changes: readonly Change[]): string {
  return KIND_ORDER.map(
    (kind) =>
      [kind, changes.filter((change) => change.kind === kind).length] as const,
  )
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => `${kind} ${String(count)}`)
    .join(", ");
}

const HASH_SUFFIX = /-([0-9a-f]{8})$/;

// EN: True for a path below `memory-bank/bolts/<id>/` or `memory-bank/intents/<id>/` that does not belong to `scope`:
// EN: a bolt belongs to the scope when its id ends with the hash of the scope, an intent directory when it is the scope.
// RU: Истина для пути внутри `memory-bank/bolts/<id>/` или `memory-bank/intents/<id>/`, не относящегося к `scope`:
// RU: болт относится к scope, если его id оканчивается хешем scope, каталог интента - если он совпадает со scope.
function isOutsideScope(path: string, scope: string): boolean {
  const parts = path.split("/");
  const area = parts[1];
  const id = parts[2];
  if (
    parts[0] !== "memory-bank" ||
    parts.length < 4 ||
    id === undefined ||
    (area !== "bolts" && area !== "intents")
  ) {
    return false;
  }
  if (area === "intents") {
    return id !== scope;
  }
  const hash = HASH_SUFFIX.exec(scope)?.[1];
  return hash === undefined || !id.endsWith(`-${hash}`);
}

type ModuleMode = "files" | "threshold" | "all" | "total";

// EN: Text of the changes section for one condensation step.
// EN: `fold`: the files of other bolts and intents of `memory-bank/` are one summary line;
// EN: `mode`: modules above the threshold, every module or the whole list as counts.
// RU: Текст раздела изменений для одного шага сжатия.
// RU: `fold`: файлы других болтов и интентов `memory-bank/` - одна строка итога;
// RU: `mode`: модули выше порога, каждый модуль или весь список как количества.
function renderCondensed(
  changes: readonly Change[],
  scope: string,
  fold: boolean,
  mode: ModuleMode,
  threshold: number,
): string {
  if (mode === "total") {
    return changes.length === 0
      ? "None."
      : `${String(changes.length)} files changed (${countsOf(changes)})`;
  }
  const outside = fold
    ? changes.filter((change) => isOutsideScope(change.path, scope))
    : [];
  const kept = fold
    ? changes.filter((change) => !isOutsideScope(change.path, scope))
    : changes;
  const lines: string[] = [];
  for (const group of groupByModule(kept)) {
    if (
      mode === "all" ||
      (mode === "threshold" && group.changes.length > threshold)
    ) {
      lines.push(`${oneLine(group.module)}: ${countsOf(group.changes)}`);
    } else {
      lines.push(`${oneLine(group.module)}:`);
      for (const change of group.changes) {
        lines.push(`  ${change.kind} ${oneLine(change.path)}`);
      }
    }
  }
  if (outside.length > 0) {
    lines.push(
      `memory-bank bolts and intents outside ${oneLine(scope)}: ${String(outside.length)} files (${countsOf(outside)})`,
    );
  }
  return lines.length === 0 ? "None." : lines.join("\n");
}

/**
 * EN: Title `merge(<scope>): merge <source> into <target>` and the body with the four sections, plus the section of
 * EN: check configuration changes, never condensed, when there are such changes. A body longer than
 * EN: the limit is condensed step by step until it fits (files of other bolts and intents, large modules, every module,
 * EN: one total line); when the other sections alone exceed the limit, the call is refused (exit 3).
 * RU: Заголовок `merge(<scope>): merge <source> into <target>` и тело с четырьмя разделами, а при изменениях
 * RU: конфигурации проверок - еще с их разделом, который не сжимается. Тело длиннее предела
 * RU: сжимается по шагам, пока не уместится (файлы других болтов и интентов, большие модули, каждый модуль, одна
 * RU: строка итога); если остальные разделы сами превышают предел, вызов отклоняется (код 3).
 */
export function composeMergeRequest(input: ComposeInput): ComposedMergeRequest {
  const summary = input.summary?.trim() ?? "";
  const defaults = DEFAULT_GIT_CONFIG.merge_request;
  const limit = input.limits?.bodyMaxLength ?? defaults.body_max_length;
  const threshold =
    input.limits?.moduleFilesThreshold ?? defaults.module_files_threshold;
  const checkConfigs = input.changes.filter((change) =>
    isCheckConfigPath(change.path),
  );
  const build = (changesText: string): string => {
    const sections: [string, string][] = [
      [
        "Summary",
        summary === ""
          ? `Merge ${input.source} into ${input.target}.`
          : summary,
      ],
      ["Changes per module", changesText],
      ...(checkConfigs.length === 0
        ? []
        : [
            [
              "Check configuration changes",
              bullets(
                checkConfigs.map(
                  (change) => `${change.kind} ${oneLine(change.path)}`,
                ),
              ),
            ] satisfies [string, string],
          ]),
      ["Breaking changes", bullets(input.breaking)],
      ["Verification", bullets(input.verification)],
    ];
    return `${sections.map(([name, text]) => `## ${name}\n\n${text}`).join("\n\n")}\n`;
  };
  const title = `merge(${input.scope}): merge ${input.source} into ${input.target}`;
  const list = renderChangeList(input.changes);
  const full = build(list === "" ? "None." : list);
  if (full.length <= limit) {
    return { title, body: full, condensed: false };
  }
  const steps: readonly (readonly [boolean, ModuleMode])[] = [
    [true, "files"],
    [true, "threshold"],
    [true, "all"],
    [true, "total"],
  ];
  for (const [fold, mode] of steps) {
    const body = build(
      renderCondensed(input.changes, input.scope, fold, mode, threshold),
    );
    if (body.length <= limit) {
      return {
        title,
        body,
        condensed: true,
        files: input.changes.map((change) => `${change.kind} ${change.path}`),
      };
    }
  }
  throw new RefusalError(
    `merge request text without the change list is longer than the limit of ${String(limit)} characters (merge_request.body_max_length of memory-bank/git.yaml)`,
  );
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
  if (file.files !== undefined) {
    document.set("files", [...file.files]);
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
  const files = document.get("files");
  if (
    files !== undefined &&
    (!Array.isArray(files) ||
      !files.every((item): item is string => typeof item === "string"))
  ) {
    throw new RefusalError(
      `${path}: frontmatter key files must be a list of strings`,
    );
  }
  const body = document.body.toString("utf8");
  return {
    source: textOf(document, "source", path),
    target: textOf(document, "target", path),
    title: textOf(document, "title", path),
    body: body.startsWith("\n") ? body.slice(1) : body,
    ...(tag === undefined ? {} : { tag }),
    ...(files === undefined ? {} : { files }),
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
