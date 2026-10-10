// EN: Git rules of the Bash guard (FR-16): protected branches, branch names, force push, commit messages, human-only publish.
// RU: Правила git защиты Bash (FR-16): защищенные ветки, имена веток, force push, сообщения коммитов, публикация только человеком.
import type { Caller } from "./path-rules.js";
import type { Decision } from "./types.js";

export interface GitContext {
  readonly root: string;
  readonly cwd: string;
  readonly caller: Caller;
}

// EN: Sentinel of the red gate: a stub body fails with this error until the implementation replaces it.
// RU: Маркер красных ворот: тело заглушки падает с этой ошибкой, пока его не заменит реализация.
class NotImplementedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Decision of the git rules for a Bash command line.
 * RU: Решение правил git для командной строки Bash.
 */
export function checkGit(command: string, ctx: GitContext): Promise<Decision> {
  return Promise.reject(
    new NotImplementedError(`checkGit(${command}) in ${ctx.cwd}`),
  );
}
