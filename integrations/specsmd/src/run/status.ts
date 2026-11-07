import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { CommandSpec } from "../shared/cli.js";
import { repositoryRoot } from "./cli.js";
import { readBoltCost } from "./cost/warning.js";

export const statusCommand: CommandSpec = {
  name: "status",
  summary: "Show bolt cost warnings",
  options: { bolt: { type: "string", description: "Bolt id" } },
  run: async (context) => {
    const root = repositoryRoot(context.cwd);
    const bolt = context.getString("bolt");
    const bolts =
      bolt === undefined
        ? (
            await readdir(join(root, "memory-bank/bolts"), {
              withFileTypes: true,
            })
          )
            .filter((entry) => entry.isDirectory())
            .map((entry) => entry.name)
            .sort()
        : [bolt];
    const warnings = await Promise.all(
      bolts.map((id) => readBoltCost(root, id)),
    );
    return {
      text:
        [
          "Subscription amounts are notional.",
          ...warnings.map(
            (value) =>
              `${value.bolt}: ${value.warning ? "WARNING" : "no warning"}; known cost subtotal USD ${String(value.known_total_usd)}; unknown prices ${String(value.unknown_count)}; threshold USD ${String(value.threshold_usd)}; delivery ${value.delivery}`,
          ),
        ].join("\n") + "\n",
      result: {
        warnings,
        disclosure:
          "Subscription amounts are notional; unknown prices are excluded from the known subtotal.",
      },
    };
  },
};
