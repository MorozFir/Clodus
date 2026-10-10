// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.

/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/require-await */
// EN: The `git:` block of the frontmatter of `requirements.md` and `bolt.md`: reading and atomic writing.
// RU: Блок `git:` во frontmatter `requirements.md` и `bolt.md`: чтение и атомарная запись.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Values of the `git:` block; a key that is recorded as empty is null.
 * RU: Значения блока `git:`; ключ, записанный пустым, равен null.
 */
export type GitBlock = Readonly<Record<string, string | null>>;

/**
 * EN: The `git:` block of the file, or undefined when the file has none (legacy artifacts).
 * RU: Блок `git:` файла либо undefined, если его нет (устаревшие артефакты).
 */
export async function readGitBlock(
  _file: string,
): Promise<GitBlock | undefined> {
  throw new NotImplementedError();
}

/**
 * EN: Sets the keys of `patch` in the `git:` block atomically; every other key and comment keeps its bytes.
 * RU: Атомарно задает ключи `patch` в блоке `git:`; остальные ключи и комментарии сохраняют свои байты.
 */
export async function writeGitBlock(
  _file: string,
  _patch: GitBlock,
): Promise<void> {
  throw new NotImplementedError();
}
