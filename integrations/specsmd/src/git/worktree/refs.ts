import { exec } from "../../shared/exec.js";
import { GitConfigError } from "../config/config.js";
import { RefusalError } from "../errors.js";

// EN: Validation of ref names with `git check-ref-format --branch` before any git side effect.
// RU: Проверка имен ссылок через `git check-ref-format --branch` до любого побочного эффекта git.

// EN: True when git accepts the name as a branch name and does not rewrite it (no `@{-1}` shorthand).
// RU: Истина, если git принимает имя как имя ветки и не переписывает его (без сокращения `@{-1}`).
async function acceptedByGit(name: string): Promise<boolean> {
  if (name === "" || name.startsWith("-")) {
    return false;
  }
  const result = await exec(["git", "check-ref-format", "--branch", name], {
    env: { GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
  });
  return result.status === 0 && result.stdout.trim() === name;
}

/**
 * EN: Returns `name` unchanged when git accepts it as a branch name; otherwise throws a refusal (exit 3) naming `what`.
 * RU: Возвращает `name` без изменений, если git принимает его как имя ветки; иначе бросает отказ (код 3) с названием `what`.
 */
export async function assertRefName(
  name: string,
  what: string,
): Promise<string> {
  if (!(await acceptedByGit(name))) {
    throw new RefusalError(
      `invalid ${what} "${name}": git check-ref-format --branch refuses it`,
    );
  }
  return name;
}

/**
 * EN: Same check for a value of `memory-bank/git.yaml`: throws a configuration error (exit 7) naming `key`.
 * RU: Та же проверка для значения `memory-bank/git.yaml`: бросает ошибку конфигурации (код 7) с названием `key`.
 */
export async function assertConfigRefName(
  value: string,
  key: string,
): Promise<string> {
  if (!(await acceptedByGit(value))) {
    throw new GitConfigError([
      `${key}: "${value}" is not a valid git branch name (git check-ref-format --branch refuses it)`,
    ]);
  }
  return value;
}
