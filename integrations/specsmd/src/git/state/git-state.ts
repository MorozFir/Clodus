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
 * EN: Values of the `git:` block; a key that is recorded as empty is null.
 * RU: Значения блока `git:`; ключ, записанный пустым, равен null.
 */
export type GitBlock = Readonly<Record<string, string | null>>;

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
 * EN: The `git:` block of the file, or undefined when the file has none (legacy artifacts).
 * RU: Блок `git:` файла либо undefined, если его нет (устаревшие артефакты).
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
