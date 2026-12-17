// EN: Lookup of the git repository root of a directory.
// RU: Поиск корня git-репозитория для каталога.
import { execFileSync } from "node:child_process";

/**
 * EN: Returns the top-level directory of the git work tree that contains `dir`; undefined outside a repository.
 * RU: Возвращает корневой каталог рабочего дерева git, содержащего `dir`; undefined вне репозитория.
 */
export function repositoryRoot(dir: string): string | undefined {
  try {
    const top = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return top === "" ? undefined : top;
  } catch {
    // EN: git failed or is absent: not a repository.
    // RU: git завершился ошибкой или отсутствует: это не репозиторий.
    return undefined;
  }
}
