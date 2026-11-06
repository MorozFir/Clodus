// EN: The suite commands configured by `memory-bank/git.yaml` of a commit, read from the object database rather than
// EN: from a work tree, so that a merge or a staged resolution cannot change the commands that check it.
// RU: Команды набора проверок, заданные `memory-bank/git.yaml` коммита, читаются из базы объектов, а не из рабочего
// RU: дерева, поэтому слияние или проиндексированное разрешение конфликта не может изменить проверяющие его команды.
import { parse as parseYaml } from "yaml";
import {
  DEFAULT_GIT_CONFIG,
  GitConfigError,
  validateGitConfig,
} from "../config/config.js";
import { gitText } from "../worktree/git-run.js";
import type { GitRun } from "../worktree/types.js";
import type { SuiteCommand } from "./suite.js";

// EN: Repository-relative path of the configuration file as git names it in a tree.
// RU: Путь файла конфигурации относительно репозитория, как его называет git в дереве.
const CONFIG_PATH = "memory-bank/git.yaml";

// EN: Modes of a regular file in a git tree (plain and executable).
// RU: Режимы обычного файла в дереве git (обычный и исполняемый).
const FILE_MODES: readonly string[] = ["100644", "100755"];

/**
 * EN: The suite commands of `memory-bank/git.yaml` in `commit`, validated like `loadGitConfig` validates the file for
 * EN: the repository `root`; a commit without the file gives the default commands. `cwd` is a work tree of the
 * EN: repository. A path that is not a regular file, an unreadable object, invalid YAML or an invalid configuration
 * EN: throw `GitConfigError` (exit 7); a commit that git cannot list is a refusal (exit 3).
 * RU: Команды набора из `memory-bank/git.yaml` в `commit`, проверенные так же, как `loadGitConfig` проверяет файл для
 * RU: репозитория `root`; коммит без файла дает команды по умолчанию. `cwd` - рабочее дерево репозитория. Путь, не
 * RU: являющийся обычным файлом, нечитаемый объект, неверный YAML или неверная конфигурация выбрасывают
 * RU: `GitConfigError` (код 7); коммит, который git не может перечислить, - отказ (код 3).
 */
export async function suiteCommandsAt(
  run: GitRun,
  cwd: string,
  commit: string,
  root: string,
): Promise<readonly SuiteCommand[]> {
  const source = `${commit}:${CONFIG_PATH}`;
  const listed = await gitText(
    run,
    cwd,
    ["ls-tree", "-z", "--full-tree", commit, "--", CONFIG_PATH],
    `list ${CONFIG_PATH} of ${commit}`,
  );
  const entry = listed.split("\0").find((item) => item !== "");
  if (entry === undefined) {
    return DEFAULT_GIT_CONFIG.suite.commands.map((command) => [...command]);
  }
  // EN: An entry is `<mode> <type> <object>\t<path>`.
  // RU: Запись имеет вид `<mode> <type> <object>\t<path>`.
  const meta = entry.split("\t")[0] ?? "";
  const [mode = "", type = "", object = ""] = meta.split(" ");
  if (type !== "blob" || !FILE_MODES.includes(mode) || object === "") {
    throw new GitConfigError([
      `${source}: must be a regular file (git mode ${mode}, type ${type})`,
    ]);
  }
  const read = await run(["cat-file", "blob", object], { cwd });
  if (read.status !== 0) {
    throw new GitConfigError([
      `${source}: cannot be read: git cat-file exited with ${String(read.status)}: ${read.stderr.trim()}`,
    ]);
  }
  let document: unknown;
  try {
    document = parseYaml(read.stdout);
  } catch (error) {
    throw new GitConfigError(
      [`${source}: invalid YAML: ${(error as Error).message}`],
      { cause: error },
    );
  }
  return validateGitConfig(document ?? {}, root).suite.commands;
}
