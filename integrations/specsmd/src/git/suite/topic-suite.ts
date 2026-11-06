// EN: The suite commands configured by `memory-bank/git.yaml` of a commit, read from the object database rather than
// EN: from a work tree, so that a merge or a staged resolution cannot change the commands that check it.
// RU: Команды набора проверок, заданные `memory-bank/git.yaml` коммита, читаются из базы объектов, а не из рабочего
// RU: дерева, поэтому слияние или проиндексированное разрешение конфликта не может изменить проверяющие его команды.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadGitConfig } from "../config/config.js";
import { gitText } from "../worktree/git-run.js";
import type { GitRun } from "../worktree/types.js";
import type { SuiteCommand } from "./suite.js";

// EN: Repository-relative path of the configuration file as git names it in a tree.
// RU: Путь файла конфигурации относительно репозитория, как его называет git в дереве.
const CONFIG_PATH = "memory-bank/git.yaml";

/**
 * EN: The suite commands of `memory-bank/git.yaml` in `commit`. The blob is written to a private temporary directory and
 * EN: loaded by `loadGitConfig`, so the validation is the one of every command; a commit without the file gives the
 * EN: default commands. `cwd` is a work tree of the repository. An invalid file throws `GitConfigError` (exit 7); a
 * EN: commit that git cannot list or read is a refusal (exit 3).
 * RU: Команды набора из `memory-bank/git.yaml` в `commit`. Блоб записывается в приватный временный каталог и
 * RU: загружается `loadGitConfig`, поэтому проверка та же, что у любой команды; коммит без файла дает команды по
 * RU: умолчанию. `cwd` - рабочее дерево репозитория. Неверный файл выбрасывает `GitConfigError` (код 7); коммит,
 * RU: который git не может перечислить или прочитать, - отказ (код 3).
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
  const directory = await mkdtemp(join(tmpdir(), "aidlc-suite-config-"));
  try {
    if (listed.trim() !== "") {
      const text = await gitText(
        run,
        cwd,
        ["cat-file", "blob", `${commit}:${CONFIG_PATH}`],
        `read ${CONFIG_PATH} of ${commit}`,
      );
      await mkdir(join(directory, "memory-bank"));
      await writeFile(join(directory, CONFIG_PATH), text, { mode: 0o600 });
    }
    return (await loadGitConfig(directory)).suite.commands;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
