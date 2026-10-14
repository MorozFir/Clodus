// EN: Command `aidlc-models discover`: model discovery for a client, optional probe and personal availability.
// RU: Команда `aidlc-models discover`: обнаружение моделей клиента, необязательная проверка и персональная доступность.
import type { CommandSpec } from "../../shared/cli.js";
import { runDiscovery } from "../discover/discover.js";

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
      description:
        "Write personal availability instead of the project profile (available_models is one list for all clients: run it for every client in use)",
    },
    available: {
      type: "string",
      valueName: "ids",
      description: "Comma-separated models available to the developer",
    },
  },
  run: async (context) => {
    const candidatesFile = context.getString("candidates");
    const available = context.getString("available");
    const outcome = await runDiscovery({
      cwd: context.cwd,
      client: context.requireString("client"),
      probe: context.getFlag("probe"),
      personal: context.getFlag("personal"),
      ...(candidatesFile === undefined ? {} : { candidatesFile }),
      ...(available === undefined
        ? {}
        : {
            available: available
              .split(",")
              .map((id) => id.trim())
              .filter((id) => id !== ""),
          }),
    });
    const lines = outcome.candidates.map(
      (item) =>
        `${item.id}  ${item.tiers.length === 0 ? "-" : item.tiers.join(",")}  ${item.source}  ${item.probe}`,
    );
    lines.push(...outcome.notes.map((note) => `note: ${note}`));
    lines.push(`wrote ${outcome.file}`);
    if (outcome.failed.length > 0) {
      lines.push(`failed: ${outcome.failed.join(", ")}`);
    }
    return {
      exitCode: outcome.exitCode,
      text: `${lines.join("\n")}\n`,
      result: {
        client: outcome.client,
        mode: outcome.mode,
        file: outcome.file,
        candidates: outcome.candidates,
        failed: outcome.failed,
        notes: outcome.notes,
      },
    };
  },
};
