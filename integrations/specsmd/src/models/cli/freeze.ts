// EN: Command `aidlc-models freeze`: writes the frozen assignment `models/assignment.json` of a bolt.
// RU: Команда `aidlc-models freeze`: записывает замороженное назначение `models/assignment.json` болта.
import { join } from "node:path";
import type { CommandSpec } from "../../shared/cli.js";
import {
  ASSIGNMENT_FILE,
  freezeBolt,
  readFrozenAssignment,
} from "../resolve/freeze.js";
import {
  contextFor,
  loadBolt,
  loadLayers,
  relativeTo,
  withBoltFileAsync,
} from "./context.js";

export const freezeCommand: CommandSpec = {
  name: "freeze",
  summary:
    "Freeze the model assignment of every stage of a bolt into models/assignment.json",
  options: {
    bolt: {
      type: "string",
      required: true,
      valueName: "id",
      description: "Bolt id",
    },
    force: {
      type: "boolean",
      description: "Replace an existing frozen assignment",
    },
    client: {
      type: "string",
      valueName: "id",
      description: "Client of the catalogue (default: the configured one)",
    },
  },
  run: async (context) => {
    const layers = loadLayers(context.cwd);
    const base = contextFor(layers, context.getString("client"));
    const bolt = await loadBolt(layers, base, context.requireString("bolt"));
    // EN: An existing file must belong to this bolt before it is refused or replaced.
    // RU: Существующий файл должен принадлежать этому болту, прежде чем его отвергнут или заменят.
    readFrozenAssignment(bolt.dir, bolt.id);
    const frozen = await withBoltFileAsync(bolt.file, () =>
      freezeBolt({
        ...base,
        bolt: bolt.models,
        boltDir: bolt.dir,
        boltId: bolt.id,
        boltType: bolt.type,
        root: layers.root,
        force: context.getFlag("force"),
      }),
    );
    const file = relativeTo(layers.root, join(bolt.dir, ASSIGNMENT_FILE));
    const stages = Object.keys(frozen.stages).sort();
    return {
      text: `froze bolt ${bolt.id}: ${file} (${String(stages.length)} stages)`,
      result: { bolt: bolt.id, file, stages },
    };
  },
};
