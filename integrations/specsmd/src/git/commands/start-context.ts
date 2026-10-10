import type { OrcaClient } from "../worktree/types.js";

// EN: Dependencies shared by the commands that create branches and worktrees.
// RU: Зависимости, общие для команд, создающих ветки и worktree.

export interface GitCliDeps {
  /** EN: Orca client; the real client that runs `orca` by default. RU: Клиент Orca; по умолчанию настоящий клиент, запускающий `orca`. */
  readonly orca?: OrcaClient;
  /** EN: Clock of the git events; the system clock by default. RU: Часы событий git; по умолчанию системные. */
  readonly now?: () => Date;
}
