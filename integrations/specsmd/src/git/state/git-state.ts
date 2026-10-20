import { existsSync } from "node:fs";
import { lstat, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { RefusalError } from "../errors.js";
import {
  FrontmatterDocument,
  readFrontmatter,
  writeFrontmatter,
} from "../../shared/frontmatter.js";

// EN: The `git:` block of the frontmatter of `requirements.md` and `bolt.md`: reading and atomic writing.
// RU: Блок `git:` во frontmatter `requirements.md` и `bolt.md`: чтение и атомарная запись.

/**
 * EN: Value of the `schema` key of the blocks written by `intent start` and `bolt start`.
 * RU: Значение ключа `schema` блоков, записываемых `intent start` и `bolt start`.
 */
export const GIT_STATE_V2 = "aidlc-git-state/v2";

/**
 * EN: Keys of an intent block of schema `aidlc-git-state/v2`, in the order they are written.
 * RU: Ключи блока интента схемы `aidlc-git-state/v2` в порядке записи.
 */
export const INTENT_BLOCK_KEYS: readonly string[] = [
  "schema",
  "topic_branch",
  "target_branch",
  "topic_worktree",
  "provider",
];

/**
 * EN: Keys of a bolt block of schema `aidlc-git-state/v2`, in the order they are written.
 * RU: Ключи блока болта схемы `aidlc-git-state/v2` в порядке записи.
 */
export const BOLT_BLOCK_KEYS: readonly string[] = [
  "schema",
  "provider",
  "branch",
  "worktree",
  "base_commit",
];

/**
 * EN: Values of the `git:` block; a key that is recorded as empty is null.
 * RU: Значения блока `git:`; ключ, записанный пустым, равен null.
 */
export type GitBlock = Readonly<Record<string, string | null>>;

/**
 * EN: True when the block carries the marker `schema: aidlc-git-state/v2`.
 * RU: Истина, если блок несет метку `schema: aidlc-git-state/v2`.
 */
export function isStateV2(block: GitBlock | undefined): block is GitBlock {
  return block?.["schema"] === GIT_STATE_V2;
}

/**
 * EN: Refusal text for an intent whose `requirements.md` has no block of schema `aidlc-git-state/v2`.
 * RU: Текст отказа для интента, чей `requirements.md` не имеет блока схемы `aidlc-git-state/v2`.
 */
export function unmigratedIntentMessage(intent: string): string {
  return `intent ${intent} has no git block of schema ${GIT_STATE_V2}; run aidlc-git migrate`;
}

// EN: The block as a plain map; scalar values other than strings are kept as their text.
// RU: Блок как обычное отображение; скалярные значения, не являющиеся строками, сохраняются как текст.
export function parseGitBlock(
  value: unknown,
): Record<string, string | null> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const block: Record<string, string | null> = {};
  for (const [key, item] of Object.entries(value)) {
    block[key] =
      item === null || item === undefined
        ? null
        : typeof item === "string"
          ? item
          : String(item);
  }
  return block;
}

/**
 * EN: The `git:` block of the file, or undefined when the file has none (records not migrated, planned bolts).
 * RU: Блок `git:` файла либо undefined, если его нет (немигрированные записи, запланированные болты).
 */
export async function readGitBlock(
  file: string,
): Promise<GitBlock | undefined> {
  return parseGitBlock((await readFrontmatter(file)).get("git"));
}

/**
 * EN: Refuses (exit 3) a target that is a symbolic link, also a dangling one: the write must not leave its directory.
 * RU: Отклоняет (код 3) цель, являющуюся символической ссылкой, в том числе висячей: запись не должна выходить за
 * RU: свой каталог.
 */
export async function assertNotSymlink(file: string): Promise<void> {
  try {
    if ((await lstat(file)).isSymbolicLink()) {
      throw new RefusalError(
        `${file} is a symbolic link; refusing to write through it`,
      );
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
}

/**
 * EN: Sets the keys of `patch` in the `git:` block atomically; every other key and comment keeps its bytes. With
 * EN: `replace` the block holds exactly the keys of `patch`. A missing file is created with a frontmatter that holds
 * EN: only the block.
 * RU: Атомарно задает ключи `patch` в блоке `git:`; остальные ключи и комментарии сохраняют свои байты. С `replace`
 * RU: блок содержит ровно ключи `patch`. Отсутствующий файл создается с frontmatter, содержащим только блок.
 */
export async function writeGitBlock(
  file: string,
  patch: GitBlock,
  options: { readonly replace?: boolean } = {},
): Promise<void> {
  await assertNotSymlink(file);
  let document: FrontmatterDocument;
  if (existsSync(file)) {
    document = await readFrontmatter(file);
  } else {
    await mkdir(dirname(file), { recursive: true });
    document = FrontmatterDocument.parse("---\n---\n", { file });
  }
  document.set(
    "git",
    options.replace === true
      ? { ...patch }
      : { ...parseGitBlock(document.get("git")), ...patch },
  );
  await writeFrontmatter(file, document);
}
