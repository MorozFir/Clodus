import type { CommandSpec } from "../shared/cli.js";

export const statusCommand: CommandSpec = {
  name: "status",
  summary: "Show bolt cost warnings",
  options: {
    bolt: { type: "string", description: "Bolt id" },
  },
  run: () => {
    throw new Error("NotImplementedError");
  },
};
