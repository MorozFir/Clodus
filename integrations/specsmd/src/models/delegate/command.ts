// EN: Command `aidlc-models delegate`: executor, launch arguments and recommendation of one stage.
// RU: Команда `aidlc-models delegate`: исполнитель, аргументы запуска и рекомендация для одной стадии.
import type { CommandSpec } from "../../shared/cli.js";
import { NotImplementedError } from "./types.js";

export const delegateCommand: CommandSpec = {
  name: "delegate",
  summary: "Choose the executor of a stage and print or run its launch",
  options: {
    stage: {
      type: "string",
      required: true,
      valueName: "key",
      description: "Stage key of the catalogue",
    },
    bolt: {
      type: "string",
      required: true,
      valueName: "id",
      description: "Bolt id",
    },
    client: {
      type: "string",
      valueName: "id",
      description: "Client of the catalogue (default: the configured one)",
    },
    "session-model": {
      type: "string",
      valueName: "model",
      description: "Model of the running session",
    },
    spec: {
      type: "string",
      valueName: "path",
      description: "Brief of the stage (default: the bolt brief of the stage)",
    },
    "dry-run": {
      type: "boolean",
      description: "Print the decision; start nothing",
    },
  },
  run: () => {
    throw new NotImplementedError("delegate");
  },
};
