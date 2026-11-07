// EN: The suite commands configured by `memory-bank/git.yaml` of a commit, read from the object database rather than
// EN: from a work tree, so that a merge or a staged resolution cannot change the commands that check it.
// RU: Команды набора проверок, заданные `memory-bank/git.yaml` коммита, читаются из базы объектов, а не из рабочего
// RU: дерева, поэтому слияние или проиндексированное разрешение конфликта не может изменить проверяющие его команды.
import { parse as parseYaml } from "yaml";
import { GitConfigError, validateGitConfig } from "../config/config.js";
import { gitText } from "../worktree/git-run.js";
import { gitAcceptsBranchName } from "../worktree/ref-format.js";
import type { GitRun } from "../worktree/types.js";
import type { SuiteCommand } from "./suite.js";

// EN: Repository-relative path of the configuration file as git names it in a tree.
// RU: Путь файла конфигурации относительно репозитория, как его называет git в дереве.
const CONFIG_PATH = "memory-bank/git.yaml";

/**
 * EN: The suite commands of `memory-bank/git.yaml` in `commit`, validated against the repository work tree `cwd`.
 * EN: The committed blob is parsed in memory; a commit without the file gives the default commands. An invalid file
 * EN: throws `GitConfigError` (exit 7); a commit that git cannot list or read is a refusal (exit 3).
 * RU: Команды набора из `memory-bank/git.yaml` в `commit`, проверенные относительно рабочего дерева репозитория `cwd`.
 * RU: Блоб коммита разбирается в памяти; коммит без файла дает команды по умолчанию. Неверный файл выбрасывает
 * RU: `GitConfigError` (код 7); коммит, который git не может перечислить или прочитать, - отказ (код 3).
 */
export async function suiteCommandsAt(
  run: GitRun,
  cwd: string,
  commit: string,
): Promise<readonly SuiteCommand[]> {
  const listed = await gitText(
    run,
    cwd,
    ["ls-tree", "--name-only", "--full-tree", commit, "--", CONFIG_PATH],
    `list ${CONFIG_PATH} of ${commit}`,
  );
  let document: unknown = {};
  if (listed.trim() !== "") {
    const text = await gitText(
      run,
      cwd,
      ["cat-file", "blob", `${commit}:${CONFIG_PATH}`],
      `read ${CONFIG_PATH} of ${commit}`,
    );
    try {
      document = parseYaml(text);
    } catch (error) {
      throw new GitConfigError(
        [
          `${CONFIG_PATH} of ${commit}: invalid YAML: ${(error as Error).message}`,
        ],
        { cause: error },
      );
    }
  }
  const config = validateGitConfig(document ?? {}, cwd);
  // EN: Preserve the loader's git-level validation in addition to the shared schema validation.
  // RU: Сохраняет проверку имен средствами git из загрузчика в дополнение к общей проверке схемы.
  const checked = [
    ["target_branch", config.target_branch],
    ["remote", config.remote],
  ] as const;
  const accepted = await Promise.all(
    checked.map(([, value]) => gitAcceptsBranchName(value)),
  );
  const problems = checked
    .filter((_, index) => accepted[index] !== true)
    .map(
      ([key, value]) =>
        `${key}: "${value}" is not a valid git branch name (git check-ref-format --branch refuses it)`,
    );
  if (problems.length > 0) {
    throw new GitConfigError(problems);
  }
  return config.suite.commands;
}
