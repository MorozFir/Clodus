import type { CommandSpec } from "../../shared/cli.js";
import { NotImplementedError } from "../migrate/migrate.js";

// EN: Command `migrate`: rewrites the `git:` blocks of the intents and bolts of the current work tree to schema
// EN: `aidlc-git-state/v2` without committing; `--dry-run` only reports the files that would change.
// RU: Команда `migrate`: переписывает блоки `git:` интентов и болтов текущего рабочего дерева на схему
// RU: `aidlc-git-state/v2` без коммита; `--dry-run` только сообщает файлы, которые изменились бы.

export function createMigrateCommand(): CommandSpec {
  return {
    name: "migrate",
    summary:
      "Rewrite the git blocks of intents and bolts of the work tree to schema aidlc-git-state/v2",
    options: {
      "dry-run": {
        type: "boolean",
        description: "Report the files that would change and write nothing",
      },
    },
    run: () => Promise.reject(new NotImplementedError("migrate")),
  };
}
