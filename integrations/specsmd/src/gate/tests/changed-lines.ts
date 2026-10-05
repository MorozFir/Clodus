// EN: Added and changed production lines since the base commit (design 4.14 step 5).
// RU: Добавленные и измененные строки продуктового кода с базового коммита (п. 4.14, шаг 5).
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { globMatchAny } from "../../shared/glob.js";
import { diffUnified0 } from "../../shared/git.js";
import { parseAddedLines } from "./parse-diff-lines.js";
import { listUntrackedFiles } from "./worktree.js";

/**
 * EN: `git diff -U0 <base>` added lines of tracked files plus every line of untracked files, limited to the globs.
 * EN: Files that also match `excludeGlobs` (test files) and deleted files do not appear.
 * RU: Добавленные строки `git diff -U0 <base>` отслеживаемых файлов плюс все строки неотслеживаемых файлов в пределах шаблонов.
 * RU: Файлы, подходящие под `excludeGlobs` (файлы тестов), и удаленные файлы не попадают в результат.
 */
export async function changedProductionLines(
  cwd: string,
  baseCommit: string,
  globs: readonly string[],
  excludeGlobs: readonly string[] = [],
): Promise<Map<string, number[]>> {
  const isProduction = (file: string): boolean =>
    globMatchAny(globs, file) && !globMatchAny(excludeGlobs, file);
  const changed = new Map<string, number[]>();
  const diff = await diffUnified0(cwd, { base: baseCommit });
  for (const [file, lines] of parseAddedLines(diff)) {
    if (isProduction(file) && existsSync(join(cwd, file))) {
      changed.set(file, lines);
    }
  }
  for (const file of await listUntrackedFiles(cwd)) {
    if (isProduction(file) && !changed.has(file)) {
      const text = await readFile(join(cwd, file), "utf8");
      const count =
        text === ""
          ? 0
          : text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
      if (count > 0) {
        changed.set(
          file,
          Array.from({ length: count }, (_unused, index) => index + 1),
        );
      }
    }
  }
  return new Map([...changed].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * EN: The text of the given lines of each file.
 * RU: Текст указанных строк каждого файла.
 */
export async function readLines(
  cwd: string,
  changed: ReadonlyMap<string, readonly number[]>,
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  for (const [file, numbers] of changed) {
    const all = (await readFile(join(cwd, file), "utf8")).split("\n");
    result.set(
      file,
      numbers.map((number) => all[number - 1] ?? ""),
    );
  }
  return result;
}
