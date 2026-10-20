// EN: Commands of the unit human-interface (`ask`, `inbox`, `answer`), not implemented yet: exit 1 with
// EN: `aidlc-run <command>: not implemented (unit human-interface)`.
// RU: Команды модуля human-interface (`ask`, `inbox`, `answer`), пока не реализованы: код 1 с
// RU: `aidlc-run <command>: not implemented (unit human-interface)`.
import type { CommandSpec } from "../../shared/cli.js";
import { NotImplementedError } from "../types.js";

/**
 * EN: The question command stubs (stub).
 * RU: Заглушки команд вопросов (заглушка).
 */
export function questionStubCommands(): readonly CommandSpec[] {
  throw new NotImplementedError("questionStubCommands");
}
