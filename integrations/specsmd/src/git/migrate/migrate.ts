import { isDeepStrictEqual } from "node:util";
import { lstat, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { stringify } from "yaml";
import { formatError } from "../../shared/errors.js";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import type { GitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import {
  BOLT_BLOCK_KEYS,
  GIT_STATE_V2,
  INTENT_BLOCK_KEYS,
  assertNotSymlink,
  parseGitBlock,
  type GitBlock,
} from "../state/git-state.js";
import { IntegrationHistory } from "../state/integration.js";
import { defaultGitRun } from "../worktree/git-run.js";

// EN: Migration of the `git:` blocks of `memory-bank/intents/*/requirements.md` and `memory-bank/bolts/*/bolt.md` of the
// EN: current work tree to schema `aidlc-git-state/v2`: every file is planned first, refusals stop the run before any
// EN: write, and each changed file is rewritten atomically with only the bytes of its block changed.
// RU: Миграция блоков `git:` файлов `memory-bank/intents/*/requirements.md` и `memory-bank/bolts/*/bolt.md` текущего
// RU: рабочего дерева на схему `aidlc-git-state/v2`: сначала планируется каждый файл, отказы останавливают запуск до
// RU: любой записи, и каждый измененный файл атомарно переписывается с изменением только байтов его блока.

/**
 * EN: Kind of a migrated file.
 * RU: Вид мигрируемого файла.
 */
export type MigrationKind = "intent" | "bolt";

/**
 * EN: One file that the migration changes: its repository-relative path, the keys of its block removed and added, and
 * EN: the bytes before and after the migration.
 * RU: Один файл, который меняет миграция: путь относительно корня репозитория, удаляемые и добавляемые ключи блока и
 * RU: байты до и после миграции.
 */
export interface MigrationFile {
  readonly path: string;
  readonly kind: MigrationKind;
  readonly removed: readonly string[];
  readonly added: readonly string[];
  /** EN: Bytes of the file when it was planned. RU: Байты файла в момент планирования. */
  readonly before: Buffer;
  /** EN: Bytes written by the migration. RU: Байты, записываемые миграцией. */
  readonly after: Buffer;
}

/**
 * EN: Plan of a migration run: the files to change, the complete bolts without an integration, warnings, and refusals
 * EN: (integration mismatch, unmerged old work branch, unparsable frontmatter, symbolic link, uncommitted file).
 * RU: План запуска миграции: изменяемые файлы, завершенные болты без интеграции, предупреждения и отказы
 * RU: (несовпадение интеграции, неслитая старая рабочая ветка, неразбираемый frontmatter, символическая ссылка,
 * RU: незакоммиченный файл).
 */
export interface MigrationPlan {
  readonly files: readonly MigrationFile[];
  readonly notIntegrated: readonly string[];
  readonly warnings: readonly string[];
  readonly refusals: readonly string[];
}

/**
 * EN: Input of the planning step.
 * RU: Входные данные шага планирования.
 */
export interface MigrationOptions {
  /** EN: Root of the work tree. RU: Корень рабочего дерева. */
  readonly root: string;
  /** EN: Validated project configuration. RU: Проверенная конфигурация проекта. */
  readonly config: GitConfig;
  /** EN: Dry run: no uncommitted-files check, nothing written. RU: Пробный запуск: без проверки незакоммиченных файлов, ничего не пишется. */
  readonly dryRun: boolean;
}

// EN: Keys of the old intent blocks that schema v2 no longer has; `base_branch` gives its value to `target_branch`.
// RU: Ключи старых блоков интента, которых нет в схеме v2; `base_branch` передает свое значение в `target_branch`.
const OLD_INTENT_KEYS: readonly string[] = [
  "base_branch",
  "inception_branch",
  "inception_worktree",
  "inception_provider",
  "inception_integrated_commit",
  "operations_branch",
  "operations_worktree",
  "operations_provider",
  "operations_integrated_commit",
];

// EN: Keys of the old bolt blocks that schema v2 no longer has; the integration is derived from git instead.
// RU: Ключи старых блоков болта, которых нет в схеме v2; интеграция вместо этого выводится из git.
const OLD_BOLT_KEYS: readonly string[] = ["integrated_commit", "work_branch"];

const IDENTIFIER = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const filled = (value: string | null | undefined): string | undefined =>
  value === undefined || value === null || value === "" ? undefined : value;

// EN: A record file found in the work tree.
// RU: Файл записи, найденный в рабочем дереве.
interface Candidate {
  readonly id: string;
  readonly kind: MigrationKind;
  /** EN: Repository-relative path. RU: Путь относительно корня репозитория. */
  readonly path: string;
}

// EN: Mutable collections of one planning run.
// RU: Изменяемые коллекции одного запуска планирования.
interface Collector {
  readonly files: MigrationFile[];
  readonly notIntegrated: string[];
  readonly warnings: string[];
  readonly refusals: string[];
}

// EN: The record files of the work tree: `requirements.md` of every intent directory and `bolt.md` of every bolt
// EN: directory, sorted by id. A directory entry that is a symbolic link is refused; a name that is not an identifier
// EN: is skipped with a warning.
// RU: Файлы записей рабочего дерева: `requirements.md` каждого каталога интента и `bolt.md` каждого каталога болта,
// RU: отсортированные по id. Элемент каталога, являющийся символической ссылкой, отклоняется; имя, не являющееся
// RU: идентификатором, пропускается с предупреждением.
async function candidates(
  root: string,
  collector: Collector,
): Promise<Candidate[]> {
  const found: Candidate[] = [];
  const groups = [
    { directory: "memory-bank/intents", file: "requirements.md" },
    { directory: "memory-bank/bolts", file: "bolt.md" },
  ] as const;
  for (const group of groups) {
    const kind: MigrationKind = group.file === "bolt.md" ? "bolt" : "intent";
    let entries;
    try {
      entries = await readdir(join(root, group.directory), {
        withFileTypes: true,
      });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "ENOTDIR") {
        continue;
      }
      throw new RefusalError(
        `cannot list ${group.directory}: ${formatError(error)}`,
        { cause: error },
      );
    }
    for (const entry of entries.sort((left, right) =>
      left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
    )) {
      const path = `${group.directory}/${entry.name}`;
      if (entry.isSymbolicLink()) {
        collector.refusals.push(
          `${path} is a symbolic link; the records behind it are not migrated`,
        );
        continue;
      }
      if (!entry.isDirectory()) {
        continue;
      }
      if (!IDENTIFIER.test(entry.name)) {
        collector.warnings.push(
          `${path} is not named by an identifier; it is not migrated`,
        );
        continue;
      }
      found.push({ id: entry.name, kind, path: `${path}/${group.file}` });
    }
  }
  return found;
}

// EN: Bytes of a record; undefined when it does not exist. A symbolic link or a non-regular file is refused.
// RU: Байты записи; undefined, если ее нет. Символическая ссылка или не обычный файл отклоняются.
async function recordBytes(
  root: string,
  candidate: Candidate,
  collector: Collector,
): Promise<Buffer | undefined> {
  const file = join(root, candidate.path);
  try {
    const info = await lstat(file);
    if (info.isSymbolicLink()) {
      collector.refusals.push(
        `${candidate.path} is a symbolic link; refusing to migrate through it`,
      );
      return undefined;
    }
    if (!info.isFile()) {
      collector.refusals.push(`${candidate.path} is not a regular file`);
      return undefined;
    }
    return await readFile(file);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return undefined;
    }
    collector.refusals.push(
      `${candidate.path} cannot be read: ${formatError(error)}`,
    );
    return undefined;
  }
}

// EN: The block that the migration writes, or undefined when the record keeps its bytes.
// RU: Блок, который записывает миграция, или undefined, если запись сохраняет свои байты.
interface Target {
  readonly block: GitBlock;
  readonly removed: readonly string[];
  readonly added: readonly string[];
}

// EN: The new block from the keys of `order` taken from `values`, and the keys removed and added against `old`.
// RU: Новый блок из ключей `order`, взятых из `values`, и ключи, удаленные и добавленные относительно `old`.
function targetOf(
  old: GitBlock | undefined,
  order: readonly string[],
  values: Readonly<Record<string, string | null | undefined>>,
): Target {
  const block: Record<string, string | null> = {};
  for (const key of order) {
    const value = values[key];
    if (value !== undefined) {
      block[key] = value;
    }
  }
  const before = Object.keys(old ?? {});
  const after = Object.keys(block);
  return {
    block,
    removed: before.filter((key) => !after.includes(key)),
    added: after.filter((key) => !before.includes(key)),
  };
}

// EN: Keys of a block that belong neither to the keys of schema v2 nor to the old keys of the kind.
// RU: Ключи блока, не относящиеся ни к ключам схемы v2, ни к старым ключам вида.
function unknownKeys(block: GitBlock, kind: MigrationKind): string[] {
  const known =
    kind === "intent"
      ? [...INTENT_BLOCK_KEYS, ...OLD_INTENT_KEYS]
      : [...BOLT_BLOCK_KEYS, ...OLD_BOLT_KEYS];
  return Object.keys(block).filter((key) => !known.includes(key));
}

// EN: True when the block is of schema v2 and holds no old key: nothing to migrate.
// RU: Истина, если блок схемы v2 и не содержит старых ключей: мигрировать нечего.
function migrated(block: GitBlock, kind: MigrationKind): boolean {
  const old = kind === "intent" ? OLD_INTENT_KEYS : OLD_BOLT_KEYS;
  return (
    block["schema"] === GIT_STATE_V2 &&
    !Object.keys(block).some((key) => old.includes(key))
  );
}

// EN: The v2 intent block: the recorded `topic_branch`, `topic_worktree` and `provider` when present, and
// EN: `target_branch` from the recorded `target_branch`, else the old `base_branch`, else the project target branch.
// EN: An intent without a block gets the null block of an intent finished before topic branches were recorded.
// RU: Блок интента v2: записанные `topic_branch`, `topic_worktree` и `provider`, если они есть, и `target_branch` из
// RU: записанного `target_branch`, иначе из старого `base_branch`, иначе целевая ветка проекта. Интент без блока
// RU: получает нулевой блок интента, завершенного до записи веток topic.
function intentTarget(old: GitBlock | undefined, config: GitConfig): Target {
  if (old === undefined) {
    return targetOf(old, INTENT_BLOCK_KEYS, {
      schema: GIT_STATE_V2,
      topic_branch: null,
      target_branch: config.target_branch,
      topic_worktree: null,
    });
  }
  return targetOf(old, INTENT_BLOCK_KEYS, {
    ...old,
    schema: GIT_STATE_V2,
    target_branch:
      filled(old["target_branch"]) ??
      filled(old["base_branch"]) ??
      config.target_branch,
  });
}

// EN: The v2 bolt block: the recorded `provider`, `branch`, `worktree` and `base_commit` when present; a complete bolt
// EN: without a block gets the null block.
// RU: Блок болта v2: записанные `provider`, `branch`, `worktree` и `base_commit`, если они есть; завершенный болт без
// RU: блока получает нулевой блок.
function boltTarget(old: GitBlock | undefined): Target {
  if (old === undefined) {
    return targetOf(old, BOLT_BLOCK_KEYS, {
      schema: GIT_STATE_V2,
      provider: null,
      branch: null,
      worktree: null,
      base_commit: null,
    });
  }
  return targetOf(old, BOLT_BLOCK_KEYS, { ...old, schema: GIT_STATE_V2 });
}

// EN: A YAML scalar on one line: plain when YAML reads it back as the same string, quoted otherwise.
// RU: Скаляр YAML в одну строку: простой, если YAML читает его обратно той же строкой, иначе в кавычках.
function scalar(value: string | null): string {
  if (value === null) {
    return "null";
  }
  const text = stringify(value, { lineWidth: 0 }).replace(/\n$/, "");
  return text.includes("\n") ? JSON.stringify(value) : text;
}

// EN: The frontmatter of a record split into its bytes: the opening part up to and including the opening delimiter,
// EN: the header lines, and the closing delimiter with the body.
// RU: Frontmatter записи, разделенный на байты: начальная часть до открывающего разделителя включительно, строки
// RU: заголовка и закрывающий разделитель с телом.
interface Parts {
  readonly opening: string;
  readonly lines: string[];
  readonly closing: string;
  readonly eol: string;
}

function partsOf(text: string): Parts | undefined {
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const bare = (line: string): string => line.replace(/\r?\n$/, "");
  const first = lines[0];
  if (first === undefined || bare(first).replace(/^\uFEFF/, "") !== "---") {
    return undefined;
  }
  const end = lines.findIndex(
    (line, index) =>
      index > 0 && (bare(line) === "---" || bare(line) === "..."),
  );
  if (end === -1) {
    return undefined;
  }
  return {
    opening: first,
    lines: lines.slice(1, end),
    closing: lines.slice(end).join(""),
    eol: first.endsWith("\r\n") ? "\r\n" : "\n",
  };
}

// EN: The text with the top-level `git:` entry replaced by `block` (appended at the end of the header when there is
// EN: none); every other byte is kept. The entry is the `git:` line and the indented or blank lines that follow it,
// EN: without the trailing blank lines.
// RU: Текст, в котором запись верхнего уровня `git:` заменена на `block` (добавлена в конец заголовка, если ее нет);
// RU: все остальные байты сохраняются. Запись - строка `git:` и следующие за ней строки с отступом или пустые, без
// RU: завершающих пустых строк.
function replaceBlock(text: string, block: GitBlock): string | undefined {
  const parts = partsOf(text);
  if (parts === undefined) {
    return undefined;
  }
  const { lines, eol } = parts;
  const start = lines.findIndex((line) => /^git[ \t]*:/.test(line));
  let end = start === -1 ? lines.length : start + 1;
  if (start !== -1) {
    while (end < lines.length && /^([ \t]|\r?\n$)/.test(lines[end] ?? "")) {
      end += 1;
    }
    while (end > start + 1 && /^[ \t]*\r?\n$/.test(lines[end - 1] ?? "")) {
      end -= 1;
    }
  }
  const indent =
    start === -1
      ? "  "
      : (/^([ \t]+)\S/.exec(lines[start + 1] ?? "")?.[1] ?? "  ");
  const rendered = [
    `git:${eol}`,
    ...Object.entries(block).map(
      ([key, value]) => `${indent}${key}: ${scalar(value)}${eol}`,
    ),
  ];
  const before = lines.slice(0, start === -1 ? lines.length : start);
  const after = start === -1 ? [] : lines.slice(end);
  const last = before[before.length - 1];
  if (start === -1 && last !== undefined && !last.endsWith("\n")) {
    before[before.length - 1] = `${last}${eol}`;
  }
  return [parts.opening, ...before, ...rendered, ...after, parts.closing].join(
    "",
  );
}

// EN: The frontmatter data without the `git:` key.
// RU: Данные frontmatter без ключа `git:`.
function dataWithoutBlock(
  document: FrontmatterDocument,
): Record<string, unknown> {
  const data = document.data;
  delete data["git"];
  return data;
}

// EN: The rewritten bytes of a record, checked by parsing them back: the block must read as `block`, every other key
// EN: as before and the body must be the same bytes. Undefined when the rewrite cannot keep that.
// RU: Переписанные байты записи, проверенные обратным разбором: блок должен читаться как `block`, все остальные ключи -
// RU: как прежде, а тело - теми же байтами. Undefined, если переписывание этого не сохраняет.
function rewrite(
  path: string,
  bytes: Buffer,
  document: FrontmatterDocument,
  block: GitBlock,
): Buffer | undefined {
  const text = replaceBlock(bytes.toString("utf8"), block);
  if (text === undefined) {
    return undefined;
  }
  const after = Buffer.from(text, "utf8");
  try {
    const parsed = FrontmatterDocument.parse(after, { file: path });
    if (
      !isDeepStrictEqual(parseGitBlock(parsed.get("git")), { ...block }) ||
      !isDeepStrictEqual(
        dataWithoutBlock(parsed),
        dataWithoutBlock(document),
      ) ||
      !parsed.body.equals(document.body)
    ) {
      return undefined;
    }
  } catch {
    return undefined;
  }
  return after;
}

// EN: The full commit id of a recorded value; undefined when git cannot resolve it to a commit.
// RU: Полный id коммита записанного значения; undefined, если git не может разрешить его в коммит.
async function commitId(
  root: string,
  value: string,
): Promise<string | undefined> {
  if (value.startsWith("-")) {
    return undefined;
  }
  const result = await defaultGitRun(
    ["rev-parse", "--verify", "--quiet", `${value}^{commit}`],
    { cwd: root },
  );
  const commit = result.stdout.trim();
  return result.status === 0 && commit !== "" ? commit : undefined;
}

// EN: True when `refs/heads/<branch>` exists and its tip is not an ancestor of `HEAD`.
// RU: Истина, если `refs/heads/<branch>` существует и ее вершина не является предком `HEAD`.
async function unmergedBranch(root: string, branch: string): Promise<boolean> {
  const ref = `refs/heads/${branch}`;
  const exists = await defaultGitRun(
    ["rev-parse", "--verify", "--quiet", ref],
    { cwd: root },
  );
  if (exists.status !== 0) {
    return false;
  }
  const contained = await defaultGitRun(
    ["merge-base", "--is-ancestor", ref, "HEAD"],
    { cwd: root },
  );
  return contained.status !== 0;
}

// EN: Checks of a bolt whose block is migrated: a recorded `integrated_commit` must equal the integration derived from
// EN: the history of `HEAD`; a recorded branch of a complete bolt that exists locally must be an ancestor of `HEAD` (of
// EN: a bolt that is not complete it is reported as a warning); a complete bolt with neither is "not integrated".
// RU: Проверки болта, чей блок мигрируется: записанный `integrated_commit` должен совпадать с интеграцией, выведенной
// RU: из истории `HEAD`; записанная ветка завершенного болта, существующая локально, должна быть предком `HEAD` (для
// RU: незавершенного болта это предупреждение); завершенный болт без того и другого - "not integrated".
async function checkBolt(
  root: string,
  candidate: Candidate,
  document: FrontmatterDocument,
  old: GitBlock | undefined,
  history: () => Promise<IntegrationHistory>,
  collector: Collector,
): Promise<void> {
  const complete = document.get("status") === "complete";
  const intent = document.get("intent");
  const derived = (await history()).find(
    candidate.id,
    typeof intent === "string" ? intent : "",
  );
  const recorded = filled(old?.["integrated_commit"]);
  if (recorded !== undefined) {
    const commit = await commitId(root, recorded);
    if (derived === null || commit !== derived.commit) {
      collector.refusals.push(
        `bolt ${candidate.id}: the recorded integrated_commit ${recorded} differs from the integration derived from git (${derived === null ? "none reachable from HEAD" : derived.commit})`,
      );
    }
  } else if (complete && derived === null) {
    collector.notIntegrated.push(candidate.id);
  }
  const branches = new Set(
    [filled(old?.["branch"]), filled(old?.["work_branch"])].filter(
      (branch): branch is string => branch !== undefined,
    ),
  );
  for (const branch of branches) {
    if (!(await unmergedBranch(root, branch))) {
      continue;
    }
    if (complete) {
      collector.refusals.push(
        `bolt ${candidate.id}: the recorded work branch ${branch} exists locally and is not merged into HEAD`,
      );
    } else {
      collector.warnings.push(
        `bolt ${candidate.id}: the recorded work branch ${branch} is not merged into HEAD; the bolt is still running`,
      );
    }
  }
}

// EN: Plans one record: the file to write, or nothing when it is migrated already, planned, or has unknown keys.
// RU: Планирует одну запись: файл для записи или ничего, если она уже мигрирована, запланирована или имеет неизвестные
// RU: ключи.
async function planRecord(
  options: MigrationOptions,
  candidate: Candidate,
  history: () => Promise<IntegrationHistory>,
  collector: Collector,
): Promise<void> {
  const bytes = await recordBytes(options.root, candidate, collector);
  if (bytes === undefined) {
    return;
  }
  let document: FrontmatterDocument;
  try {
    document = FrontmatterDocument.parse(bytes, { file: candidate.path });
  } catch (error) {
    collector.refusals.push(
      `${candidate.path}: the frontmatter cannot be parsed (${formatError(error)})`,
    );
    return;
  }
  const raw = document.get("git");
  const old = parseGitBlock(raw);
  if (old === undefined && raw !== undefined && raw !== null) {
    collector.refusals.push(`${candidate.path}: the git key is not a mapping`);
    return;
  }
  if (old !== undefined) {
    const unknown = unknownKeys(old, candidate.kind);
    if (unknown.length > 0) {
      collector.warnings.push(
        `${candidate.path}: the git block has the unknown keys ${unknown.join(", ")}; it is left unchanged`,
      );
      return;
    }
    if (migrated(old, candidate.kind)) {
      return;
    }
  }
  if (
    candidate.kind === "bolt" &&
    old === undefined &&
    document.get("status") !== "complete"
  ) {
    return;
  }
  const target =
    candidate.kind === "intent"
      ? intentTarget(old, options.config)
      : boltTarget(old);
  const after = rewrite(candidate.path, bytes, document, target.block);
  if (after === undefined) {
    collector.refusals.push(
      `${candidate.path}: the git block cannot be rewritten without changing the rest of the frontmatter`,
    );
    return;
  }
  if (candidate.kind === "bolt") {
    await checkBolt(options.root, candidate, document, old, history, collector);
  }
  collector.files.push({
    path: candidate.path,
    kind: candidate.kind,
    removed: target.removed,
    added: target.added,
    before: bytes,
    after,
  });
}

// EN: The files among `paths` that `git status` reports as modified, staged or untracked.
// RU: Файлы из `paths`, которые `git status` сообщает как измененные, проиндексированные или неотслеживаемые.
async function uncommitted(
  root: string,
  paths: readonly string[],
): Promise<string[]> {
  if (paths.length === 0) {
    return [];
  }
  const result = await defaultGitRun(
    [
      "status",
      "--porcelain=v1",
      "-z",
      "--untracked-files=all",
      "--no-renames",
      "--",
      ...paths.map((path) => `:(literal)${path}`),
    ],
    { cwd: root },
  );
  if (result.status !== 0) {
    throw new RefusalError(
      `cannot read git status of the files to migrate: ${result.stderr.trim()}`,
    );
  }
  return result.stdout
    .split("\0")
    .filter((entry) => entry.length > 3)
    .map((entry) => entry.slice(3))
    .filter((path) => paths.includes(path));
}

/**
 * EN: Plans the migration of every intent and bolt record of the work tree without writing anything.
 * RU: Планирует миграцию каждой записи интента и болта рабочего дерева, ничего не записывая.
 */
export async function planMigration(
  options: MigrationOptions,
): Promise<MigrationPlan> {
  const collector: Collector = {
    files: [],
    notIntegrated: [],
    warnings: [],
    refusals: [],
  };
  let history: Promise<IntegrationHistory> | undefined;
  const historyOf = (): Promise<IntegrationHistory> => {
    history ??= IntegrationHistory.read(options.root, "HEAD");
    return history;
  };
  for (const candidate of await candidates(options.root, collector)) {
    await planRecord(options, candidate, historyOf, collector);
  }
  if (!options.dryRun) {
    const dirty = await uncommitted(
      options.root,
      collector.files.map((file) => file.path),
    );
    for (const path of dirty) {
      collector.refusals.push(
        `${path} has uncommitted changes; commit or discard them before the migration`,
      );
    }
  }
  return collector;
}

/**
 * EN: Writes the files of a plan that has no refusal; each file is replaced atomically. A file whose bytes changed
 * EN: since the plan, or that became a symbolic link, is refused before anything is written.
 * RU: Записывает файлы плана без отказов; каждый файл заменяется атомарно. Файл, байты которого изменились после
 * RU: планирования или который стал символической ссылкой, отклоняется до любой записи.
 */
export async function applyMigration(
  root: string,
  plan: MigrationPlan,
): Promise<void> {
  if (plan.refusals.length > 0) {
    throw new RefusalError(
      `the migration has refusals and writes nothing: ${plan.refusals.join("; ")}`,
    );
  }
  for (const file of plan.files) {
    const absolute = join(root, file.path);
    await assertNotSymlink(absolute);
    const current = await readFile(absolute);
    if (!current.equals(file.before)) {
      throw new RefusalError(
        `${file.path} changed after the migration was planned; nothing written`,
      );
    }
  }
  for (const file of plan.files) {
    await writeAtomic(join(root, file.path), file.after);
  }
}
