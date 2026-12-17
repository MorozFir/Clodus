import { exec } from "../../shared/exec.js";

// EN: The branch-name check of git (`git check-ref-format --branch`) without any error type, so that both the
// EN: configuration loader and the ref assertions can use it without importing each other.
// RU: Проверка имени ветки средствами git (`git check-ref-format --branch`) без типов ошибок, чтобы ее могли использовать
// RU: и загрузчик конфигурации, и проверки ссылок, не импортируя друг друга.

/**
 * EN: True when git accepts the name as a branch name and does not rewrite it (no `@{-1}` shorthand).
 * RU: Истина, если git принимает имя как имя ветки и не переписывает его (без сокращения `@{-1}`).
 */
export async function gitAcceptsBranchName(name: string): Promise<boolean> {
  if (name === "" || name.startsWith("-")) {
    return false;
  }
  const result = await exec(["git", "check-ref-format", "--branch", name], {
    env: { GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
  });
  return result.status === 0 && result.stdout.trim() === name;
}
