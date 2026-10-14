// EN: Command `aidlc-models discover`: model discovery for a client, optional probe and personal availability.
// RU: Команда `aidlc-models discover`: обнаружение моделей клиента, необязательная проверка и персональная доступность.
import type { CommandSpec } from "../../shared/cli.js";
import { NotImplementedError } from "../discover/types.js";

export const discoverCommand: CommandSpec = {
  name: "discover",
  summary:
    "Discover the models of a client from its list command or a candidate file",
  options: {
    client: {
      type: "string",
      valueName: "id",
      required: true,
      description: "Client of the catalogue",
    },
    candidates: {
      type: "string",
      valueName: "file",
      description: "Confirmed candidate file",
    },
    probe: {
      type: "boolean",
      description: "Probe every candidate with one minimal client call",
    },
    personal: {
      type: "boolean",
      description: "Write personal availability instead of the project profile",
    },
    available: {
      type: "string",
      valueName: "ids",
      description: "Comma-separated models available to the developer",
    },
  },
  run: () => {
    throw new NotImplementedError();
  },
};
