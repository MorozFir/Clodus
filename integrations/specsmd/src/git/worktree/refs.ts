import { GitConfigError } from "../config/config.js";
import { RefusalError } from "../errors.js";
import { gitAcceptsBranchName } from "./ref-format.js";

// EN: Validation of ref names with `git check-ref-format --branch` before any git side effect.
// RU: Проверка имен ссылок через `git check-ref-format --branch` до любого побочного эффекта git.

/**
 * EN: Returns `name` unchanged when git accepts it as a branch name; otherwise throws a refusal (exit 3) naming `what`.
 * RU: Возвращает `name` без изменений, если git принимает его как имя ветки; иначе бросает отказ (код 3) с названием `what`.
 */
export async function assertRefName(
  name: string,
  what: string,
): Promise<string> {
  if (!(await gitAcceptsBranchName(name))) {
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
  if (!(await gitAcceptsBranchName(value))) {
    throw new GitConfigError([
      `${key}: "${value}" is not a valid git branch name (git check-ref-format --branch refuses it)`,
    ]);
  }
  return value;
}
