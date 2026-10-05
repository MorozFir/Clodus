// EN: Work tree file listing shared by the gates.
// RU: Перечень файлов рабочего дерева, общий для ворот.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { exec } from "../../shared/exec.js";
import { GitError } from "../../shared/errors.js";
import { globMatchAny } from "../../shared/glob.js";

/**
 * EN: Tracked and untracked (not ignored) files that exist on disk and match any pattern, sorted.
 * RU: Отслеживаемые и неотслеживаемые (не игнорируемые) файлы, существующие на диске и подходящие под любой шаблон, по порядку.
 */
export async function listWorktreeFiles(
  cwd: string,
  patterns: readonly string[],
): Promise<string[]> {
  const argv = [
    "git",
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
  ];
  const result = await exec(argv, { cwd });
  if (result.status !== 0) {
    throw new GitError(argv.slice(1), result.status, result.stderr);
  }
  const names = new Set(
    result.stdout.split("\0").filter((name) => name !== ""),
  );
  return [...names]
    .filter(
      (name) => globMatchAny(patterns, name) && existsSync(join(cwd, name)),
    )
    .sort();
}

/**
 * EN: Untracked files that are not ignored and exist on disk, sorted.
 * RU: Неотслеживаемые, не игнорируемые файлы, существующие на диске, по порядку.
 */
export async function listUntrackedFiles(cwd: string): Promise<string[]> {
  const argv = ["git", "ls-files", "-z", "--others", "--exclude-standard"];
  const result = await exec(argv, { cwd });
  if (result.status !== 0) {
    throw new GitError(argv.slice(1), result.status, result.stderr);
  }
  return result.stdout
    .split("\0")
    .filter((name) => name !== "" && existsSync(join(cwd, name)))
    .sort();
}
