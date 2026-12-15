// EN: Commands `aidlc-models free block` and `free unblock`: write and clear the cooldown state of free routing.
// RU: Команды `aidlc-models free block` и `free unblock`: запись и снятие паузы бесплатной маршрутизации.
import type { CommandSpec } from "../../shared/cli.js";
import { defaultFreeRouting } from "../config/free-routing.js";
import { blockFree, clearCooldown, STATE_FILE } from "../state/cooldown.js";
import { loadLayers } from "./context.js";

const block: CommandSpec = {
  name: "block",
  summary:
    "Block free routing for cooldown_minutes (used by the fallback after a limit error)",
  options: {
    reason: {
      type: "string",
      required: true,
      valueName: "text",
      description: "Reason recorded in the state file",
    },
  },
  run: async (context) => {
    const layers = loadLayers(context.cwd);
    const minutes = (layers.project.free_routing ?? defaultFreeRouting())
      .cooldown_minutes;
    const state = await blockFree(
      layers.root,
      minutes,
      context.requireString("reason"),
      new Date(),
    );
    return {
      result: { file: STATE_FILE, ...state },
      text: `blocked until ${state.blocked_until}\n`,
    };
  },
};

const unblock: CommandSpec = {
  name: "unblock",
  summary: "Clear the block of free routing (after a successful free run)",
  run: async (context) => {
    await clearCooldown(loadLayers(context.cwd).root);
    return { result: { file: STATE_FILE }, text: "unblocked\n" };
  },
};

export const freeCommand: CommandSpec = {
  name: "free",
  summary: "Cooldown state of free model routing",
  subcommands: [block, unblock],
};
