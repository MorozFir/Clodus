// EN: Command `aidlc-models delegate`: executor, launch arguments and recommendation of one stage.
// RU: Команда `aidlc-models delegate`: исполнитель, аргументы запуска и рекомендация для одной стадии.
import type { CommandSpec } from "../../shared/cli.js";
import { delegateStage, launchOrca } from "./delegate.js";
import type { ExecutorDecision } from "./types.js";

function decisionText(decision: ExecutorDecision): string {
  const lines = [`executor ${decision.executor}`];
  if (decision.argv !== null) {
    lines.push(`argv ${JSON.stringify(decision.argv)}`);
  }
  if (decision.spawn !== null) {
    lines.push(
      `spawn model ${decision.spawn.model} effort ${decision.spawn.effort ?? "-"}`,
    );
  }
  if (decision.recommendation !== null) {
    lines.push(decision.recommendation);
  }
  for (const note of decision.notes) {
    lines.push(`note ${note}`);
  }
  return `${lines.join("\n")}\n`;
}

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
  run: async (context) => {
    const decision = await delegateStage({
      cwd: context.cwd,
      env: context.env,
      stage: context.requireString("stage"),
      bolt: context.requireString("bolt"),
      client: context.getString("client"),
      sessionModel: context.getString("session-model"),
      spec: context.getString("spec"),
    });
    if (!context.getFlag("dry-run") && decision.executor === "orca") {
      await launchOrca(decision, { cwd: context.cwd, env: context.env });
    }
    return {
      text: decisionText(decision),
      result: { ...decision },
    };
  },
};
