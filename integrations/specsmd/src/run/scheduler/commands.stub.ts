// EN: Commands of the scheduler bolt (`plan`, `next`, `state`, `cleanup`), not implemented yet: exit 1 with
// EN: `aidlc-run <command>: not implemented (unit bolt-execution)`.
// RU: Команды болта планировщика (`plan`, `next`, `state`, `cleanup`), пока не реализованы: код 1 с
// RU: `aidlc-run <command>: not implemented (unit bolt-execution)`.
import type { CommandSpec } from "../../shared/cli.js";
import { NotImplementedError } from "../types.js";

/**
 * EN: The scheduler command stubs (stub).
 * RU: Заглушки команд планировщика (заглушка).
 */
export function schedulerStubCommands(): readonly CommandSpec[] {
  throw new NotImplementedError("schedulerStubCommands");
}
